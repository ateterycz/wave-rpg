const express = require('express');
const { createRequireAuth } = require('./auth');
const { GAME_DATA } = require('./game-data');

const MAX_WAVE = 1000;
const MAX_KILLS = 100000;

function meetsCriterion(criterion, counters) {
  switch (criterion.type) {
    case 'bestCleared': return counters.bestCleared >= criterion.value;
    case 'kills': return (counters.kills[criterion.enemy] ?? 0) >= criterion.value;
    case 'killsTotal': return counters.killsTotal >= criterion.value;
    default: return false;
  }
}

// One call at the end of an unmutated run: submits the score, pays Shards,
// accumulates lifetime counters, and completes any newly-earned achievements.
// Mutated runs never call this (ADR 0001).
function createRunsRouter(db) {
  const router = express.Router();
  const requireAuth = createRequireAuth(db);

  router.post('/runs', requireAuth, (req, res) => {
    const { cleared, kills } = req.body || {};
    if (!Number.isInteger(cleared) || cleared < 0 || cleared > MAX_WAVE) {
      return res.status(400).json({ error: 'cleared must be an integer 0..1000' });
    }
    const killCounts = {};
    if (kills !== undefined) {
      if (typeof kills !== 'object' || kills === null || Array.isArray(kills)) {
        return res.status(400).json({ error: 'kills must be an object' });
      }
      for (const [enemy, n] of Object.entries(kills)) {
        if (typeof enemy !== 'string' || enemy.length > 40 ||
            !Number.isInteger(n) || n < 0 || n > MAX_KILLS) {
          return res.status(400).json({ error: 'invalid kill counts' });
        }
        killCounts[enemy] = n;
      }
    }

    // leaderboard score (only if at least one wave was cleared)
    let scoreSubmitted = false;
    if (cleared >= 1) {
      db.prepare('INSERT INTO scores (user_id, wave, created_at) VALUES (?, ?, ?)')
        .run(req.user.id, cleared, Date.now());
      scoreSubmitted = true;
    }

    // lifetime counters
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(req.user.id);
    const counters = row ? JSON.parse(row.data) : { kills: {}, killsTotal: 0, bestCleared: 0 };
    for (const [enemy, n] of Object.entries(killCounts)) {
      counters.kills[enemy] = (counters.kills[enemy] ?? 0) + n;
      counters.killsTotal += n;
    }
    counters.bestCleared = Math.max(counters.bestCleared, cleared);
    db.prepare(`
      INSERT INTO progress (user_id, data) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET data = excluded.data
    `).run(req.user.id, JSON.stringify(counters));

    // shard payout: ~10% of waves cleared, minimum 1 for any clearing run
    let earned = cleared >= 1 ? Math.ceil(cleared * GAME_DATA.shardRate) : 0;

    // newly completed achievements
    const done = new Set(
      db.prepare('SELECT achievement_id FROM achievements WHERE user_id = ?')
        .all(req.user.id).map(r => r.achievement_id),
    );
    const newAchievements = [];
    for (const a of GAME_DATA.achievements) {
      if (!done.has(a.id) && meetsCriterion(a.criterion, counters)) {
        db.prepare('INSERT INTO achievements (user_id, achievement_id, completed_at) VALUES (?, ?, ?)')
          .run(req.user.id, a.id, Date.now());
        earned += a.shards;
        newAchievements.push(a.id);
      }
    }

    db.prepare('UPDATE users SET shards = shards + ? WHERE id = ?').run(earned, req.user.id);
    const { shards } = db.prepare('SELECT shards FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({ scoreSubmitted, earned, shards, newAchievements });
  });

  return router;
}

module.exports = createRunsRouter;
