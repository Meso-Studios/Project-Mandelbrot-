import { clamp } from '../core/units.js';
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (v) => Math.hypot(v[0], v[1], v[2]), norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
export function camera(pos, f, res, fov = 50, up = [0, 1, 0]) { f = norm(f); const r = norm(cross(f, up)), u = cross(r, f), portrait = res[1] > res[0], tan = Math.tan(fov * Math.PI / 360) * (portrait ? Math.min(1.7, res[1] / res[0]) * 0.75 : 1); return { pos, f, r, u, tan, res, proj: [res[1] / res[0] / tan, 1 / tan] }; }
/** Turn a camera slightly so the thing it faces sits off centre (x, y in half-screens), clear of the panels */
export function nudge(c, x, y = 0) { if (!x && !y) return c; const a = Math.atan(x / c.proj[0]), b = Math.atan(y / c.proj[1]), f1 = add(mul(c.f, Math.cos(a)), c.r, Math.sin(a)), r = add(mul(c.r, Math.cos(a)), c.f, -Math.sin(a)), f = add(mul(f1, Math.cos(b)), c.u, Math.sin(b)), u = add(mul(c.u, Math.cos(b)), f1, -Math.sin(b)); return { ...c, f, r, u }; }
/** Project a point to 0..1 screen coordinates, or null when behind */
export function project(cam, p) { const v = sub(p, cam.pos), z = dot(v, cam.f); if (z <= 1e-9) return null; return [0.5 + 0.5 * dot(v, cam.r) / z * cam.proj[0], 0.5 - 0.5 * dot(v, cam.u) / z * cam.proj[1], z]; }
export function rayAt(cam, x, y) { const a = (x * 2 - 1) / cam.proj[0], b = (1 - y * 2) / cam.proj[1]; return norm(add(add(cam.f, cam.r, a), cam.u, b)); }
/** View a camera from inside another frame: origin P, radius R, axes E = [ex, ey, ez] */
export function into(cam, P, R, E) { const v = mul(sub(cam.pos, P), 1 / R), T = (a) => [dot(a, E[0]), dot(a, E[1]), dot(a, E[2])]; return { ...cam, pos: T(v), f: T(cam.f), r: T(cam.r), u: T(cam.u) }; }
export class Orbit {
  constructor(o) { Object.assign(this, { yaw: 0.6, pitch: 0.4, dist: 3, min: 0.1, max: 10, target: [0, 0, 0], fov: 50, drift: 0 }, o); this.s = { yaw: this.yaw, pitch: this.pitch, dist: this.dist, target: [...this.target] }; }
  drag(dx, dy) { const k = 0.0052; this.yaw -= dx * k; this.pitch = clamp(this.pitch + dy * k, -1.52, 1.52); }
  zoom(f) { this.dist = clamp(this.dist * f, this.min, this.max); }
  snap() { const s = this.s; s.yaw = this.yaw; s.pitch = this.pitch; s.dist = this.dist; s.target = [...this.target]; }
  update(dt) { const s = this.s, k = 1 - Math.exp(-dt * 9); this.yaw += this.drift * dt; s.yaw += (this.yaw - s.yaw) * k; s.pitch += (this.pitch - s.pitch) * k; s.dist *= Math.pow(this.dist / s.dist, k); for (let i = 0; i < 3; i++) s.target[i] += (this.target[i] - s.target[i]) * k; }
  cam(res) { const s = this.s, d = dirOf(s.yaw, s.pitch); return camera(add(s.target, d, s.dist), mul(d, -1), res, this.fov); }
}
