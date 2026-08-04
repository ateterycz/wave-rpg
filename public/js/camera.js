import { WORLD, VIEW } from './config.js';

export function createCamera() {
  return { x: 0, y: 0, w: VIEW.w, h: VIEW.h };
}

export function followCamera(cam, target) {
  cam.x = Math.max(0, Math.min(WORLD.w - cam.w, target.x - cam.w / 2));
  cam.y = Math.max(0, Math.min(WORLD.h - cam.h, target.y - cam.h / 2));
}

export function screenToWorld(cam, sx, sy) {
  return { x: sx + cam.x, y: sy + cam.y };
}
