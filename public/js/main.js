import { DEBUG, WORLD, JOBS, ITEMS, INVENTORY_SIZE, xpForLevel } from './config.js';
import { input, bindInput, moveVector } from './input.js';
import { createCamera, followCamera, screenToWorld } from './camera.js';
import { createPlayer, updatePlayer, drawPlayer, gainXp, recomputeStats } from './player.js';
import { initAttacks, updateAttacks } from './attacks.js';
import { updateBullets, drawBullets } from './bullet.js';
import { updateEnemies, drawEnemies } from './enemy.js';
import { bulletsVsEnemies, enemiesVsPlayer } from './collision.js';
import { createWaveState, startWave, updateWave } from './waves.js';
import { initHud, showHud, updateHud } from './hud.js';
import { initInventoryView, hideTooltip } from './inventory-view.js';
import { createShopStock, renderShop } from './shop.js';
import { initTerrain, drawTerrain } from './terrain.js';
import { criterionProgress, emptyCounters } from './criteria.js';
import * as api from './api.js';

const JOB_ID = 'gunner'; // v1: single job, auto-selected; a job picker slots in here

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const State = {
  MENU: 'menu', SETUP: 'setup', PLAYING: 'playing', SHOP: 'shop',
  GAME_OVER: 'gameover', META: 'meta', ACH: 'ach',
};
let state = State.MENU;

let gd;                    // shared game data (achievements, mutators, meta catalog)
let player, world, ws, cam, shopStock;
let user = null;           // {username, shards} when logged in
let meta = null;           // /api/meta payload when logged in
let hasSave = false;
let runReported = false;

const el = id => document.getElementById(id);
const panels = {
  [State.MENU]: 'menu-panel',
  [State.SETUP]: 'setup-panel',
  [State.SHOP]: 'shop-panel',
  [State.GAME_OVER]: 'gameover-panel',
  [State.META]: 'meta-panel',
  [State.ACH]: 'ach-panel',
};

function setState(next) {
  state = next;
  for (const [s, id] of Object.entries(panels)) el(id).classList.toggle('hidden', s !== next);
  showHud(next === State.PLAYING || next === State.SHOP);
  hideTooltip();
}

const startingItemEntries = () =>
  (meta ? gd.metaCatalog.startingItems.filter(e => meta.owned.includes(e.id)) : []);
const catalogItem = itemId => ITEMS.find(i => i.id === itemId);
const mutatorDef = id => gd.mutators.find(m => m.id === id);

function computeMutatorEffects(mutatorIds) {
  const effects = {};
  for (const id of mutatorIds) {
    for (const [key, mult] of Object.entries(mutatorDef(id)?.effects ?? {})) {
      effects[key] = (effects[key] ?? 1) * mult;
    }
  }
  return effects;
}

// ---------- run lifecycle ----------

function newRunShell(jobId, mutatorIds) {
  player = createPlayer(jobId);
  initAttacks(player);
  const appearance = gd.metaCatalog.appearance.find(a => a.id === meta?.appearance);
  if (appearance) player.color = appearance.color;
  world = {
    bullets: [], enemies: [], kills: {}, cheated: false,
    mutators: mutatorIds, mutatorEffects: computeMutatorEffects(mutatorIds),
  };
  ws = createWaveState();
  cam = createCamera();
  runReported = false;
}

function beginRun(startItemMetaIds, mutatorIds) {
  if (user && hasSave) { api.deleteSave(); hasSave = false; updateMenuUi(); } // a new run abandons the suspended one
  newRunShell(JOB_ID, mutatorIds);
  for (const metaId of startItemMetaIds) {
    const entry = gd.metaCatalog.startingItems.find(e => e.id === metaId);
    const item = entry && catalogItem(entry.itemId);
    if (item) player.inventory.add({ ...item });
  }
  recomputeStats(player);
  player.hp = player.stats.maxHp;
  startWave(ws, 1, world.mutatorEffects);
  setState(State.PLAYING);
}

