import { ATTRIBUTE_NAMES, xpForLevel } from './config.js';
import { renderInventoryGrid } from './inventory-view.js';

const els = {};
let lastInvVersion = -1;

export function initHud() {
  for (const id of ['hud', 'hp-bar', 'hp-text', 'xp-bar', 'xp-text', 'hud-wave',
                    'hud-money', 'stat-job', 'stat-table', 'inv-strip']) {
    els[id] = document.getElementById(id);
  }
  lastInvVersion = -1;
}

export function showHud(visible) {
  els.hud.classList.toggle('hidden', !visible);
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export function updateHud(player, ws, jobName) {
  const s = player.stats;
  const hpFrac = Math.max(0, player.hp / s.maxHp);
  els['hp-bar'].style.width = `${hpFrac * 100}%`;
  setText(els['hp-text'], `${Math.max(0, Math.ceil(player.hp))} / ${s.maxHp} HP`);

  const need = xpForLevel(player.level);
  els['xp-bar'].style.width = `${(player.xp / need) * 100}%`;
  setText(els['xp-text'], `Lv ${player.level} — ${player.xp} / ${need} XP`);

  setText(els['hud-wave'], `Wave ${ws.wave}`);
  setText(els['hud-money'], `$${player.money}`);

  setText(els['stat-job'], jobName);
  const a = player.attributes;
  const shotsPerSec = s.fireRateMult / player.attacks[0].def.cooldown;
  const rows = [
    ...Object.entries(a).map(([k, v]) => [ATTRIBUTE_NAMES[k] ?? k, v]),
    ['Damage', Math.round(s.damage)],
    ['Max HP', s.maxHp],
    ['Speed', Math.round(s.speed)],
    ['Fire rate', `${shotsPerSec.toFixed(2)}/s`],
    ['Range', Math.round(s.bulletRange)],
    ['Pierce', s.pierce],
  ];
  const html = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  if (els['stat-table'].innerHTML !== html) els['stat-table'].innerHTML = html;

  if (player.inventory.version !== lastInvVersion) {
    lastInvVersion = player.inventory.version;
    // drag: rearranging bumps inventory.version, so this re-renders next frame
    renderInventoryGrid(player.inventory, els['inv-strip'], { drag: true });
  }
}
