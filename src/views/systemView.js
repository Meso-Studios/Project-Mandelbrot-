import { Orbit, project, add, sub, mul, norm, cross, dot, len, dirOf, into } from '../gfx/cam.js';
import { orbitPos, period, NBody } from '../physics/orbits.js';
import { habitableZone } from '../physics/stars.js';
import { clamp, smooth, lerp, YR, MYR, GYR, DAY } from '../core/units.js';
import { hash2, u01, Rng } from '../core/rng.js';
import { lookOf, spinMatrix } from '../gfx/look.js';
import { frameAt, roughFrame, moonWorld } from '../world.js';
import { civAt } from '../life/evolution.js';
import { HASH, COLOR } from '../gfx/glsl.js';

const LINE_V = `layout(location=0) in vec3 aP;layout(location=1) in float aT;uniform vec3 uCam,uR,uU,uF;uniform vec2 uProj;out float vT;void main(){vec3 v=aP-uCam;float z=dot(v,uF);gl_Position=vec4(vec2(dot(v,uR),dot(v,uU))*uProj,0.,z);vT=aT;}`;
const LINE_F = `in float vT;out vec4 o;uniform vec4 uC;uniform float uHead;void main(){float k=fract(uHead-vT);o=vec4(uC.rgb*uC.a*(.16+.84*pow(1.-k,3.)),0.);}`;
const BELT_V = `uniform vec3 uCam,uR,uU,uF,uCol;uniform vec2 uProj;uniform float uA0,uA1,uT,uM,uEx,uPx,uThk;uniform uint uSeed;out vec3 vC;${HASH}void main(){uint h=h2(uSeed,uint(gl_VertexID));float a=mix(uA0,uA1,sqrt(u01(h))),e=u01(pcg(h^3u))*.12,p=6.2831853*u01(pcg(h));float n=6.2831853*sqrt(uM/(a*a*a))*uT;float th=p+n;float r=a*(1.-e*cos(th-p*3.));r=pow(r,uEx);vec3 w=vec3(r*cos(th),r*uThk*(u01(pcg(h^7u))-.5),r*sin(th))-uCam;float z=dot(w,uF);gl_Position=vec4(vec2(dot(w,uR),dot(w,uU))*uProj,0.,z);gl_PointSize=clamp(uPx/max(z,.01)*(.4+u01(h^99u)),1.,5.);vC=uCol*(.15+.5*u01(pcg(h^21u)))*smoothstep(0.,.02,z);}`;
const BELT_F = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;if(dot(p,p)>1.)discard;o=vec4(vC,0.);}`;
const ZONE_V = `uniform vec3 uCam,uR,uU,uF;uniform vec2 uProj;uniform float uRad;out vec2 vP;void main(){vec2 q=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:-1.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:-1.)*uRad;vP=q;vec3 v=vec3(q.x,0.,q.y)-uCam;float z=dot(v,uF);gl_Position=vec4(vec2(dot(v,uR),dot(v,uU))*uProj,0.,z);}`;
const ZONE_F = `in vec2 vP;out vec4 o;uniform vec2 uZ;void main(){float r=length(vP);float a=smoothstep(uZ.x*.97,uZ.x*1.04,r)*smoothstep(uZ.y*1.03,uZ.y*.96,r);o=vec4(vec3(.08,.42,.36)*a*.10,0.);}`;

/** Axis frame of a planet: [ex, ey(spin axis), ez] in system coordinates */
export function axisFrame(p) { const k = u01(hash2(p.seed, 0xa1)) * 6.283, s = Math.sin(p.obliq), n = [s * Math.cos(k), Math.cos(p.obliq), s * Math.sin(k)], ex = norm(Math.abs(n[2]) < 0.95 ? cross(n, [0, 0, 1]) : [1, 0, 0]); return [ex, n, cross(ex, n)]; }
export const toFrame = (E, v) => [dot(v, E[0]), dot(v, E[1]), dot(v, E[2])];
/** Rotation angle about the axis. Locked worlds keep one face to the star. */
export function spinAngle(p, f, t, sunEq, vis) { if (f && f.locked || p.lock < t) return Math.atan2(-sunEq[2], sunEq[0]); const P = (f?.rot || p.rot0 || 24) * 3600, x = (vis ?? t) / P; return 2 * Math.PI * (x - Math.floor(x)); }

export class SystemView {
  constructor(app) { this.app = app; this.id = 'system'; this.rig = new Orbit({ dist: 6, min: 0.02, max: 160, yaw: 0.8, pitch: 0.5 }); this.true = false; this.lines = new Map(); }
  enter(S) { this.S = S; this.nb = null; this.focusP = -1; this.vt = this.app.t; const out = S.planets.length ? S.planets[S.planets.length - 1].a : 5; this.rig.max = 40 * Math.pow(out, 0.55) + 20; this.rig.dist = clamp(2.7 * Math.pow(Math.min(out, 30), 0.55), 1.2, 60); this.rig.s.dist = this.rig.dist * 4; this.rig.target = [0, 0, 0]; this.freeLines(); this.app.needSystem(S); }
  freeLines() { const gl = this.app.g.gl; for (const l of this.lines.values()) { gl.deleteBuffer(l.b); gl.deleteVertexArray(l.v); } this.lines.clear(); }
  get ex() { return this.true ? 1 : 0.55; }
  sq(v) { const r = len(v); return r < 1e-9 ? v : mul(v, Math.pow(r, this.ex - 1)); }
  posAU(p, t) { if (this.nb) { const b = this.nb.b.find((q) => q.ref === p); const s = this.nb.b[0].x; return b ? sub(b.x, s) : [1e4, 0, 0]; } return orbitPos(p, this.star.M, t, this.app.U.laws.G); }
  radius(p) { return this.true ? p.r * 4.26e-5 : 0.021 * Math.pow(p.r, 0.5) * Math.min(1, Math.pow(p.a, this.ex) * 6) * (this.S.planets.length > 9 ? 0.85 : 1); }
  starR() { const inner = this.S.planets[0] ? Math.pow(this.S.planets[0].a, this.ex) : 1, R = Math.max(this.star.R, 1e-4); return this.true ? R * 0.00465 : clamp(0.075 * Math.pow(R, 0.4), 0.012, Math.max(0.02, inner * 0.55)) * (R > 20 ? Math.pow(R / 20, 0.25) : 1); }
  update(dt) {
    const { app, S } = this, U = app.U; this.star = U.starAt(S, app.t); const inner = S.planets.length ? period(S.planets[0].a, Math.max(this.star.M, 0.01), U.laws.G) : 1e7;
    // At high speed planets would strobe, so the drawn phase advances by at most a fifth of the innermost orbit per frame
    const adv = app.dtSim; this.vt += Math.sign(adv) * Math.min(Math.abs(adv), inner * 0.09); if (Math.abs(this.vt - app.t) > inner * 5e6 || app.jumped) this.vt = app.t; if (Math.abs(adv) < inner * 0.09) this.vt += (app.t - this.vt) * 0; this.fast = Math.abs(adv) > inner * 0.09;
    if (this.nb) { const yr = Math.min(Math.abs(adv) / YR, inner / YR * 0.2); if (yr > 0) this.nb.advance(yr); while (this.nb.log.length) { const e = this.nb.log.shift(); app.toast(e.type === 'hit' ? `${e.a} crashes into ${e.b === 'star' ? 'the star' : e.b} at ${e.v.toFixed(0)} km/s` : `${e.a} is thrown out of the system`); } }
    this.rig.update(dt); if (this.focusP >= 0) { const p = S.planets[this.focusP]; if (p) this.rig.target = this.sq(this.posAU(p, this.vt)); }
    this.hz = U.d.stars > 0.1 && this.star.L > 0 ? habitableZone(this.star, U.d) : null;
  }
  chaos(on) { this.nb = on ? NBody.fromSystem({ star: this.star, planets: this.S.planets }, this.vt, this.app.U.laws) : null; }
  line(p) { const { g } = this.app; const k = p.i + (this.true ? 't' : ''); let l = this.lines.get(k); if (l && l.a === p.a && l.e === p.e) return l; if (l) { g.gl.deleteBuffer(l.b); g.gl.deleteVertexArray(l.v); } const n = 240, d = new Float32Array((n + 1) * 4), P = period(p.a, this.star.M, this.app.U.laws.G); for (let i = 0; i <= n; i++) { const v = this.sq(orbitPos({ ...p, prec: 0, M0: 0 }, this.star.M, i / n * P * 0.999999, this.app.U.laws.G)); d.set([...v, i / n], i * 4); } const b = g.buffer(d); l = { a: p.a, e: p.e, b, v: g.vao([[b, 0, 3, g.gl.FLOAT, false, 16, 0], [b, 1, 1, g.gl.FLOAT, false, 16, 12]]), n: n + 1 }; this.lines.set(k, l); return l; }
  planetLook(p, Ppos, far, f, cam, q, time, R) {
    const { app } = this, U = app.U, E = axisFrame(p), sunS = norm(mul(Ppos, -1)), sunE = toFrame(E, sunS), age = app.t - this.S.birth, h = app.hist(p); f = f || (h ? frameAt(h, age) : roughFrame(p, this.star.L, age));
    const a = spinAngle(p, f, age, sunE, far ? this.vt - this.S.birth : app.visT), veg = app.vegOf(p, h, age), v = lookOf(p, f, { rgb: this.star.rgb }, { matter: U.matter, ageS: age, civ: h ? civAt(h.civ, age) : null, veg, gfx: app.planetGfx, q, time, spin: spinMatrix(a), far }); v.sun = sunE; const br = clamp(Math.pow(Math.max(f.S, 1e-6) / 1361, 0.12), 0.45, 1.5); v.sunC = this.star.rgb.map((c) => c * 1.25 * br); if (!v.gas) { v.B = app.planetGfx.bake(p.key || p.name, v.L, q.height > 1024 && far ? { ...q, height: 1024 } : q, age / MYR); v.rock.uSea = app.planetGfx.seaLevel(v.B, f.ocean); } return { v, E, f, sunE, ang: a, h };
  }
  draw(cam, q, time) {
    const { app, S } = this, { g, planetGfx: G } = app, gl = g.gl, U = app.U; G.skyPass(app.skyOf(S), cam); if (!this.star || !this.star.M) return; const C = { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj };
    g.add(); if (this.hz && !app.cleanView) { g.use(g.program('zone', ZONE_V, ZONE_F), { ...C, uRad: Math.pow(this.hz[1], this.ex) * 1.1, uZ: this.hz.map((r) => Math.pow(r, this.ex)) }); gl.bindVertexArray(g.vao0); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    S.belts.forEach((b, i) => { g.use(g.program('belt', BELT_V, BELT_F), { ...C, uCol: b.ice ? [0.5, 0.6, 0.75] : [0.7, 0.58, 0.45], uA0: b.a0, uA1: b.a1, uT: (this.vt / YR) % 1e5, uM: this.star.M, uEx: this.ex, uPx: 0.0035 * cam.res[1] / cam.tan, uThk: 0.07, uSeed: hash2(S.seed, i) }); gl.bindVertexArray(g.vao0); gl.drawArrays(gl.POINTS, 0, Math.round(q.stars / 40)); });
    if (!app.cleanView) for (const p of S.planets) { if (this.nb) continue; const l = this.line(p), P = period(p.a, this.star.M, U.laws.G); g.use(g.program('line', LINE_V, LINE_F), { ...C, uC: [0.45, 0.58, 0.8, app.sel?.kind === 'planet' && app.sel.p === p ? 0.9 : 0.34], uHead: ((this.vt / P) % 1 + p.M0 / 6.283185 + 2) % 1 }); gl.bindVertexArray(l.v); gl.drawArrays(gl.LINE_STRIP, 0, l.n); } g.opaque();
    const list = [{ star: this.star, pos: [0, 0, 0], R: this.starR() }]; if (S.companion) { const c = S.companion, P = period(c.a, S.M + c.M, U.laws.G), th = c.M0 + 2 * Math.PI * ((this.vt / P) % 1), cs = U.starAt({ ...S, M: c.M }, app.t); list.push({ star: cs, pos: this.sq([c.a * Math.cos(th), 0, c.a * Math.sin(th)]), R: clamp(this.starR() * Math.pow(Math.max(cs.R, 0.01) / Math.max(this.star.R, 0.01), 0.4), 0.008, 0.6) }); }
    this.screen = []; for (const p of S.planets) { const au = this.posAU(p, this.vt); if (len(au) > 9e3) continue; list.push({ p, au, pos: this.sq(au), R: this.radius(p) }); }
    list.forEach((o) => (o.d = dot(sub(o.pos, cam.pos), cam.f))); list.sort((a, b) => b.d - a.d);
    for (const o of list) {
      if (o.star) { const s = o.star; if (!s.L && s.phase !== 11) continue; if (s.phase === 11) { G.star({ T: 3000, time: time % 1000, spots: 0, rot: 0, act: 0, lum: 0.0, seed: 1 }, into(cam, o.pos, o.R * 0.5, [[1, 0, 0], [0, 1, 0], [0, 0, 1]])); continue; } G.star({ T: s.T, time: time % 2000, spots: clamp(1.2 - s.T / 9000, 0, 0.9), rot: 0.04, act: clamp(1.4 - s.T / 7000, 0.1, 1), lum: s.phase === 8 ? 8 : s.phase === 9 || s.phase === 10 ? 1.8 : 1.15, seed: S.seed, neb: s.nebula || (s.snr !== undefined ? smooth(3e5 * YR, 0, s.snr) : 0), dyson: this.app.dysonOf(S) }, into(cam, o.pos, o.R, [[1, 0, 0], [0, 1, 0], [0, 0, 1]])); continue; }
      const px = o.R / Math.max(o.d, 1e-6) / cam.tan * cam.res[1]; if (o.d > 0 && px > 0.15) { const L = this.planetLook(o.p, o.au, px < 260, null, cam, q, time); G.draw(L.v, into(cam, o.pos, o.R, L.E), q); }
      this.screen.push({ p: o.p, s: project(cam, o.pos), px });
    }
  }
  post() { return { bloom: 0.3, exposure: 1.05, vignette: 0.4 }; }
  pick(x, y, cam) { const asp = cam.res[0] / cam.res[1]; let b = null, bd = 0.045; for (const o of this.screen || []) { if (!o.s) continue; const d = Math.max(0, Math.hypot((o.s[0] - x) * asp, o.s[1] - y) - o.px / cam.res[1]); if (d < bd) { bd = d; b = o.p; } } if (b) return { kind: 'planet', p: b }; const c = project(cam, [0, 0, 0]); if (c && Math.hypot((c[0] - x) * asp, c[1] - y) < 0.08) return { kind: 'sun' }; return null; }
  labels() { return this.app.cleanView ? [] : (this.screen || []).filter((o) => o.s).map((o) => ({ x: o.s[0], y: o.s[1], text: o.p.name.split(' ').slice(-1)[0], sub: this.app.hist(o.p)?.lively, on: this.app.sel?.p === o.p, tap: { kind: 'planet', p: o.p } })); }
}
export class PlanetView {
  constructor(app) { this.app = app; this.id = 'planet'; this.rig = new Orbit({ dist: 3.2, min: 1.025, max: 30, yaw: 0.4, pitch: 0.25, fov: 42 }); }
  enter({ S, p, parent, k }) { this.S = S; this.p = p; this.parent = parent || null; this.ore = 0; this.rig.dist = 3.3; this.rig.s.dist = 9; this.rig.drift = 0; this.app.system.S = S; this.app.system.star = this.app.U.starAt(S, this.app.t); if (this.app.system.vt === undefined) this.app.system.vt = this.app.t; this.app.needHistory(p, S); const E = axisFrame(p), au = this.posAU(), s = toFrame(E, norm(mul(au, -1))); this.rig.yaw = Math.atan2(s[0], s[2]) + 0.55; this.rig.snap(); this.rig.s.dist = 9; }
  posAU() { const sys = this.app.system, o = this.parent || this.p; if (o.library) return [o.a, 0, 0]; sys.star ||= this.app.U.starAt(this.S, this.app.t); return orbitPos(o, Math.max(sys.star.M, 0.01), this.app.t, this.app.U.laws.G); }
  update(dt) { const { app } = this; app.system.star = app.U.starAt(this.S, app.t); app.system.vt = app.t; this.rig.update(dt); }
  draw(cam, q, time) {
    const { app, p, S } = this, sys = app.system, G = app.planetGfx; G.skyPass(app.skyOf(S), cam); let au = this.posAU(); const age = app.t - S.birth;
    // A moon keeps its parent in the sky
    const hist = app.hist(p); const L = sys.planetLook(p, au, false, p.library ? p.library.frame : null, cam, q, time); this.L = L; if (p.library) { L.v.sunC = L.v.sunC.map((c) => c); }
    if (this.ore) { const el = p.el, Z = this.ore, c = el.crust[Z]; L.v.rock && (L.v.rock.uOre = [Z, clamp(0.4 + Math.log10(Math.max(c, 1e-14) * 1e6) / 7, -0.6, 1), (Z * 0.137) % 1, 1]); }
    if (app.strike && app.strike.p === p) { app.strike.f += app.realDt * 0.16; if (app.strike.f > 1) app.strike = null; else if (L.v.rock) L.v.rock.uHitD = [...app.strike.dir, app.strike.f]; }
    if (hist && !p.library) { const e = hist.events.find((e) => e.dir && e.t <= age && age - e.t < Math.max(Math.abs(app.dtSim) * 26, 1)); if (e && L.v.rock) L.v.rock.uHitD = [...e.dir, clamp((age - e.t) / Math.max(Math.abs(app.dtSim) * 26, 1), 0.02, 1)]; }
    const bodies = [{ z: 0, main: true }]; const add_ = (w, pos, r, E, src) => bodies.push({ w, pos, r, E, src, z: dot(sub(pos, cam.pos), cam.f) });
    (this.parent ? [] : p.moons || []).forEach((m) => { const w = moonWorld(m, p, S), th = m.M0 + 2 * Math.PI * ((app.t / m.period) % 1), pos = [m.a * Math.cos(th), m.a * Math.sin(th) * Math.sin(m.inc), m.a * Math.sin(th) * Math.cos(m.inc)]; add_(w, pos, m.r / p.r, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], m); });
    if (this.parent) { const m = this.p, th = Math.PI + m.M0 + 2 * Math.PI * ((app.t / m.period) % 1), d = m.a * this.parent.r / m.r; add_(this.parent, [d * Math.cos(th), 0, d * Math.sin(th)], this.parent.r / m.r, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], this.parent); }
    bodies[0].z = dot(mul(cam.pos, -1), cam.f); bodies.sort((a, b) => b.z - a.z); this.moonsOn = [];
    const starDir = L.sunE, sd = 60; const sc = into(cam, mul(starDir, sd), Math.max(0.12, sd * sys.star.R * 0.00465 / Math.max(p.a, 0.001) * 1.6), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]); G.star({ T: sys.star.T || 3000, time: time % 1000, spots: 0, rot: 0, act: 0.2, lum: sys.star.L > 0 ? 3 : 0, seed: 3 }, sc);
    for (const b of bodies) { if (b.main) { G.draw(L.v, cam, q); continue; } if (b.z < 0) continue; const m = b.w, far = b.r / b.z / cam.tan * cam.res[1] < 200, h = app.hist(m), f = h ? frameAt(h, age) : roughFrame(m, sys.star.L, age), K = sys.planetLook(m, au, far, f, cam, q, time); K.v.sun = L.sunE; K.v.sunC = L.v.sunC; G.draw(K.v, into(cam, b.pos, b.r, b.E), q); this.moonsOn.push({ m: b.src, w: m, s: project(cam, b.pos), px: b.r / b.z / cam.tan * cam.res[1] }); }
  }
  post() { return { bloom: 0.2, exposure: 1.12, vignette: 0.38 }; }
  /** latitude/longitude under the pointer */
  latlon(x, y, cam) { const a = (x * 2 - 1) / cam.proj[0], b = (1 - y * 2) / cam.proj[1], d = norm(add(add(cam.f, cam.r, a), cam.u, b)), o = cam.pos, B = dot(o, d), h = B * B - (dot(o, o) - 1); if (h < 0) return null; const n = add(o, d, -B - Math.sqrt(h)), c = Math.cos(this.L.ang), s = Math.sin(this.L.ang), bx = n[0] * c - n[2] * s, bz = n[0] * s + n[2] * c; return { lat: Math.asin(clamp(n[1], -1, 1)), lon: Math.atan2(-bz, bx) }; }
  pick(x, y, cam) { const asp = cam.res[0] / cam.res[1]; for (const o of this.moonsOn || []) if (o.s && Math.hypot((o.s[0] - x) * asp, o.s[1] - y) < 0.03 + o.px / cam.res[1]) return o.m.isMoon || o.w.isMoon ? { kind: 'moon', p: this.p, m: o.m } : { kind: 'planet', p: this.parent }; const ll = this.latlon(x, y, cam); return ll ? { kind: 'site', ...ll } : null; }
  labels(cam) { const out = (this.moonsOn || []).filter((o) => o.s && !this.app.cleanView).map((o) => ({ x: o.s[0], y: o.s[1], text: o.m.name, tap: o.w.isMoon ? { kind: 'moon', p: this.p, m: o.m } : { kind: 'planet', p: this.parent } })); const s = this.app.sel; if (s?.kind === 'site' && this.L) { const d = [Math.cos(s.lat) * Math.cos(s.lon), Math.sin(s.lat), -Math.cos(s.lat) * Math.sin(s.lon)], c = Math.cos(this.L.ang), n = Math.sin(this.L.ang), v = [d[0] * c + d[2] * n, d[1], -d[0] * n + d[2] * c]; if (dot(v, cam.pos) > 1) { const p = project(cam, v); if (p) out.push({ x: p[0], y: p[1], text: 'Land here', on: true, act: () => this.app.land(s.lat, s.lon) }); } } return out; }
}
