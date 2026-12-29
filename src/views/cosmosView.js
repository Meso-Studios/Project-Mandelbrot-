import { Orbit, project, add, mul, dirOf } from '../gfx/cam.js';
import { rot4 } from '../gfx/cosmos.js';
import { clamp, smooth, lerp, YR, GYR, MYR } from '../core/units.js';
import { u01, hash2 } from '../core/rng.js';

export class CosmosView {
  constructor(app) { this.app = app; this.id = 'cosmos'; this.rig = new Orbit({ dist: 1.15, min: 0.012, max: 2.6, yaw: 0.7, pitch: 0.42, drift: 0.012 }); this.focus = [0.5, 0.5, 0.5]; this.slice = false; this.w = 0; this.spin4 = 0; }
  enter() { this.rig.drift = 0.012; }
  scaleAt(a) { return clamp(Math.pow(Math.max(a, 1e-30), 0.18), 0.02, 2.4); }
  update(dt) {
    const { app } = this, k = app.keys, s = this.rig.s.dist * dt * 0.7; this.rig.update(dt); if (app.U.D >= 4) this.spin4 += dt * 0.09;
    const f = mul(dirOf(this.rig.s.yaw, 0), -1), r = [-f[2], 0, f[0]], mv = app.move; if (mv[0] || mv[1] || mv[2]) { this.focus = add(add(add(this.focus, f, mv[1] * s), r, mv[0] * s), [0, 1, 0], mv[2] * s).map((v) => v - Math.floor(v)); this.rig.drift = 0; }
  }
  state() {
    const U = this.app.U, c = U.cosmo, t = this.app.t, a = c.aOf(t), D = c.growth(clamp(a, 1e-5, 1e4)), T = c.TOf(t), hot = c.Tdec, fog = smooth(hot * 0.42, hot * 1.05, T), old = t > 3e14 * YR ? 0.12 : lerp(1, 0.35, smooth(12, 14.5, Math.log10(t / YR))), light = clamp(1 - smooth(12.5, 14.3, Math.log10(Math.max(t / YR, 1))), 0, 1);
    return { a, D, T, fog, old, light };
  }
  draw(cam, q, time) {
    const { app } = this, U = app.U, s = this.state(), inflate = app.t < 1e-32 ? 1 : 0, rip = U.cosmo.fate === 'rip' ? smooth(0.93, 1, app.t / U.cosmo.tEnd) : 0;
    const early = s.fog > 0.02 ? clamp(s.T, 1500, 30000) : s.T > 700 ? s.T : 0; this.last = { scale: this.scaleAt(s.a) * (1 + rip * 5), D: s.D };
    app.cosmos.draw({ D: s.D, now: s.D, cam, scale: this.last.scale, focus: this.focus, webAlpha: s.old * (0.25 + 0.75 * smooth(0.02, 0.4, s.D)) * (1 - rip), heat: smooth(0.15, 0.7, s.D), galLum: s.light * (1 - rip) * (app.hideGalaxies ? 0 : 1), dim: U.D, rot4: rot4(this.spin4, this.spin4 * 0.63, this.spin4 * 0.31), slice: this.slice, w: this.w, e5: [Math.cos(this.spin4), Math.sin(this.spin4)], sel: app.sel?.kind === 'galaxy' ? app.sel.i : -1, early, fog: s.fog + (inflate ? 1 : 0), fogT: clamp(s.T, 1200, 15000), fogBright: lerp(0.32, 0.95, smooth(2500, 12000, s.T)) * (inflate ? 1.6 : 1), ripple: s.T < 1e10 ? 1 : 0.5, fogTint: s.T > 1e12 ? [1.05, 0.62, 1.35] : s.T > 1e8 ? [0.72, 0.86, 1.3] : [1, 0.95, 0.9], time });
  }
  post() { return { bloom: 0.32, exposure: 1.15, vignette: 0.5 }; }
  galaxyScreen(i, cam) { const U = this.app.U; if (!U.cat) return null; const L = this.last, p = U.galaxyPos(i, L.D, this.app.cosmos.snaps); const v = [0, 1, 2].map((k) => { let d = p[k] - this.focus[k]; return (d - Math.round(d)) * L.scale; }); if (U.D === 2) { v[2] = v[1]; v[1] = 0; } return [project(cam, v), v]; }
  pick(x, y, cam) {
    const U = this.app.U; if (!U.cat || !this.last || U.D > 3) { return U.cat ? { kind: 'galaxy', i: Math.floor(Math.random() * U.cat.n) } : null; } let best = null, bd = 0.028; const asp = cam.res[0] / cam.res[1];
    for (let i = 0; i < U.cat.n; i++) { if (U.cat.born[i] > this.last.D) continue; const [s] = this.galaxyScreen(i, cam); if (!s) continue; const d = Math.hypot((s[0] - x) * asp, s[1] - y) * (0.6 + 0.4 * s[2] / this.rig.s.dist) - 0.004 * (U.cat.mass[i] - 9); if (d < bd) { bd = d; best = i; } } return best === null ? null : { kind: 'galaxy', i: best };
  }
  labels(cam) { const a = this.app; if (a.sel?.kind !== 'galaxy' || !this.last || a.U.D > 3) return []; const s = this.galaxyScreen(a.sel.i, cam); return s && s[0] ? [{ x: s[0][0], y: s[0][1], text: a.U.galaxy(a.sel.i).name, on: true }] : []; }
  focusGalaxy(i) { const p = this.app.U.galaxyPos(i, this.last?.D ?? 1, this.app.cosmos.snaps); this.focus = p.slice(0, 3); this.rig.dist = 0.09; this.rig.drift = 0.03; }
}
export class GalaxyView {
  constructor(app) { this.app = app; this.id = 'galaxy'; this.rig = new Orbit({ dist: 2.3, min: 0.012, max: 5, yaw: 0.4, pitch: 0.62, drift: 0.01 }); }
  enter(i) { this.i = i; this.G = this.app.U.galaxy(i); this.rig.target = [0, 0, 0]; this.rig.dist = 2.3; this.rig.drift = 0.01; this.rig.s.dist = 4.5; }
  tMyr() { return Math.min(this.app.t / MYR, 2.5e6); }
  update(dt) { const { rig, app } = this; rig.update(dt); app.U.galaxyNow(this.G, app.t); if (app.sel?.kind === 'star') { const s = app.U.star(this.G, app.sel.id, app.t); this.selPos = s.pos; if (this.follow) rig.target = s.pos; } const mv = app.move; if (mv[0] || mv[1] || mv[2]) { const s = rig.s.dist * dt * 0.7, f = mul(dirOf(rig.s.yaw, 0), -1), r = [-f[2], 0, f[0]]; rig.target = add(add(add(rig.target, f, mv[1] * s), r, mv[0] * s), [0, 1, 0], mv[2] * s).map((v) => clamp(v, -1.5, 1.5)); this.follow = false; } }
  draw(cam, q, time) { this.app.galaxy.draw({ G: this.G, t: this.tMyr(), cam, q, time }); }
  post() { return { bloom: 0.26, exposure: 1.1, vignette: 0.45 }; }
  pick(x, y, cam) {
    const { G, app } = this, U = app.U, asp = cam.res[0] / cam.res[1]; const c = project(cam, [0, 0, 0]); if (c && Math.hypot((c[0] - x) * asp, c[1] - y) < 0.022) return { kind: 'hole', gal: this.i };
    let best = null, bd = 0.03; for (let id = 0; id < 26000; id++) { const s = U.star(G, id, app.t); if (!s.alive) continue; const p = project(cam, s.pos); if (!p) continue; const d = Math.hypot((p[0] - x) * asp, p[1] - y) - 0.0016 * Math.min(4, s.M); if (d < bd) { bd = d; best = id; } } return best === null ? null : { kind: 'star', gal: this.i, id: best };
  }
  labels(cam) { const out = [], c = project(cam, [0, 0, 0]); if (c && this.rig.s.dist < 1.2) out.push({ x: c[0], y: c[1], text: 'Central black hole', act: () => this.app.go('hole', { gal: this.i }) }); if (this.app.sel?.kind === 'star' && this.selPos) { const p = project(cam, this.selPos); if (p) out.push({ x: p[0], y: p[1], text: this.app.selName(), on: true }); } return out; }
}
export class HoleView {
  constructor(app) { this.app = app; this.id = 'hole'; this.rig = new Orbit({ dist: 19, min: 1.6, max: 60, yaw: 0.3, pitch: 0.16, drift: 0.02, fov: 55 }); }
  enter(o) { this.o = o; this.rig.dist = 19; this.rig.s.dist = 40; if (o.gal !== undefined && !o.stellar) { const G = this.app.U.galaxy(o.gal); this.M = G.smbh; this.G = G; } else { this.M = o.M; this.G = null; } }
  update(dt) { this.rig.update(dt); if (this.G) this.app.U.galaxyNow(this.G, this.app.t); }
  draw(cam, q, time) { const G = this.G, L = this.app.U.laws, on = G ? clamp(0.25 + G.agnNow * 1.2, 0.25, 1.4) * (this.app.t > 3e14 * YR ? 0 : 1) : 0.7, Td = clamp(7600 * Math.pow(this.M / 4e6, -0.12) * Math.pow(on, 0.25), 3500, 19000); this.app.hole.draw({ cam, q, time, disk: on, Td, normal: [0.12, 0.98, 0.1], rin: 3, spin: 0.3, sky: { uSkySeed: G ? G.seed : 9, uGalB: 1.4, uGalN: [0.2, 0.93, 0.3], uGalC: [0.6, 0, 0.8], uSkyStars: 1 } }); }
  post() { return { bloom: 0.34, exposure: 1.05, vignette: 0.4 }; }
  pick() { return null; } labels() { return []; }
}
