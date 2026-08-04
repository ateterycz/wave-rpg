// Thin fetch wrappers for the backend. All return {ok, status, data}.
async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { ok: res.ok, status: res.status, data };
}

export const register = (username, password) => call('POST', '/api/register', { username, password });
export const login = (username, password) => call('POST', '/api/login', { username, password });
export const logout = () => call('POST', '/api/logout');
export const me = () => call('GET', '/api/me');
export const topScores = (limit = 10) => call('GET', `/api/scores/top?limit=${limit}`);

// End-of-run report: score + Shard payout + achievement progress in one call.
// Never called for mutated runs (ADR 0001).
export const endRun = (cleared, kills) => call('POST', '/api/runs', { cleared, kills });

export const saveRun = snapshot => call('POST', '/api/save', snapshot);
export const loadSave = () => call('GET', '/api/save');
export const deleteSave = () => call('DELETE', '/api/save');

export const getMeta = () => call('GET', '/api/meta');
export const buyMeta = id => call('POST', '/api/meta/buy', { id });
export const equipAppearance = id => call('POST', '/api/meta/appearance', { id });

let gameData = null;
export async function loadGameData() {
  if (!gameData) gameData = (await call('GET', '/game-data.json')).data;
  return gameData;
}
