// Pure-function checks on the client game logic (imported as plain ES modules).
import test from 'node:test';
import assert from 'node:assert/strict';

import { xpForLevel, JOBS, ATTRIBUTE_EFFECTS, ITEMS } from '../public/js/config.js';
import { overlaps } from '../public/js/collision.js';
import { createInventory, transfer } from '../public/js/items.js';
import { createPlayer, recomputeStats, gainXp } from '../public/js/player.js';
import { createShopStock } from '../public/js/shop.js';
import { INVENTORY_SIZE } from '../public/js/config.js';

test('xpForLevel is positive and strictly increasing', () => {
  let prev = 0;
  for (let lvl = 1; lvl <= 50; lvl++) {
    const xp = xpForLevel(lvl);
    assert.ok(xp > prev, `level ${lvl}`);
    prev = xp;
  }
});

test('collision: circle-circle exact touch is not a hit, closer is', () => {
  const a = { x: 0, y: 0, shape: { kind: 'circle', r: 5 } };
  const b = { x: 10, y: 0, shape: { kind: 'circle', r: 5 } };
  assert.equal(overlaps(a, b), false); // exactly touching
  b.x = 9.99;
  assert.equal(overlaps(a, b), true);
});

test('collision: circle-rect edge and corner', () => {
  const rect = { x: 0, y: 0, shape: { kind: 'rect', w: 20, h: 20 } };
  const circle = { x: 15.9, y: 0, shape: { kind: 'circle', r: 6 } };
  assert.equal(overlaps(circle, rect), true);   // overlaps right edge
  assert.equal(overlaps(rect, circle), true);   // order-independent
  circle.x = 16;
  assert.equal(overlaps(circle, rect), false);  // exact touch, same convention as circle-circle
  circle.x = 17;
  assert.equal(overlaps(circle, rect), false);  // clear
  circle.x = 14.5; circle.y = 14.5;             // corner: dist = ~6.36 > 6
  assert.equal(overlaps(circle, rect), false);
  circle.x = 14; circle.y = 14;                 // corner: dist = ~5.66 < 6
  assert.equal(overlaps(circle, rect), true);
});

test('collision: rect-rect overlap and separation', () => {
  const a = { x: 0, y: 0, shape: { kind: 'rect', w: 10, h: 10 } };
  const b = { x: 10, y: 0, shape: { kind: 'rect', w: 10, h: 10 } };
  assert.equal(overlaps(a, b), false); // exactly touching
  b.x = 9;
  assert.equal(overlaps(a, b), true);
});

test('inventory: positional slots, capacity respected, transfer is atomic', () => {
  const from = createInventory(2);
  const to = createInventory(1);
  const sword = { id: 'sword', mods: {} };
  const shield = { id: 'shield', mods: {} };
  assert.equal(from.add(sword), true);
  assert.equal(from.add(shield), true);
  assert.equal(from.add({ id: 'extra', mods: {} }), false); // full
  assert.equal(from.slots.length, 2); // slots are fixed-length and positional

  assert.equal(transfer(from, 0, to), true);
  assert.deepEqual(to.slots.map(i => i && i.id), ['sword']);
  assert.deepEqual(from.slots.map(i => i && i.id), [null, 'shield']);

  // destination full -> nothing moves anywhere
  assert.equal(transfer(from, 1, to), false);
  assert.equal(from.count(), 1);
  assert.equal(to.count(), 1);

  // empty source slot / bad index -> no change
  assert.equal(transfer(from, 0, createInventory(3)), false);
  assert.equal(transfer(from, 5, createInventory(3)), false);
  assert.equal(from.count(), 1);
});

test('inventory: move swaps positions, including into empty slots', () => {
  const inv = createInventory(3);
  inv.add({ id: 'a', mods: {} });
  inv.add({ id: 'b', mods: {} });
  const v = inv.version;
  assert.equal(inv.move(0, 2), true); // a -> empty slot
  assert.deepEqual(inv.slots.map(i => i && i.id), [null, 'b', 'a']);
  assert.equal(inv.move(1, 2), true); // swap b and a
  assert.deepEqual(inv.slots.map(i => i && i.id), [null, 'a', 'b']);
  assert.ok(inv.version > v);
  assert.equal(inv.move(1, 1), false); // same slot: no-op
  assert.equal(inv.move(0, 9), false); // out of range
});

test('selling always fits: a fresh full shelf accepts a full inventory of returns', () => {
  // Buy up a full inventory from one wave's shop...
  const firstStock = createShopStock();
  const playerInv = createInventory(INVENTORY_SIZE);
  while (!playerInv.isFull()) {
    const idx = firstStock.slots.findIndex(Boolean);
    assert.equal(transfer(firstStock, idx, playerInv), true);
  }

  // ...then enter a later wave's shop (recreated with the full catalog on it)
  // and sell everything back. Every single sell must succeed.
  const laterStock = createShopStock();
  while (playerInv.count() > 0) {
    const idx = playerInv.slots.findIndex(Boolean);
    assert.equal(transfer(playerInv, idx, laterStock), true, 'sell must fit on a fresh shelf');
  }
});

test('recomputeStats: attribute effects apply per point', () => {
  const p = createPlayer('gunner');
  const base = JOBS.gunner.baseStats;
  assert.equal(p.stats.damage, base.damage);
  assert.equal(p.stats.maxHp, base.maxHp);

  // simulate reaching level 6 -> +5 of each attribute for the gunner
  p.level = 6;
  recomputeStats(p);
  assert.equal(p.attributes.str, 5);
  assert.equal(p.stats.damage, base.damage + 5 * ATTRIBUTE_EFFECTS.str.damage);
  assert.equal(p.stats.maxHp, base.maxHp + 5 * ATTRIBUTE_EFFECTS.str.maxHp);
  assert.equal(p.stats.speed, base.speed + 5 * ATTRIBUTE_EFFECTS.agi.speed);
  assert.equal(p.stats.bulletRange, base.bulletRange + 5 * ATTRIBUTE_EFFECTS.int.bulletRange);
  assert.ok(Math.abs(p.stats.turnRate - base.turnRate * 1.25) < 1e-9);
  assert.ok(Math.abs(p.stats.fireRateMult - 1.15) < 1e-9);
});

test('recomputeStats: item mods stack, attribute items flow through effects', () => {
  const p = createPlayer('gunner');
  const base = JOBS.gunner.baseStats;
  const ironPlate = ITEMS.find(i => i.id === 'iron_plate');
  const warriorBand = ITEMS.find(i => i.id === 'warrior_band');
  p.inventory.add({ ...ironPlate });
  p.inventory.add({ ...ironPlate });
  p.inventory.add({ ...warriorBand }); // +3 str -> +3 damage, +3 maxHp
  recomputeStats(p);
  assert.equal(p.stats.maxHp, base.maxHp + 25 + 25 + 3);
  assert.equal(p.stats.damage, base.damage + 3);
});

test('gainXp: levels up across thresholds and heals by the maxHp gain', () => {
  const p = createPlayer('gunner');
  p.hp = 50;
  const levels = gainXp(p, xpForLevel(1) + xpForLevel(2)); // exactly two level-ups
  assert.equal(levels, 2);
  assert.equal(p.level, 3);
  assert.equal(p.xp, 0);
  assert.equal(p.attributes.str, 2);
  assert.equal(p.hp, 52); // +2 maxHp from 2 str points, healed by the gain
});
