const test = require('node:test');
const assert = require('node:assert/strict');
const { createDb } = require('./db');
const { createApp } = require('./index');

// Spins up the real app on an ephemeral port against an in-memory DB.
async function startServer() {
  const app = createApp(createDb(':memory:'));
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, base };
}

function json(method, url, body, cookie) {
  return fetch(url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function sid(res) {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'expected Set-Cookie header');
  return setCookie.split(';')[0];
}

test('auth, runs, saves, meta API', async t => {
  const { server, base } = await startServer();
  t.after(() => server.close());

  let cookieA;
  await t.test('register happy path sets session', async () => {
    const res = await json('POST', `${base}/api/register`, { username: 'alice', password: 'password123' });
    assert.equal(res.status, 201);
    cookieA = sid(res);
    const me = await json('GET', `${base}/api/me`, null, cookieA);
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), { username: 'alice', shards: 0 });
  });

  await t.test('duplicate register -> 409 (case-insensitive)', async () => {
    const res = await json('POST', `${base}/api/register`, { username: 'ALICE', password: 'password123' });
    assert.equal(res.status, 409);
  });

  await t.test('invalid username / short password -> 400', async () => {
    assert.equal((await json('POST', `${base}/api/register`, { username: 'a!', password: 'password123' })).status, 400);
    assert.equal((await json('POST', `${base}/api/register`, { username: 'bob', password: 'short' })).status, 400);
  });

  await t.test('login wrong password -> 401, happy path 200', async () => {
    assert.equal((await json('POST', `${base}/api/login`, { username: 'alice', password: 'wrongwrong' })).status, 401);
    const res = await json('POST', `${base}/api/login`, { username: 'alice', password: 'password123' });
    assert.equal(res.status, 200);
    cookieA = sid(res);
  });

  await t.test('run report without session -> 401', async () => {
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 3 })).status, 401);
  });

  await t.test('invalid run payloads -> 400', async () => {
    for (const cleared of [-1, 1.5, 'seven', 1001]) {
      assert.equal((await json('POST', `${base}/api/runs`, { cleared }, cookieA)).status, 400, `cleared=${cleared}`);
    }
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 1, kills: [] }, cookieA)).status, 400);
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 1, kills: { grunt: -2 } }, cookieA)).status, 400);
  });

  await t.test('run report pays shards and completes achievements', async () => {
    const res = await json('POST', `${base}/api/runs`, { cleared: 5, kills: { grunt: 10 } }, cookieA);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.scoreSubmitted, true);
    // ceil(5 * 0.1) = 1 run payout + first_blood (3) + clear_5 (8)
    assert.equal(body.earned, 12);
    assert.equal(body.shards, 12);
    assert.deepEqual(body.newAchievements.sort(), ['clear_5', 'first_blood']);

    // same run reported facts don't re-complete achievements
    const res2 = await json('POST', `${base}/api/runs`, { cleared: 2, kills: {} }, cookieA);
    const body2 = await res2.json();
    assert.deepEqual(body2.newAchievements, []);
    assert.equal(body2.earned, 1); // just the payout
  });

  await t.test('cleared 0 run: no score, no payout, kills still accumulate', async () => {
    const res = await json('POST', `${base}/api/runs`, { cleared: 0, kills: { tank: 3 } }, cookieA);
    const body = await res.json();
    assert.equal(body.scoreSubmitted, false);
    assert.equal(body.earned, 0);
  });

  await t.test('leaderboard order with first-to-reach tiebreak', async () => {
    const bob = await json('POST', `${base}/api/register`, { username: 'bob', password: 'password123' });
    const cookieB = sid(bob);
    await new Promise(r => setTimeout(r, 5)); // ensure a later created_at
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 5 }, cookieB)).status, 201);

    const carol = await json('POST', `${base}/api/register`, { username: 'carol', password: 'password123' });
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 7 }, sid(carol))).status, 201);

    const top = await (await fetch(`${base}/api/scores/top?limit=10`)).json();
    // alice's earlier cleared-2 run legitimately trails the board
    assert.deepEqual(top.map(r => [r.username, r.wave]),
      [['carol', 7], ['alice', 5], ['bob', 5], ['alice', 2]]);
  });

  await t.test('mutated run: shards and achievements accrue, but no leaderboard score', async () => {
    const dave = await json('POST', `${base}/api/register`, { username: 'dave', password: 'password123' });
    const cookieD = sid(dave);
    const res = await json('POST', `${base}/api/runs`, { cleared: 6, kills: { grunt: 4 }, mutators: ['horde'] }, cookieD);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.scoreSubmitted, false);
    // ceil(6 * 0.1) = 1 run payout + first_blood (3) + clear_5 (8)
    assert.equal(body.earned, 12);
    assert.deepEqual(body.newAchievements.sort(), ['clear_5', 'first_blood']);

    // the board is unchanged: dave's mutated wave 6 must not appear
    const top = await (await fetch(`${base}/api/scores/top?limit=10`)).json();
    assert.ok(!top.some(r => r.username === 'dave'));
  });

  await t.test('unknown or malformed mutators -> 400', async () => {
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 1, mutators: ['nope'] }, cookieA)).status, 400);
    assert.equal((await json('POST', `${base}/api/runs`, { cleared: 1, mutators: 'horde' }, cookieA)).status, 400);
  });

  await t.test('saves: post, get, delete (consume)', async () => {
    assert.equal((await json('GET', `${base}/api/save`, null, cookieA)).status, 404);
    assert.equal((await json('POST', `${base}/api/save`, { wave: 'x' }, cookieA)).status, 400);
    const save = {
      wave: 3, jobId: 'gunner', level: 4, xp: 10, money: 55, hp: 80,
      items: ['iron_plate', null, 'swift_boots', null, null, null], mutators: [],
      kills: { grunt: 7 }, cheated: false,
    };
    assert.equal((await json('POST', `${base}/api/save`, { ...save, kills: { grunt: -1 } }, cookieA)).status, 400);
    assert.equal((await json('POST', `${base}/api/save`, save, cookieA)).status, 201);
    const got = await json('GET', `${base}/api/save`, null, cookieA);
    assert.equal(got.status, 200);
    assert.deepEqual(await got.json(), save);
    assert.equal((await json('DELETE', `${base}/api/save`, null, cookieA)).status, 200);
    assert.equal((await json('GET', `${base}/api/save`, null, cookieA)).status, 404);
  });

  await t.test('meta: state, buy, equip', async () => {
    let meta = await (await json('GET', `${base}/api/meta`, null, cookieA)).json();
    assert.equal(meta.shards, 13); // 12 + 1 from the cleared-2 run
    assert.ok(meta.unlockedMutators.includes('weak_enemies')); // via clear_5
    assert.ok(meta.completedAchievements.includes('first_blood'));

    // buy appearance
    assert.equal((await json('POST', `${base}/api/meta/buy`, { id: 'nope' }, cookieA)).status, 400);
    const buy = await json('POST', `${base}/api/meta/buy`, { id: 'appearance_crimson' }, cookieA);
    assert.equal(buy.status, 201);
    assert.equal((await buy.json()).shards, 8);
    assert.equal((await json('POST', `${base}/api/meta/buy`, { id: 'appearance_crimson' }, cookieA)).status, 409);

    // can't afford piercing tip start (40)
    assert.equal((await json('POST', `${base}/api/meta/buy`, { id: 'start_piercing_tip' }, cookieA)).status, 400);

    // equip owned / unowned
    assert.equal((await json('POST', `${base}/api/meta/appearance`, { id: 'appearance_crimson' }, cookieA)).status, 200);
    assert.equal((await json('POST', `${base}/api/meta/appearance`, { id: 'appearance_gold' }, cookieA)).status, 400);
    meta = await (await json('GET', `${base}/api/meta`, null, cookieA)).json();
    assert.equal(meta.appearance, 'appearance_crimson');
    assert.deepEqual(meta.owned, ['appearance_crimson']);
  });

  await t.test('logout invalidates session', async () => {
    assert.equal((await json('POST', `${base}/api/logout`, null, cookieA)).status, 200);
    assert.equal((await json('GET', `${base}/api/me`, null, cookieA)).status, 401);
  });
});
