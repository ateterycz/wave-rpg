const express = require('express');
const { createRequireAuth } = require('./auth');
const { GAME_DATA } = require('./game-data');
const { MAX_WAVE, validKillCounts } = require('./validate');
const { meetsCriterion, emptyCounters } = require('../public/js/criteria.js');

const MUTATOR_IDS = new Set(GAME_DATA.mutators.map(m => m.id));

// One call at the end of every run: pays Shards, accumulates lifetime counters,
// and completes newly-earned achievements. The leaderboard score is submitted
// only for unmutated runs — enforced here, not trusted to the client (ADR 0001).
function createRunsRouter(db) {
  const router = express.Router();
  const requireAuth = createRequireAuth(db);

  router.post('/runs', requireAuth, (req, res) => {
    const { cleared, kills, mutators } = req.body || {};
    if (!Number.isInteger(cleared) || cleared < 0 || cleared > MAX_WAVE) {
      return res.status(400).json({ error: `cleared must be an integer 0..${MAX_WAVE}` });
    }
    const killCounts = kills === undefined ? {} : validKillCounts(kills);
    if (killCounts === null) {
      return res.status(400).json({ error: 'invalid kill counts' });
    }
    if (mutators !== undefined &&
        (!Array.isArray(mutators) || mutators.length > 10 ||
         !mutators.every(m => typeof m === 'string' && MUTATOR_IDS.has(m)))) {
      return res.status(400).json({ error: 'invalid mutators' });
    }
    const mutated = (mutators ?? []).length > 0;

    // leaderboard score: at least one wave cleared, and no mutators (ADR 0001)
    let scoreSubmitted = false;
    if (cleared >= 1 && !mutated) {
      db.prepare('INSERT INTO scores (user_id, wave, created_at) VALUES (?, ?, ?)')
        .run(req.user.id, cleared, Date.now());
      scoreSubmitted = true;
    }

    // lifetime counters
    const row = db.prepare('SELECT data FROM progress WHERE user_id = ?').get(req.user.id);
    const counters = row ? JSON.parse(row.data) : emptyCounters();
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
