// Achievement criteria, shared verbatim by the client UI (progress display)
// and the server (completion checks, via require(esm)) so the two never drift.
export function criterionProgress(criterion, counters) {
  switch (criterion.type) {
    case 'bestCleared': return [counters.bestCleared, criterion.value];
    case 'kills': return [counters.kills[criterion.enemy] ?? 0, criterion.value];
    case 'killsTotal': return [counters.killsTotal, criterion.value];
    default: return [0, Infinity]; // unknown criterion type never completes
  }
}

export function meetsCriterion(criterion, counters) {
  const [have, need] = criterionProgress(criterion, counters);
  return have >= need;
}

// Lifetime-counter shape for accounts with no recorded progress yet.
export const emptyCounters = () => ({ kills: {}, killsTotal: 0, bestCleared: 0 });