async function resumeRun() {
  const res = await api.loadSave();
  if (!res.ok) { hasSave = false; updateMenuUi(); return; }
  const s = res.data;
  newRunShell(JOBS[s.jobId] ? s.jobId : JOB_ID, s.mutators ?? []);
  world.kills = s.kills ?? {};
  world.cheated = s.cheated ?? false;
  player.level = s.level;
  player.xp = s.xp;
  player.money = s.money;
  s.items.forEach((id, idx) => {
    const item = id && catalogItem(id);
    if (item && idx < INVENTORY_SIZE) player.inventory.slots[idx] = { ...item };
  });
  player.inventory.version++;
  recomputeStats(player);
  player.hp = Math.min(s.hp, player.stats.maxHp);
  ws.wave = s.wave;
  enterShop();
}

function captureSave() {
  return {
    wave: ws.wave,
    jobId: player.jobId,
    level: player.level,
    xp: player.xp,
    money: player.money,
    hp: player.hp,
    items: player.inventory.slots.map(i => (i ? i.id : null)),
    mutators: world.mutators,
    kills: world.kills,
    cheated: world.cheated,
  };
}

function enterShop() {
  shopStock = createShopStock();
  el('shop-title').textContent = `Wave ${ws.wave} cleared!`;
  el('next-wave-btn').textContent = `Start Wave ${ws.wave + 1}`;
  const rerender = () => renderShop(shopStock, player, { onChange: rerender });
  rerender();
  if (user) { api.saveRun(captureSave()); hasSave = true; } // shop autosave (accounts only)
  setState(State.SHOP);
}

function nextWave() {
  // Starting the wave consumes the save: a wave underway can never be retried (ADR 0001).
  if (user && hasSave) { api.deleteSave(); hasSave = false; }
  startWave(ws, ws.wave + 1, world.mutatorEffects);
  setState(State.PLAYING);
}

async function gameOver() {
  setState(State.GAME_OVER);
  const cleared = ws.wave - 1; // score counts waves cleared, not the wave died in (ADR 0001)
  el('gameover-wave').textContent = `Died on wave ${ws.wave} — highest wave cleared: ${cleared}`;
  el('gameover-earned').textContent = '';
  if (user) { api.deleteSave(); hasSave = false; } // backstop — normally consumed at wave start
  updateAuthUi(); // moves the auth box into this panel when logged out
  await submitAndShowScores();
}

async function submitAndShowScores() {
  const submitEl = el('gameover-submit');
  const earnedEl = el('gameover-earned');
  const cleared = ws.wave - 1;

  if (world.cheated) {
    submitEl.textContent = 'Debug run — nothing submitted';
  } else if (user && !runReported) {
    const res = await api.endRun(cleared, world.kills, world.mutators);
    if (res.ok) {
      runReported = true;
      user.shards = res.data.shards;
      submitEl.textContent = res.data.scoreSubmitted
        ? `Score submitted as ${user.username}`
        : world.mutators.length > 0
          ? 'Mutated run — no leaderboard score'
          : 'No waves cleared — no score to submit';
      const achNames = res.data.newAchievements
        .map(id => gd.achievements.find(a => a.id === id)?.name)
        .filter(Boolean);
      earnedEl.textContent = [
        res.data.earned > 0 ? `+${res.data.earned} ◆ Shards` : '',
        ...achNames.map(n => `Achievement: ${n}`),
      ].filter(Boolean).join('  ·  ');
      await refreshMeta(); // pick up new unlocks/balances
    } else {
      submitEl.textContent = 'Run submission failed';
    }
  } else if (!user) {
    submitEl.textContent = 'Log in below to submit your score';
  }

  const top = await api.topScores(10);
  const list = el('leaderboard');
  list.innerHTML = '';
  for (const row of top.ok ? top.data : []) {
    const li = document.createElement('li');
    li.textContent = row.username;
    const wave = document.createElement('span');
    wave.className = 'lb-wave';
    wave.textContent = `wave ${row.wave}`;
    li.appendChild(wave);
    list.appendChild(li);
  }
  if (top.ok && top.data.length === 0) list.innerHTML = '<li>No scores yet</li>';
}

// ---------- run setup (starting items + mutators) ----------

function startFlow() {
  if (user && (startingItemEntries().length > 0 || (meta?.unlockedMutators.length ?? 0) > 0)) {
    openSetup();
  } else {
    beginRun([], []);
  }
}

