const express = require('express');
const { createRequireAuth } = require('./auth');
const { GAME_DATA } = require('./game-data');
const { emptyCounters } = require('../public/js/criteria.js');

const CATALOG = new Map(
  [...GAME_DATA.metaCatalog.appearance, ...GAME_DATA.metaCatalog.startingItems]
    .map(entry => [entry.id, entry]),
);
const APPEARANCE_IDS = new Set(GAME_DATA.metaCatalog.appearance.map(e => e.id));

function createMetaRouter(db) {
  const router = express.Router();
  const requireAuth = createRequireAuth(db);

  // Everything the client needs to render meta state in one call.
  router.get('/meta', requireAuth, (req, res) => {
    const user = db.prepare('SELECT shards, appearance FROM users WHERE id = ?').get(req.user.id);
    const owned = db.prepare('SELECT meta_id FROM purchases WHERE user_id = ?')
      .all(req.user.id).map(r => r.meta_id);
    const completed = db.prepare('SELECT achievement_id FROM achievements WHERE user_id = ?')
      .all(req.user.id).map(r => r.achievement_id);
    const progressRow = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(req.user.id);
    const unlockedMutators = GAME_DATA.achievements
      .filter(a => a.unlocksMutator && completed.includes(a.id))
      .map(a => a.unlocksMutator);
    res.json({
      shards: user.shards,
      appearance: user.appearance,
      owned,
      completedAchievements: completed,
      unlockedMutators,
      counters: progressRow ? JSON.parse(progressRow.data) : emptyCounters(),
    });
  });

  router.post('/meta/buy', requireAuth, (req, res) => {
    const { id } = req.body || {};
    const entry = typeof id === 'string' ? CATALOG.get(id) : undefined;
    if (!entry) return res.status(400).json({ error: 'unknown meta item' });
    const already = db.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND meta_id = ?')
      .get(req.user.id, id);
    if (already) return res.status(409).json({ error: 'already owned' });
    const { shards } = db.prepare('SELECT shards FROM users WHERE id = ?').get(req.user.id);
    if (shards < entry.price) return res.status(400).json({ error: 'not enough shards' });
    db.prepare('UPDATE users SET shards = shards - ? WHERE id = ?').run(entry.price, req.user.id);
    db.prepare('INSERT INTO purchases (user_id, meta_id, created_at) VALUES (?, ?, ?)')
      .run(req.user.id, id, Date.now());
    res.status(201).json({ shards: shards - entry.price });
  });

  // Equip an owned appearance (or null to clear).
  router.post('/meta/appearance', requireAuth, (req, res) => {
    const { id } = req.body || {};
    if (id !== null && !APPEARANCE_IDS.has(id)) {
      return res.status(400).json({ error: 'not an appearance item' });
    }
    if (id !== null) {
      const owned = db.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND meta_id = ?')
        .get(req.user.id, id);
      if (!owned) return res.status(400).json({ error: 'not owned' });
    }
    db.prepare('UPDATE users SET appearance = ? WHERE id = ?').run(id, req.user.id);
    res.json({ ok: true });
  });

  return router;
}

module.exports = createMetaRouter;
