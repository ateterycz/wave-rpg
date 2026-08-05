import { ITEMS, SHOP_STOCK_SIZE, SELL_RATIO } from './config.js';
import { createInventory, transfer } from './items.js';
import { recomputeStats } from './player.js';
import { renderInventoryGrid } from './inventory-view.js';

// Shop stock is a real inventory: buying moves the item off the shelf into the
// player's inventory, selling moves it back. Restock policy lives in createShopStock().
export function createShopStock() {
  const stock = createInventory(SHOP_STOCK_SIZE);
  for (const item of ITEMS) stock.add({ ...item });
  return stock;
}

export function renderShop(stock, player, { onChange }) {
  const moneyEl = document.getElementById('shop-money');
  moneyEl.textContent = `$${player.money}`;

  renderInventoryGrid(stock, document.getElementById('shop-stock'), {
    priceOf: item => item.price,
    action: {
      label: 'Buy',
      disabled: item => player.money < item.price || player.inventory.isFull(),
      onClick(index) {
        const item = stock.slots[index];
        if (!item || player.money < item.price) return;
        if (transfer(stock, index, player.inventory)) {
          player.money -= item.price;
          recomputeStats(player);
          onChange();
        }
      },
    },
  });

  renderInventoryGrid(player.inventory, document.getElementById('shop-player-inv'), {
    drag: true,
    onChange,
    priceOf: item => Math.floor(item.price * SELL_RATIO),
    action: {
      label: 'Sell',
      onClick(index) {
        const item = player.inventory.slots[index];
        if (item && transfer(player.inventory, index, stock)) {
          player.money += Math.floor(item.price * SELL_RATIO);
          recomputeStats(player);
          onChange();
        }
      },
    },
  });
}