function pickRow(container, value, labelText, descText) {
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.value = value;
  label.appendChild(box);
  label.appendChild(document.createTextNode(labelText));
  const desc = document.createElement('span');
  desc.className = 'pick-desc';
  desc.textContent = descText;
  label.appendChild(desc);
  container.appendChild(label);
  return box;
}

function openSetup() {
  const itemsBox = el('setup-items');
  const mutsBox = el('setup-mutators');
  itemsBox.innerHTML = '';
  mutsBox.innerHTML = '';

  const itemChecks = startingItemEntries().map(entry => {
    const item = catalogItem(entry.itemId);
    return pickRow(itemsBox, entry.id, `${item.icon} ${item.name}`, 'starting item');
  });
  if (itemChecks.length === 0) itemsBox.innerHTML = '<label>None owned yet — visit the Meta Shop</label>';

  const mutChecks = (meta?.unlockedMutators ?? []).map(id => {
    const def = mutatorDef(id);
    return pickRow(mutsBox, id, def.name, def.desc);
  });
  if (mutChecks.length === 0) mutsBox.innerHTML = '<label>None unlocked yet — earn achievements</label>';

  const warn = el('setup-warning');
  const refreshWarn = () => {
    const picked = itemChecks.filter(c => c.checked).length;
    const overCap = picked > INVENTORY_SIZE;
    warn.textContent = [
      mutChecks.some(c => c.checked) ? 'Mutated runs submit no leaderboard score.' : '',
      overCap ? `At most ${INVENTORY_SIZE} starting items fit your inventory.` : '',
    ].filter(Boolean).join(' ');
    el('begin-btn').disabled = overCap;
  };
  [...itemChecks, ...mutChecks].forEach(c => c.addEventListener('change', refreshWarn));
  refreshWarn();

  el('begin-btn').onclick = () => beginRun(
    itemChecks.filter(c => c.checked).map(c => c.value),
    mutChecks.filter(c => c.checked).map(c => c.value),
  );
  setState(State.SETUP);
}

// ---------- meta shop / achievements panels ----------

async function refreshMeta() {
  if (!user) { meta = null; return; }
  const res = await api.getMeta();
  if (res.ok) {
    meta = res.data;
    user.shards = meta.shards;
  }
  updateMenuUi();
}

let metaTab = 'appearance';

function renderMetaPanel() {
  el('meta-shards').textContent = `◆ ${meta.shards} Shards`;
  el('tab-appearance').classList.toggle('active', metaTab === 'appearance');
  el('tab-starting').classList.toggle('active', metaTab === 'starting');
  const box = el('meta-content');
  box.innerHTML = '';
  const list = document.createElement('div');
  list.className = 'meta-list';
  box.appendChild(list);

  const row = () => {
    const div = document.createElement('div');
    div.className = 'meta-row';
    list.appendChild(div);
    return div;
  };
  const buyButton = (entry, div) => {
    const btn = document.createElement('button');
    btn.textContent = `Buy ◆${entry.price}`;
    btn.disabled = meta.shards < entry.price;
    btn.addEventListener('click', async () => {
      const res = await api.buyMeta(entry.id);
      if (res.ok) { meta.shards = res.data.shards; meta.owned.push(entry.id); }
      renderMetaPanel();
      updateMenuUi();
    });
    div.appendChild(btn);
  };

  if (metaTab === 'appearance') {
    // default appearance row
    const def = row();
    const defSwatch = document.createElement('div');
    defSwatch.className = 'swatch';
    defSwatch.style.background = '#4da0e4';
    def.append(defSwatch, 'Default');
    const defBtn = document.createElement('button');
    defBtn.textContent = meta.appearance === null ? 'Equipped' : 'Equip';
    defBtn.disabled = meta.appearance === null;
    defBtn.addEventListener('click', async () => {
      await api.equipAppearance(null);
      meta.appearance = null;
      renderMetaPanel();
    });
    def.appendChild(defBtn);

    for (const entry of gd.metaCatalog.appearance) {
      const div = row();
      const swatch = document.createElement('div');
      swatch.className = 'swatch';
      swatch.style.background = entry.color;
      div.append(swatch, entry.name);
      const price = document.createElement('span');
      price.className = 'meta-price';
      div.appendChild(price);
      if (meta.owned.includes(entry.id)) {
        const btn = document.createElement('button');
        btn.textContent = meta.appearance === entry.id ? 'Equipped' : 'Equip';
        btn.disabled = meta.appearance === entry.id;
        btn.addEventListener('click', async () => {
          await api.equipAppearance(entry.id);
          meta.appearance = entry.id;
          renderMetaPanel();
        });
        div.appendChild(btn);
      } else {
        price.textContent = `◆${entry.price}`;
        buyButton(entry, div);
      }
    }
  } else {
    for (const entry of gd.metaCatalog.startingItems) {
      const item = catalogItem(entry.itemId);
      const div = row();
      div.append(`${item.icon} ${item.name}`);
      const price = document.createElement('span');
      price.className = 'meta-price';
      div.appendChild(price);
      if (meta.owned.includes(entry.id)) {
        const btn = document.createElement('button');
        btn.textContent = 'Owned';
        btn.disabled = true;
        div.appendChild(btn);
      } else {
        price.textContent = `◆${entry.price}`;
        buyButton(entry, div);
      }
    }
  }
}

