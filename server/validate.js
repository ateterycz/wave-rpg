// Shared bounds and validators for client-reported run data (runs + saves).
const MAX_WAVE = 1000;
const MAX_LEVEL = 1000;
const MAX_KILLS = 100000;

// Returns a normalized {enemyId: count} object, or null if the shape is invalid.
function validKillCounts(kills) {
  if (typeof kills !== 'object' || kills === null || Array.isArray(kills)) return null;
  const counts = {};
  for (const [enemy, n] of Object.entries(kills)) {
    if (enemy.length > 40 || !Number.isInteger(n) || n < 0 || n > MAX_KILLS) return null;
    counts[enemy] = n;
  }
  return counts;
}

module.exports = { MAX_WAVE, MAX_LEVEL, MAX_KILLS, validKillCounts };
