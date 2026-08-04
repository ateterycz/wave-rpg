const path = require('path');
const fs = require('fs');
const express = require('express');
const { createDb } = require('./db');
const { createAuthRouter } = require('./auth');
const createLeaderboardRouter = require('./leaderboard');
const createSavesRouter = require('./saves');
const createRunsRouter = require('./runs');
const createMetaRouter = require('./meta');

function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use('/api', createAuthRouter(db));
  app.use('/api', createLeaderboardRouter(db));
  app.use('/api', createSavesRouter(db));
  app.use('/api', createRunsRouter(db));
  app.use('/api', createMetaRouter(db));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const dataDir = path.join(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const db = createDb(path.join(dataDir, 'game.db'));
  const port = process.env.PORT || 3000;
  // Bind only loopback by default — not the LAN/all interfaces. Extra
  // interfaces (e.g. a VPN address) go in HOSTS as a comma-separated list.
  const hosts = (process.env.HOSTS || '127.0.0.1').split(',');
  const app = createApp(db);
  for (const host of hosts) {
    app.listen(port, host, () => {
      console.log(`wave-rpg listening on http://${host}:${port}`);
    }).on('error', err => {
      console.warn(`could not bind ${host}:${port} (${err.code}) — is that interface up?`);
    });
  }
}
