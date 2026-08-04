const express = require('express');

// Score submission happens in runs.js (POST /api/runs); this router only reads.
// created_at is server-set at insert time: it is the tiebreaker (earliest wins).
function createLeaderboardRouter(db) {
  const router = express.Router();

  router.get('/scores/top', (req, res) => {
    let limit = Number.parseInt(req.query.limit, 10);
    if (!Number.isInteger(limit) || limit < 1) limit = 10;
    if (limit > 50) limit = 50;
    const rows = db.prepare(`
      SELECT u.username, s.wave, s.created_at
      FROM scores s JOIN users u ON u.id = s.user_id
      ORDER BY s.wave DESC, s.created_at ASC, s.id ASC
      LIMIT ?
    `).all(limit);
    res.json(rows);
  });

  return router;
}

module.exports = createLeaderboardRouter;
