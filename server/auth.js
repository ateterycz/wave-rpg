const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

// Secure flag omitted for localhost; add it when serving over HTTPS.
function sessionCookie(token, maxAgeSec) {
  return `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}`;
}

function createRequireAuth(db) {
  return function requireAuth(req, res, next) {
    const token = parseCookies(req).sid;
    if (token) {
      const row = db.prepare(`
        SELECT u.id, u.username, s.token FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ?
      `).get(token, Date.now());
      if (row) {
        req.user = { id: row.id, username: row.username };
        req.sessionToken = row.token;
        return next();
      }
    }
    res.status(401).json({ error: 'not logged in' });
  };
}

function createAuthRouter(db) {
  const router = express.Router();
  const requireAuth = createRequireAuth(db);

  function createSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run(token, userId, Date.now() + SESSION_TTL_MS);
    res.setHeader('Set-Cookie', sessionCookie(token, SESSION_TTL_MS / 1000));
  }

  router.post('/register', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
      return res.status(400).json({ error: 'username must be 3-20 characters: letters, digits, underscore' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      return res.status(400).json({ error: 'password must be 8-72 characters' });
    }
    const hash = bcrypt.hashSync(password, 10);
    let info;
    try {
      info = db.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
        .run(username, hash, Date.now());
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ error: 'username already taken' });
      }
      throw err;
    }
    createSession(res, Number(info.lastInsertRowid));
    res.status(201).json({ username });
  });

  router.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'username and password required' });
    }
    const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'invalid username or password' });
    }
    createSession(res, user.id);
    res.json({ username: user.username });
  });

  router.post('/logout', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
    res.setHeader('Set-Cookie', sessionCookie('', 0));
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    const { shards } = db.prepare('SELECT shards FROM users WHERE id = ?').get(req.user.id);
    res.json({ username: req.user.username, shards });
  });

  return router;
}

module.exports = { createAuthRouter, createRequireAuth };
