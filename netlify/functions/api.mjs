// Place this file at: netlify/functions/api.mjs
// Required dependency: npm install @neondatabase/serverless
// Required Netlify env var: DATABASE_URL (also checks NETLIFY_DATABASE_URL / NEON_DATABASE_URL / POSTGRES_URL)

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const dbUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NETLIFY_DATABASE_URL ||
  process.env.NEON_DATABASE_URL;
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

function buildHeaders(request, extraCookie = null) {
  const origin = request.headers.get('origin') || '';
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  if (extraCookie) headers['Set-Cookie'] = extraCookie;
  return headers;
}

function respond(request, status, body, extraCookie = null) {
  return new Response(JSON.stringify(body), { status, headers: buildHeaders(request, extraCookie) });
}

function makeCookie(request, token, clear = false) {
  const isHttps = request.url.startsWith('https://');
  const secureFlag = isHttps ? '; Secure' : '';
  if (clear) return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secureFlag}`;
}

function getAuthToken(request) {
  const auth = request.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') return bearer;
  }
  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      if (k === SESSION_COOKIE) return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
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

async function getSessionUser(request) {
  const token = getAuthToken(request);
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

export default async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildHeaders(request) });
  }

  if (!sql) {
    return respond(request, 500, { error: 'DATABASE_URL is not configured on Netlify.' });
  }

  try {
    await ensureSchema();
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';

    if (request.method === 'POST' && action === 'register') {
      const { fullName, email, password, initialData } = await request.json();
      const cleanName = String(fullName || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return respond(request, 400, { error: 'Please enter a valid full name and email address.' });
      }
      if (!password || String(password).length < 6) {
        return respond(request, 400, { error: 'Password must be at least 6 characters.' });
      }

      const existing = await sql`SELECT id FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      if (existing.length > 0) {
        return respond(request, 409, {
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
          return respond(request, 409, {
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

      return respond(
        request,
        201,
        {
          token,
          user: { id: user.id, fullName: user.full_name, email: user.email },
          data: payload,
          updatedAt: new Date().toISOString(),
        },
        makeCookie(request, token)
      );
    }

    if (request.method === 'POST' && action === 'login') {
      const { email, password } = await request.json();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        return respond(request, 400, { error: 'Email and password are required.' });
      }

      const rows = await sql`
        SELECT id, full_name, email, password_hash
        FROM users
        WHERE LOWER(email) = ${cleanEmail}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user || !verifySecret(password, user.password_hash)) {
        return respond(request, 401, { error: 'Invalid email or password.' });
      }

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;

      const dataRows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(
        request,
        200,
        {
          token,
          user: { id: user.id, fullName: user.full_name, email: user.email },
          data: dataRows[0]?.payload || null,
          updatedAt: dataRows[0]?.updated_at || null,
        },
        makeCookie(request, token)
      );
    }

    if (request.method === 'POST' && action === 'forgot') {
      const { email } = await request.json();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return respond(request, 400, { error: 'Please enter a valid registered email address.' });
      }

      const rows = await sql`SELECT id, email FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      const user = rows[0];
      if (!user) {
        return respond(request, 404, { error: 'No account found with that email address.' });
      }

      await sql`UPDATE password_resets SET used = TRUE WHERE user_id = ${user.id} AND used = FALSE`;
      const code = generateResetCode();
      const codeHash = hashSecret(code);
      await sql`
        INSERT INTO password_resets (user_id, code_hash, expires_at)
        VALUES (${user.id}, ${codeHash}, NOW() + INTERVAL '15 minutes')
      `;

      return respond(request, 200, {
        ok: true,
        resetCode: code,
        expiresInMinutes: 15,
        message: 'One-time reset code generated (valid for 15 minutes).',
      });
    }

    if (request.method === 'POST' && action === 'reset-password') {
      const { email, code, newPassword } = await request.json();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();
      if (!cleanEmail || !cleanCode) {
        return respond(request, 400, { error: 'Email and 6-digit reset code are required.' });
      }
      if (!newPassword || String(newPassword).length < 6) {
        return respond(request, 400, { error: 'New password must be at least 6 characters.' });
      }

      const userRows = await sql`SELECT id, full_name, email FROM users WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
      const user = userRows[0];
      if (!user) {
        return respond(request, 404, { error: 'No account found with that email address.' });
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
        return respond(request, 400, { error: 'Invalid or expired reset code. Please request a new code.' });
      }

      const newHash = hashSecret(newPassword);
      await sql`UPDATE users SET password_hash = ${newHash} WHERE id = ${user.id}`;
      await sql`UPDATE password_resets SET used = TRUE WHERE user_id = ${user.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${user.id}`;

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      const dataRows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(
        request,
        200,
        {
          ok: true,
          token,
          user: { id: user.id, fullName: user.full_name, email: user.email },
          data: dataRows[0]?.payload || null,
          updatedAt: dataRows[0]?.updated_at || null,
        },
        makeCookie(request, token)
      );
    }

    if (request.method === 'POST' && action === 'logout') {
      const token = getAuthToken(request);
      if (token) await sql`DELETE FROM sessions WHERE token = ${token}`;
      return respond(request, 200, { ok: true }, makeCookie(request, '', true));
    }

    const user = await getSessionUser(request);
    if (!user) {
      return respond(request, 401, { error: 'Unauthorized. Please sign in.' });
    }

    if (request.method === 'POST' && action === 'change-password') {
      const { currentPassword, newPassword } = await request.json();
      if (!currentPassword || !newPassword) {
        return respond(request, 400, { error: 'Current password and new password are required.' });
      }
      if (String(newPassword).length < 6) {
        return respond(request, 400, { error: 'New password must be at least 6 characters.' });
      }
      const rows = await sql`SELECT id, password_hash FROM users WHERE id = ${user.id} LIMIT 1`;
      if (!rows[0] || !verifySecret(currentPassword, rows[0].password_hash)) {
        return respond(request, 401, { error: 'Current password is incorrect.' });
      }
      const newHash = hashSecret(newPassword);
      await sql`UPDATE users SET password_hash = ${newHash} WHERE id = ${user.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${user.id}`;
      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;
      return respond(request, 200, { ok: true, token, message: 'Password changed successfully.' }, makeCookie(request, token));
    }

    if (request.method === 'GET' && action === 'me') {
      const rows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(request, 200, {
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: rows[0]?.payload || null,
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    if (request.method === 'GET' && action === 'data') {
      const rows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(request, 200, {
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: rows[0]?.payload || null,
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    if ((request.method === 'PUT' || request.method === 'POST') && action === 'data') {
      const { data } = await request.json();
      if (!data || typeof data !== 'object') {
        return respond(request, 400, { error: 'Invalid data payload.' });
      }
      const saved = await sql`
        INSERT INTO user_data (user_id, payload, updated_at)
        VALUES (${user.id}, ${JSON.stringify(data)}::jsonb, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
        RETURNING updated_at
      `;
      return respond(request, 200, { ok: true, savedAt: saved[0]?.updated_at || new Date().toISOString() });
    }

    return respond(request, 404, { error: 'Unknown API action.' });
  } catch (err) {
    return respond(request, 500, { error: err?.message || 'Server error.' });
  }
};
