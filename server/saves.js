const express = require('express');
const { createRequireAuth } = require('./auth');
const { MAX_WAVE, MAX_LEVEL, validKillCounts } = require('./validate');

// Save payloads are client-built JSON. Validation here is structural (shape,
// types, bounds) — gameplay legitimacy is the client's domain, same trust
// model as scores.
function validSave(s) {
  return s && typeof s === 'object' &&
    Number.isInteger(s.wave) && s.wave >= 1 && s.wave <= MAX_WAVE &&
    Number.isInteger(s.level) && s.level >= 1 && s.level <= MAX_LEVEL &&
    Number.isInteger(s.xp) && s.xp >= 0 &&
    Number.isInteger(s.money) && s.money >= 0 &&
    typeof s.hp === 'number' && s.hp > 0 &&
    typeof s.jobId === 'string' && s.jobId.length <= 40 &&
    Array.isArray(s.items) && s.items.length <= 20 &&
    s.items.every(i => i === null || (typeof i === 'string' && i.length <= 40)) &&
    (s.kills === undefined || validKillCounts(s.kills) !== null) &&
    (s.cheated === undefined || typeof s.cheated === 'boolean') &&
    (s.mutators === undefined ||
      (Array.isArray(s.mutators) && s.mutators.length <= 10 &&
       s.mutators.every(m => typeof m === 'string' && m.length <= 40)));
}

function createSavesRouter(db) {
  const router = express.Router();
  const requireAuth = createRequireAuth(db);

  router.post('/save', requireAuth, (req, res) => {
    if (!validSave(req.body)) return res.status(400).json({ error: 'invalid save' });
    db.prepare(`
      INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).run(req.user.id, JSON.stringify(req.body), Date.now());
    res.status(201).json({ ok: true });
  });

  router.get('/save', requireAuth, (req, res) => {
    const row = db.prepare('SELECT data FROM saves WHERE user_id = ?').get(req.user.id);
    if (!row) return res.status(404).json({ error: 'no save' });
    res.json(JSON.parse(row.data));
  });

  // Consumes the save: called when a wave starts (ADR 0001 — a wave underway
  // can never be retried), when a new run begins, and as a backstop on death.
  router.delete('/save', requireAuth, (req, res) => {
    db.prepare('DELETE FROM saves WHERE user_id = ?').run(req.user.id);
    res.json({ ok: true });
  });

  return router;
}

module.exports = createSavesRouter;
