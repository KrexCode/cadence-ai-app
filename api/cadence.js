// Vercel Serverless Function at: api/cadence.js
// Required dependency: @neondatabase/serverless (already in package.json)
// Required Vercel env var: DATABASE_URL (also checks POSTGRES_URL / NEON_DATABASE_URL / NETLIFY_DATABASE_URL)

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const dbUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  process.env.NETLIFY_DATABASE_URL;
const sql = dbUrl ? neon(dbUrl) : null;

const SESSION_COOKIE = 'cadence_session';
let schemaReady = false;

async function ensureSchema() {
  if (schemaReady || !sql) return;
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email))`;
  await sql`
    CREATE TABLE IF NOT EXISTS user_data (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS password_resets (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  schemaReady = true;
}

function setCors(req, res) {
  const origin = req.headers?.origin || '';
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
}

function send(req, res, status, body) {
  setCors(req, res);
  res.status(status).json(body);
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const map = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      map[k] = decodeURIComponent(v);
    }
  });
  return map;
}

function setSessionCookie(req, res, token) {
  const isHttps =
    req.headers?.['x-forwarded-proto'] === 'https' ||
    String(req.headers?.origin || '').startsWith('https://');
  const secureFlag = isHttps ? '; Secure' : '';
  const maxAge = 60 * 60 * 24 * 30;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag}`
  );
}

function clearSessionCookie(req, res) {
  const isHttps =
    req.headers?.['x-forwarded-proto'] === 'https' ||
    String(req.headers?.origin || '').startsWith('https://');
  const secureFlag = isHttps ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`
  );
}

function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifySecret(secret, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(secret), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function generateResetCode() {
  return String(crypto.randomInt(100000, 999999));
}

function getAuthToken(req) {
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE] || '';
}

