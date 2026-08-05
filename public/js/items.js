// Inventory is the shared primitive: the character's inventory and the shop's
// stock are both instances, and buying/selling are transfers between them. Slots are
// positional (null = empty) so items can be rearranged; arrangement never
// affects gameplay.
export function createInventory(capacity) {
  return {
    slots: new Array(capacity).fill(null),
    capacity,
    version: 0, // bumped on every change; cheap dirty-check for UI
    count() { return this.slots.filter(Boolean).length; },
    isFull() { return this.slots.every(Boolean); },
    add(item) {
      const i = this.slots.indexOf(null);
      if (i === -1) return false;
      this.slots[i] = item;
      this.version++;
      return true;
    },
    remove(index) {
      if (index < 0 || index >= this.capacity || !this.slots[index]) return null;
      const item = this.slots[index];
      this.slots[index] = null;
      this.version++;
      return item;
    },
    // Swap two slot positions (either may be empty). Used by drag-and-drop.
    move(from, to) {
      if (from === to || from < 0 || to < 0 || from >= this.capacity || to >= this.capacity) return false;
      [this.slots[from], this.slots[to]] = [this.slots[to], this.slots[from]];
      this.version++;
      return true;
    },
  };
}

// Move one item between inventories. Returns true on success; on failure
// (empty source slot or full destination) both inventories are left unchanged.
export function transfer(from, fromIndex, to) {
  if (to.isFull()) return false;
  const item = from.remove(fromIndex);
  if (!item) return false;
  to.add(item);
  return true;
}

// Sum item mods, split into attribute points vs flat stat deltas.
export function aggregateMods(inventory, attributeKeys) {
  const attrs = {}, stats = {};
  for (const item of inventory.slots) {
    if (!item) continue;
    for (const [key, delta] of Object.entries(item.mods)) {
      const target = attributeKeys.includes(key) ? attrs : stats;
      target[key] = (target[key] ?? 0) + delta;
    }
  }
  return { attrs, stats };
}
