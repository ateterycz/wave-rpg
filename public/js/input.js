// Keyboard/mouse state singleton. UI-level key handling (pause, debug keys)
// lives in main.js; this module only tracks held state for gameplay.
export const input = {
  keys: new Set(),
  mouse: { x: 0, y: 0, down: false },
};

export function bindInput(canvas) {
  window.addEventListener('keydown', e => input.keys.add(e.code));
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  window.addEventListener('blur', () => { input.keys.clear(); input.mouse.down = false; });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  }
  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', e => { toCanvas(e); if (e.button === 0) input.mouse.down = true; });
  window.addEventListener('mouseup', e => { if (e.button === 0) input.mouse.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}

// Normalized WASD/arrow movement vector (diagonals are not 1.41x faster).
export function moveVector() {
  let x = 0, y = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (x && y) { const inv = Math.SQRT1_2; x *= inv; y *= inv; }
  return { x, y };
}