async function getSessionUser(req) {
  const token = getAuthToken(req);
  if (!token) return null;
  const rows = await sql`
    SELECT u.id, u.full_name, u.email, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ${token} AND s.expires_at > NOW()
    LIMIT 1
  `;
  return rows[0] || null;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(req, res);
    return res.status(204).end();
  }

  if (!sql) {
    return send(req, res, 500, { error: 'DATABASE_URL is not configured on Vercel.' });
  }

  try {
    await ensureSchema();
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const action = req.query?.action || url.searchParams.get('action') || '';

    // 1. Register new profile (strictly unique email / user ID)
    if (req.method === 'POST' && action === 'register') {
      const { fullName, email, password, initialData } = parseBody(req);
      const cleanName = String(fullName || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return send(req, res, 400, { error: 'Please enter a valid full name and email address.' });
      }
      if (!password || String(password).length < 6) {
        return send(req, res, 400, { error: 'Password must be at least 6 characters.' });
      }

      const existing = await sql`SELECT id FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      if (existing.length > 0) {
        return send(req, res, 409, {
          error: 'An account with this email already exists. Please Sign In or use Forgot Password.',
        });
      }

      const passwordHash = hashSecret(password);
      let user;
      try {
        const inserted = await sql`
          INSERT INTO users (full_name, email, password_hash)
          VALUES (${cleanName}, ${cleanEmail}, ${passwordHash})
          RETURNING id, full_name, email, created_at
        `;
        user = inserted[0];
      } catch (insertErr) {
        if (insertErr?.code === '23505') {
          return send(req, res, 409, {
            error: 'An account with this email already exists. Please Sign In or use Forgot Password.',
          });
        }
        throw insertErr;
      }

      const payload = initialData && typeof initialData === 'object' ? initialData : {};
      await sql`
        INSERT INTO user_data (user_id, payload, updated_at)
        VALUES (${user.id}, ${JSON.stringify(payload)}::jsonb, NOW())
      `;

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      setSessionCookie(req, res, token);

      return send(req, res, 201, {
        token,
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: payload,
        updatedAt: new Date().toISOString(),
      });
    }

    // 2. Sign in existing profile
    if (req.method === 'POST' && action === 'login') {
      const { email, password } = parseBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        return send(req, res, 400, { error: 'Email and password are required.' });
      }

      const rows = await sql`
        SELECT id, full_name, email, password_hash
        FROM users
        WHERE LOWER(email) = ${cleanEmail}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user || !verifySecret(password, user.password_hash)) {
        return send(req, res, 401, { error: 'Invalid email or password.' });
      }

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      setSessionCookie(req, res, token);

      const dataRows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return send(req, res, 200, {
        token,
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: dataRows[0]?.payload || null,
        updatedAt: dataRows[0]?.updated_at || null,
      });
    }

    // 3. Forgot password — step 1: generate 6-digit one-time reset code stored hashed in Neon DB
    if (req.method === 'POST' && action === 'forgot') {
      const { email } = parseBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return send(req, res, 400, { error: 'Please enter a valid registered email address.' });
      }

      const rows = await sql`SELECT id, email FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      const user = rows[0];
      if (!user) {
        return send(req, res, 404, { error: 'No account found with that email address.' });
      }

      await sql`UPDATE password_resets SET used = TRUE WHERE user_id = ${user.id} AND used = FALSE`;
      const code = generateResetCode();
      const codeHash = hashSecret(code);
      await sql`
        INSERT INTO password_resets (user_id, code_hash, expires_at)
        VALUES (${user.id}, ${codeHash}, NOW() + INTERVAL '15 minutes')
      `;

      return send(req, res, 200, {
        ok: true,
        resetCode: code,
        expiresInMinutes: 15,
        message: 'One-time reset code generated (valid for 15 minutes).',
      });
    }

    // 4. Forgot password — step 2: verify reset code & update password in Neon DB
    if (req.method === 'POST' && action === 'reset-password') {
      const { email, code, newPassword } = parseBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();
      if (!cleanEmail || !cleanCode) {
        return send(req, res, 400, { error: 'Email and 6-digit reset code are required.' });
      }
      if (!newPassword || String(newPassword).length < 6) {
        return send(req, res, 400, { error: 'New password must be at least 6 characters.' });
      }

      const userRows = await sql`SELECT id, full_name, email FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      const user = userRows[0];
      if (!user) {
        return send(req, res, 404, { error: 'No account found with that email address.' });
      }

      const resetRows = await sql`
        SELECT id, code_hash
        FROM password_resets
        WHERE user_id = ${user.id} AND used = FALSE AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 3
      `;
      const match = resetRows.find((r) => verifySecret(cleanCode, r.code_hash));
      if (!match) {
        return send(req, res, 400, { error: 'Invalid or expired reset code. Please request a new code.' });
      }

      const newHash = hashSecret(newPassword);
      await sql`UPDATE users SET password_hash = ${newHash} WHERE id = ${user.id}`;
      await sql`UPDATE password_resets SET used = TRUE WHERE user_id = ${user.id}`;
      // Log out old sessions across all devices for security
      await sql`DELETE FROM sessions WHERE user_id = ${user.id}`;

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      setSessionCookie(req, res, token);

      const dataRows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return send(req, res, 200, {
        ok: true,
        token,
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: dataRows[0]?.payload || null,
        updatedAt: dataRows[0]?.updated_at || null,
      });
    }

    // 5. Logout (delete session token & clear cookie)
    if (req.method === 'POST' && action === 'logout') {
      const token = getAuthToken(req);
      if (token) await sql`DELETE FROM sessions WHERE token = ${token}`;
      clearSessionCookie(req, res);
      return send(req, res, 200, { ok: true });
    }

    // Authenticated endpoints below
    const user = await getSessionUser(req);
    if (!user) {
      return send(req, res, 401, { error: 'Unauthorized. Please sign in.' });
    }

    // 5b. Change password for logged-in user (verifies current password, updates hash, keeps current device signed in)
    if (req.method === 'POST' && action === 'change-password') {
      const { currentPassword, newPassword } = parseBody(req);
      if (!currentPassword || !newPassword) {
        return send(req, res, 400, { error: 'Current password and new password are required.' });
      }
      if (String(newPassword).length < 6) {
        return send(req, res, 400, { error: 'New password must be at least 6 characters.' });
      }
      const rows = await sql`SELECT id, password_hash FROM users WHERE id = ${user.id} LIMIT 1`;
      if (!rows[0] || !verifySecret(currentPassword, rows[0].password_hash)) {
        return send(req, res, 401, { error: 'Current password is incorrect.' });
      }
      const newHash = hashSecret(newPassword);
      await sql`UPDATE users SET password_hash = ${newHash} WHERE id = ${user.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${user.id}`;
      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      setSessionCookie(req, res, token);
      return send(req, res, 200, { ok: true, token, message: 'Password changed successfully.' });
    }

    // 6. Check current session & load user data on reload (no localStorage needed!)
    if (req.method === 'GET' && action === 'me') {
      const rows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return send(req, res, 200, {
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: rows[0]?.payload || null,
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    // 7. Load latest user data from Neon
    if (req.method === 'GET' && action === 'data') {
      const rows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return send(req, res, 200, {
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: rows[0]?.payload || null,
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    // 8. Save user data to Neon
    if ((req.method === 'PUT' || req.method === 'POST') && action === 'data') {
      const { data } = parseBody(req);
      if (!data || typeof data !== 'object') {
        return send(req, res, 400, { error: 'Invalid data payload.' });
      }
      const saved = await sql`
        INSERT INTO user_data (user_id, payload, updated_at)
        VALUES (${user.id}, ${JSON.stringify(data)}::jsonb, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
        RETURNING updated_at
      `;
      return send(req, res, 200, { ok: true, savedAt: saved[0]?.updated_at || new Date().toISOString() });
    }

    return send(req, res, 404, { error: 'Unknown API action.' });
  } catch (err) {
    return send(req, res, 500, { error: err?.message || 'Server error.' });
  }
}