function renderAchievements() {
  const counters = meta?.counters ?? emptyCounters();
  const done = new Set(meta?.completedAchievements ?? []);
  el('ach-hint').classList.toggle('hidden', !!user);
  const list = el('ach-list');
  list.innerHTML = '';
  for (const a of gd.achievements) {
    const div = document.createElement('div');
    div.className = done.has(a.id) ? 'ach-row done' : 'ach-row';
    const name = document.createElement('div');
    name.className = 'ach-name';
    name.textContent = a.name;
    const metaLine = document.createElement('div');
    metaLine.className = 'ach-meta';
    const [have, need] = criterionProgress(a.criterion, counters);
    const parts = [a.desc, `${Math.min(have, need)}/${need}`];
    const reward = document.createElement('span');
    reward.className = 'ach-reward';
    reward.textContent = `+${a.shards} ◆` +
      (a.unlocksMutator ? ` · unlocks ${mutatorDef(a.unlocksMutator)?.name}` : '');
    metaLine.textContent = parts.join(' — ');
    metaLine.appendChild(reward);
    div.append(name, metaLine);
    list.appendChild(div);
  }
}

// ---------- menu / auth ----------

function updateMenuUi() {
  el('menu-shards').classList.toggle('hidden', !user);
  if (user) el('menu-shards').textContent = `◆ ${user.shards} Shards`;
  el('continue-btn').classList.toggle('hidden', !(user && hasSave));
  el('meta-btn').disabled = !user;
  el('meta-btn').title = user ? '' : 'Log in to spend Shards';
}

const authBox = el('auth-box');
const authError = el('auth-error');

function updateAuthUi() {
  el('auth-forms').classList.toggle('hidden', !!user);
  el('auth-status').classList.toggle('hidden', !user);
  el('auth-name').textContent = user ? `Logged in as ${user.username}` : '';
  authError.textContent = '';
  // The auth box lives on the menu; when the player dies logged-out it moves
  // to the game-over panel so scores can be submitted right there.
  const host = state === State.GAME_OVER && !user ? el('gameover-submit') : el('menu-panel');
  if (authBox.parentElement !== host) host.appendChild(authBox);
}

async function refreshSaveFlag() {
  hasSave = user ? (await api.loadSave()).ok : false;
  updateMenuUi();
}

async function doAuth(fn) {
  authError.textContent = '';
  const username = el('auth-user').value.trim();
  const password = el('auth-pass').value;
  const res = await fn(username, password);
  if (res.ok) {
    user = { username: res.data.username, shards: res.data.shards ?? 0 };
    el('auth-pass').value = '';
    await refreshMeta();
    await refreshSaveFlag();
    updateAuthUi();
    // Logging in on the game-over screen submits the just-finished run.
    if (state === State.GAME_OVER) await submitAndShowScores();
  } else {
    authError.textContent = res.data?.error ?? 'request failed';
  }
}

el('login-btn').addEventListener('click', () => doAuth(api.login));
el('register-btn').addEventListener('click', () => doAuth(api.register));
el('logout-btn').addEventListener('click', async () => {
  await api.logout();
  user = null;
  meta = null;
  hasSave = false;
  updateAuthUi();
  updateMenuUi();
});

