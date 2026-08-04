import { ENEMY_TYPES, WAVES, WORLD } from './config.js';

let nextId = 1;

// mods: run-scoped mutator multipliers (enemyHpMult, enemySpeedMult, ...); {} when none.
export function createEnemy(typeId, x, y, wave, mods = {}) {
  const t = ENEMY_TYPES[typeId];
  const hp = Math.max(1, Math.round(t.hp * WAVES.hpScale(wave) * (mods.enemyHpMult ?? 1)));
  return {
    id: nextId++,
    typeId,
    x, y,
    shape: t.shape,
    color: t.color,
    hp,
    maxHp: hp,
    damage: Math.round(t.damage * WAVES.damageScale(wave)),
    speed: t.speed * (mods.enemySpeedMult ?? 1),
    xp: t.xp,
    money: t.money,
    wobble: !!t.wobble,
    wobblePhase: Math.random() * 2 * Math.PI,
    t: 0,
    hitCd: 0, // contact-damage cooldown vs the player
  };
}

export function updateEnemies(enemies, player, dt) {
  for (const e of enemies) {
    e.t += dt;
    e.hitCd -= dt;
    const ang = Math.atan2(player.y - e.y, player.x - e.x);
    let dir = ang;
    if (e.wobble) dir += Math.sin(e.t * 4 + e.wobblePhase) * 0.6;
    e.x += Math.cos(dir) * e.speed * dt;
    e.y += Math.sin(dir) * e.speed * dt;
    e.x = Math.max(0, Math.min(WORLD.w, e.x));
    e.y = Math.max(0, Math.min(WORLD.h, e.y));
  }
}

function shapeTop(e) {
  return e.shape.kind === 'circle' ? e.y - e.shape.r : e.y - e.shape.h / 2;
}

function shapeWidth(e) {
  return e.shape.kind === 'circle' ? e.shape.r * 2 : e.shape.w;
}

export function drawEnemies(ctx, enemies) {
  for (const e of enemies) {
    ctx.fillStyle = e.color;
    if (e.shape.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.shape.r, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      ctx.fillRect(e.x - e.shape.w / 2, e.y - e.shape.h / 2, e.shape.w, e.shape.h);
    }
    // small health bar above the shape, green -> red by hp fraction
    const frac = Math.max(0, e.hp / e.maxHp);
    const w = shapeWidth(e);
    const x = e.x - w / 2, y = shapeTop(e) - 8;
    ctx.fillStyle = '#000a';
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = `hsl(${120 * frac}, 70%, 45%)`;
    ctx.fillRect(x, y, w * frac, 3);
  }
}
