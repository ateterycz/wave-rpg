const fs = require('fs');
const path = require('path');

// Single source of truth shared with the client (served statically as
// /game-data.json); the server reads it for payout rates, achievement
// criteria, and meta shop prices.
const GAME_DATA = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'public', 'game-data.json'), 'utf8'),
);

module.exports = { GAME_DATA };
