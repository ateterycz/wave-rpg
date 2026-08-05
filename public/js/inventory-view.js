import { STAT_NAMES } from './config.js';

// Shared slot-grid renderer: every inventory on screen (shop stock, player
// inventory in the shop, HUD strip) renders through this one function, so icons,
// tooltips, and drag behavior are identical everywhere.

let tooltip;
let dragState = null; // { inv, index } — drags only land within the same inventory

export function initInventoryView() {
  tooltip = document.getElementById('tooltip');
}

// Tooltip text is generated from mods so descriptions can't drift from data.
export function describeMods(mods) {
  return Object.entries(mods).map(([stat, delta]) =>
    `${delta > 0 ? '+' : ''}${delta} ${STAT_NAMES[stat] ?? stat}`);
}

function showTooltip(item, x, y) {
  tooltip.innerHTML = '';
  const name = document.createElement('div');
  name.className = 'tt-name';
  name.textContent = `${item.icon} ${item.name}`;
  tooltip.appendChild(name);
  for (const line of describeMods(item.mods)) {
    const div = document.createElement('div');
    div.className = 'tt-mod';
    div.textContent = line;
    tooltip.appendChild(div);
  }
  tooltip.classList.remove('hidden');
  positionTooltip(x, y);
}

function positionTooltip(x, y) {
  const stage = document.getElementById('stage').getBoundingClientRect();
  tooltip.style.left = `${Math.min(x - stage.left + 14, stage.width - 210)}px`;
  tooltip.style.top = `${y - stage.top + 14}px`;
}

export function hideTooltip() {
  tooltip.classList.add('hidden');
}

// opts: {
//   priceOf?: item => number,
//   action?: { label, onClick(index), disabled?: item => bool },
//   drag?: bool,          — allow rearranging within this inventory
//   onChange?: () => void — called after a drag rearrangement
// }
export function renderInventoryGrid(inv, container, opts = {}) {
  container.innerHTML = '';
  container.classList.add('inv-grid');
  inv.slots.forEach((item, index) => {
    const cell = document.createElement('div');
    cell.className = 'inv-cell';
    const slot = document.createElement('div');
    slot.className = item ? 'slot' : 'slot empty';
    cell.appendChild(slot);

    if (opts.drag) {
      slot.addEventListener('dragover', e => e.preventDefault());
      slot.addEventListener('drop', e => {
        e.preventDefault();
        if (dragState && dragState.inv === inv && inv.move(dragState.index, index)) {
          hideTooltip();
          opts.onChange?.();
        }
        dragState = null;
      });
    }

    if (item) {
      slot.textContent = item.icon;
      slot.addEventListener('mouseenter', e => showTooltip(item, e.clientX, e.clientY));
      slot.addEventListener('mousemove', e => positionTooltip(e.clientX, e.clientY));
      slot.addEventListener('mouseleave', hideTooltip);
      if (opts.drag) {
        slot.draggable = true;
        slot.addEventListener('dragstart', () => { dragState = { inv, index }; hideTooltip(); });
        slot.addEventListener('dragend', () => { dragState = null; });
      }
      if (opts.priceOf) {
        const price = document.createElement('div');
        price.className = 'price';
        price.textContent = `$${opts.priceOf(item)}`;
        cell.appendChild(price);
      }
      if (opts.action) {
        const btn = document.createElement('button');
        btn.textContent = opts.action.label;
        if (opts.action.disabled && opts.action.disabled(item)) btn.disabled = true;
        btn.addEventListener('click', () => { hideTooltip(); opts.action.onClick(index); });
        cell.appendChild(btn);
      }
    }
    container.appendChild(cell);
  });
}