el('start-btn').addEventListener('click', startFlow);
el('continue-btn').addEventListener('click', resumeRun);
el('setup-back-btn').addEventListener('click', () => setState(State.MENU));
el('next-wave-btn').addEventListener('click', nextWave);
el('retry-btn').addEventListener('click', startFlow);
el('menu-btn').addEventListener('click', () => { setState(State.MENU); updateAuthUi(); updateMenuUi(); });
el('meta-btn').addEventListener('click', () => { renderMetaPanel(); setState(State.META); });
el('meta-back-btn').addEventListener('click', () => { setState(State.MENU); updateMenuUi(); });
el('tab-appearance').addEventListener('click', () => { metaTab = 'appearance'; renderMetaPanel(); });
el('tab-starting').addEventListener('click', () => { metaTab = 'starting'; renderMetaPanel(); });
el('ach-btn').addEventListener('click', () => { renderAchievements(); setState(State.ACH); });
el('ach-back-btn').addEventListener('click', () => setState(State.MENU));

window.addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault(); // keep focus off buttons while playing
  if (DEBUG && state === State.PLAYING) {
    // Cheats taint the run: nothing from it is ever submitted (ADR 0001).
    if (e.code === 'KeyG') { world.cheated = true; player.money += 100; }
    if (e.code === 'KeyK') { world.cheated = true; world.enemies.length = 0; ws.queue.length = 0; }
    if (e.code === 'KeyL') { world.cheated = true; gainXp(player, xpForLevel(player.level) - player.xp); }
  }
});

// ---------- simulation ----------

function update(dt) {
  const aim = screenToWorld(cam, input.mouse.x, input.mouse.y);
  updatePlayer(player, dt, moveVector(), aim);
  updateAttacks(player, world, dt, input.mouse.down);
  updateBullets(world.bullets, dt);
  updateEnemies(world.enemies, player, dt);

  bulletsVsEnemies(world.bullets, world.enemies, e => {
    player.money += Math.round(e.money * (world.mutatorEffects.moneyMult ?? 1));
    world.kills[e.typeId] = (world.kills[e.typeId] ?? 0) + 1;
    gainXp(player, e.xp);
  });
  enemiesVsPlayer(world.enemies, player);
  if (player.hp <= 0) return gameOver();

  if (updateWave(ws, world, player, dt)) enterShop();
  followCamera(cam, player);
}

// ---------- rendering ----------

function drawWorld() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // perlin-noise ground (pre-rendered) + border; the texture itself makes motion readable
  drawTerrain(ctx);
  ctx.strokeStyle = '#4a5164';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, WORLD.w, WORLD.h);

  drawBullets(ctx, world.bullets);
  drawEnemies(ctx, world.enemies);
  drawPlayer(ctx, player);
  ctx.restore();

  if (DEBUG) {
    ctx.fillStyle = '#8f8';
    ctx.font = '12px monospace';
    ctx.fillText(`enemies ${world.enemies.length}  bullets ${world.bullets.length}  queue ${ws.queue.length}`, 8, canvas.height - 8);
  }
}

// ---------- main loop: fixed 60 Hz updates, render every RAF ----------

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();

function frame(now) {
  acc += Math.min((now - last) / 1000, 0.25); // clamp survives tab switches
  last = now;
  while (acc >= STEP) {
    if (state === State.PLAYING) update(STEP);
    acc -= STEP;
  }
  if (player && state !== State.MENU && state !== State.META && state !== State.ACH) {
    drawWorld(); // SHOP/GAME_OVER keep the world visible behind panels
    updateHud(player, ws, JOBS[player.jobId].name);
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------

async function boot() {
  gd = await api.loadGameData();
  bindInput(canvas);
  initHud();
  initInventoryView();
  initTerrain();
  setState(State.MENU);
  const res = await api.me();
  if (res.ok) {
    user = { username: res.data.username, shards: res.data.shards ?? 0 };
    await refreshMeta();
    await refreshSaveFlag();
  }
  updateAuthUi();
  updateMenuUi();
  requestAnimationFrame(frame);
}

boot();
