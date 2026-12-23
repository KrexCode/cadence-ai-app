// Place this file at: netlify/functions/api.mjs
// Required dependency: npm install @neondatabase/serverless
// Required Netlify env var: DATABASE_URL (your Neon pooled connection string)

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const dbUrl = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || process.env.NEON_DATABASE_URL;
const sql = dbUrl ? neon(dbUrl) : null;

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

function respond(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

async function getSessionUser(request) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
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
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }

  if (!sql) {
    return respond(500, { error: 'DATABASE_URL is not configured on Netlify.' });
  }

  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';

    // 1. Register new profile
    if (request.method === 'POST' && action === 'register') {
      const { fullName, email, password, initialData } = await request.json();
      const cleanName = String(fullName || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanName || !cleanEmail || !password || String(password).length < 6) {
        return respond(400, { error: 'Name, valid email, and password (6+ chars) are required.' });
      }

      const existing = await sql`SELECT id FROM users WHERE email = ${cleanEmail} LIMIT 1`;
      if (existing.length > 0) {
        return respond(409, { error: 'An account with this email already exists.' });
      }

      const passwordHash = hashPassword(password);
      const inserted = await sql`
        INSERT INTO users (full_name, email, password_hash)
        VALUES (${cleanName}, ${cleanEmail}, ${passwordHash})
        RETURNING id, full_name, email, created_at
      `;
      const user = inserted[0];

      const payload = initialData && typeof initialData === 'object' ? initialData : {};
      await sql`
        INSERT INTO user_data (user_id, payload)
        VALUES (${user.id}, ${JSON.stringify(payload)}::jsonb)
      `;

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;

      return respond(201, {
        token,
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: payload,
      });
    }

    // 2. Sign in existing profile
    if (request.method === 'POST' && action === 'login') {
      const { email, password } = await request.json();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        return respond(400, { error: 'Email and password are required.' });
      }

      const rows = await sql`
        SELECT id, full_name, email, password_hash
        FROM users
        WHERE email = ${cleanEmail}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return respond(401, { error: 'Invalid email or password.' });
      }

      const token = generateToken();
      await sql`
        INSERT INTO sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')
      `;

      const dataRows = await sql`SELECT payload FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(200, {
        token,
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: dataRows[0]?.payload || null,
      });
    }

    // 3. Logout (delete session token)
    if (request.method === 'POST' && action === 'logout') {
      const auth = request.headers.get('authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (token) await sql`DELETE FROM sessions WHERE token = ${token}`;
      return respond(200, { ok: true });
    }

    // Authenticated endpoints below
    const user = await getSessionUser(request);
    if (!user) {
      return respond(401, { error: 'Unauthorized. Please sign in.' });
    }

    // 4. Load user data from Neon
    if (request.method === 'GET' && action === 'data') {
      const rows = await sql`SELECT payload, updated_at FROM user_data WHERE user_id = ${user.id} LIMIT 1`;
      return respond(200, {
        user: { id: user.id, fullName: user.full_name, email: user.email },
        data: rows[0]?.payload || null,
        updatedAt: rows[0]?.updated_at || null,
      });
    }

    // 5. Save user data to Neon
    if ((request.method === 'PUT' || request.method === 'POST') && action === 'data') {
      const { data } = await request.json();
      if (!data || typeof data !== 'object') {
        return respond(400, { error: 'Invalid data payload.' });
      }
      await sql`
        INSERT INTO user_data (user_id, payload, updated_at)
        VALUES (${user.id}, ${JSON.stringify(data)}::jsonb, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
      `;
      return respond(200, { ok: true, savedAt: new Date().toISOString() });
    }

    return respond(404, { error: 'Unknown API action.' });
  } catch (err) {
    return respond(500, { error: err?.message || 'Server error.' });
  }
};
