// The conductor: owns the clock, the camera, the workers and whichever scale of reality you are looking at.
import { GL, QUALITY } from './gfx/gl.js';
import { Post } from './gfx/post.js';
import { CosmosScene } from './gfx/cosmos.js';
import { GalaxyScene } from './gfx/galaxy.js';
import { HoleScene } from './gfx/hole.js';
import { PlanetGfx } from './gfx/planet.js';
import { SurfaceScene } from './gfx/surface.js';
import { pigmentRGB, landform } from './gfx/look.js';
import { meshBody, meshPlant, skinOf } from './gfx/creature.js';
import { camera, Orbit, norm, nudge } from './gfx/cam.js';
import { Universe, moonWorld, frameAt } from './world.js';
import { GRID } from './physics/nbody.js';
import { CosmosView, GalaxyView, HoleView } from './views/cosmosView.js';
import { SystemView, PlanetView } from './views/systemView.js';
import { SurfaceView } from './views/surfaceView.js';
import { freshSeed, hash2, hash3, u01 } from './core/rng.js';
import { clamp, smooth, lerp, YR, MYR, GYR, DAY } from './core/units.js';
import { defaultLaws } from './physics/laws.js';
import { civAt } from './life/evolution.js';
import { T } from './life/dna.js';

const worker = (path) => new Worker(new URL(path, import.meta.url), { type: 'module' });
export class App {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.mobile = opts.mobile; this.g = new GL(canvas); this.post_ = new Post(this.g); this.level = opts.quality ?? 1; this.q = QUALITY[this.level]; this.dyn = 1; this.keys = new Set(); this.move = [0, 0, 0]; this.stick = [0, 0, 0]; this.time = 0; this.visT = 0; this.frame = 0; this.realDt = 0.016; this.dtSim = 0; this.playing = true; this.dir = 1; this.lograte = 13; this.intro = null; this.sel = null; this.path = [];
    this.cosmos = new CosmosScene(this.g); this.galaxy = new GalaxyScene(this.g); this.hole = new HoleScene(this.g); this.planetGfx = new PlanetGfx(this.g); this.surface = new SurfaceScene(this.g);
    this.vCosmos = new CosmosView(this); this.vGalaxy = new GalaxyView(this); this.vHole = new HoleView(this); this.system = new SystemView(this); this.planet = new PlanetView(this); this.vSurface = new SurfaceView(this); this.view = this.vCosmos;
    this.unis = []; this.job = 0; this.hists = new Map(); this.hq = []; this.hw = []; this.hid = 0; this.simF = 0; this.ui = null; this.shots = new Map(); this.found = []; this.survey = { stars: 0, worlds: 0, alive: 0, on: false, base: [0, 0, 0] }; this.sworkers = []; this.fadeT = 1; this.fps = 60; this.slowT = 0;
    this.resize(); addEventListener('resize', () => this.resize()); this.last = performance.now(); this.loop = this.loop.bind(this);
  }
  setQuality(l) { this.level = l; this.q = QUALITY[l]; this.dyn = 1; this.resize(true); if (this.U) this.runWeb(); if (this.view === this.vSurface) { const s = this.vSurface; s.enter({ S: s.S, p: s.p, parent: s.parent, lat: s.lat, lon: s.lon, species: s.want ?? undefined }); } }
  resize() { const d = Math.min(devicePixelRatio || 1, this.q.dpr) * this.q.scale * this.dyn, w = Math.max(160, Math.round(innerWidth * d)), h = Math.max(120, Math.round(innerHeight * d)); this.canvas.width = w; this.canvas.height = h; this.res = [w, h]; this.post_.resize(w, h, this.q.bloom); }

  // ---- universes -----------------------------------------------------------------------------------------
  bigBang(seed = freshSeed(), laws = defaultLaws(), { at, name, intro = true } = {}) {
    const U = new Universe(seed, laws, name); U.born = Date.now(); this.unis.push(U); this.enterUniverse(U, at ?? (intro ? 1e-42 : U.cosmo.t0), intro && at === undefined); return U;
  }
  enterUniverse(U, t, intro = false) { this.stopSurvey(); this.U = U; this.t = Math.min(t, U.cosmo.tEnd * (1 - 1e-6)); this.visT = 0; this.sel = null; this.hists.clear(); this.shots.clear(); this.found = []; this.survey = { stars: 0, worlds: 0, alive: 0, on: false, base: [0, 0, 0] }; this.go('cosmos'); this.runWeb(); this.intro = intro ? { f: 0 } : null; this.playing = true; if (!intro) this.lograte = Math.log10(3e6 * YR); this.ui?.universe(); }
  fork(laws, seed) { const U = this.U, name = `${U.name.replace(/ universe.*$/, '')} branch ${this.unis.filter((u) => u.seed === U.seed).length}`; return this.bigBang(seed ?? U.seed, laws, { at: this.t, name, intro: false }); }
  runWeb() {
    const U = this.U, q = this.q, job = ++this.job; this.nb?.terminate(); this.cosmos.clear(); U.cat = null; U.gals.clear(); this.simF = 0.001; const D = U.D, n = GRID[D][q.web] ** D, want = [2.6e5, 1e6, 2e6][this.level]; const w = (this.nb = worker('./physics/nbody.worker.js'));
    w.onmessage = ({ data }) => { if (data.job !== this.job) return; if (data.type === 'progress') this.simF = data.f; else if (data.type === 'snap') this.cosmos.addSnapshot(data.i, data.s); else if (data.type === 'galaxies') { U.attach(data.g); this.cosmos.setGalaxies(U.cat); this.simF = 1; w.terminate(); this.ui?.universe(); } else this.toast('The gravity run failed: ' + data.message.split('\n')[0]); };
    w.onerror = (e) => this.toast('The gravity run failed to start: ' + e.message); w.postMessage({ laws: U.laws, seed: U.seed, quality: q.web, tracers: clamp(Math.round(want / n), 1, 8), galaxies: q.galaxies, job });
  }
  // ---- clock ------------------------------------------------------------------------------------------------
  get rate() { return Math.pow(10, this.lograte) * this.dir; }
  tick(dt) {
    this.jumped = false; const U = this.U, end = U.cosmo.tEnd, t0 = this.t;
    if (this.intro) {   // the bang itself plays on a logarithmic clock, then hands over to an ordinary one
      const I = this.intro, L = Math.log10(this.t); let v = this.t < 1e-30 ? 5 : this.t < 1 ? 7.5 : this.t < U.cosmo.tDec * 0.5 ? 3.2 : this.t < U.cosmo.tDec * 6 ? 0.42 : 0; if (this.simF < 0.3 && this.t > U.cosmo.tDec * 0.4) v *= 0.35;
      if (v) this.t = Math.pow(10, L + v * dt); else { I.f += dt; const tgt = Math.min(U.cosmo.t0, end * 0.45); this.t += dt * tgt / 26 * smooth(0, 3, I.f) + this.t * dt * 0.35 * (1 - smooth(0, 6, I.f)); if (this.t >= tgt) { this.t = tgt; this.intro = null; this.lograte = Math.log10(3e6 * YR); this.ui?.introDone(); } }
    } else if (this.playing) this.t += this.rate * dt;
    if (this.t >= end) { this.t = end * (1 - 1e-9); if (this.playing) { this.playing = false; this.toast(U.cosmo.fate === 'rip' ? 'Space tore itself apart. Nothing comes after this.' : 'Everything met in one point. Nothing comes after this.'); } }
    this.t = clamp(this.t, 1e-43, 1e115 * YR); this.dtSim = this.t - t0; const day = 86400; this.visT += clamp(this.dtSim, -day * 0.05, day * 0.05); if (Math.abs(this.dtSim) < day * 0.05) this.visT += (((this.t % 1e9) - (this.visT % 1e9)) || 0) * 0;
    const e = U.cosmo.era(this.t); if (e !== this.eraNow) { if (this.eraNow && Math.abs(Math.log10(this.t / t0)) < 0.5 && this.t > t0) this.ui?.era(e); this.eraNow = e; }
  }
  /** The survey looks at one moment in time; when you have moved far from it, it starts over */
  watch() { if (this.intro || !this.U.cat || this.simF < 1 || this.frame % 40) return; if (!this.survey.on || Math.abs(Math.log(this.t / this.surveyT)) > 0.3 && performance.now() - (this.surveyAt || 0) > 4000) { this.surveyAt = performance.now(); this.restartSurvey(); } }
  jump(t) { if (this.intro) { this.intro = null; this.lograte = Math.log10(3e6 * YR); this.ui?.introDone(); } this.t = clamp(t, 1e-43, this.U.cosmo.tEnd * (1 - 1e-9)); this.jumped = true; this.eraNow = this.U.cosmo.era(this.t); this.system.vt = this.t; if (this.view === this.vSurface && !this.vSurface.p.library) { const s = this.vSurface; s.enter({ S: s.S, p: s.p, parent: s.parent, lat: s.lat, lon: s.lon }); } this.ui?.refresh(true); }
  // ---- navigation -------------------------------------------------------------------------------------------
  go(id, o) {
    if (this.view?.leave && id !== 'surface') this.view.leave(); const V = { cosmos: this.vCosmos, galaxy: this.vGalaxy, hole: this.vHole, system: this.system, planet: this.planet, surface: this.vSurface }[id]; this.fadeT = 0; this.view = V;
    if (id === 'cosmos') { this.path = []; V.enter(); } if (id === 'galaxy') { V.enter(o); this.path = [{ id, o, n: V.G.name }]; this.sel = null; } if (id === 'hole') { this.path = [...this.path.filter((p) => p.id === 'galaxy'), { id, o, n: 'Black hole' }]; V.enter(o); }
    if (id === 'system') { V.enter(o); this.path = [...this.path.filter((p) => p.id === 'galaxy'), { id, o, n: o.name }]; this.sel = { kind: 'sun' }; } if (id === 'planet') { V.enter(o); this.path = [...this.path.filter((p) => p.id === 'galaxy' || p.id === 'system'), { id, o, n: o.p.name.replace(/^\S+ (?=\S$)/, '') }]; this.sel = { kind: o.parent ? 'moon' : 'planet', p: o.parent || o.p, m: o.parent ? o.p : undefined, w: o.p }; }
    if (id === 'surface') { V.enter(o); this.path = [...this.path.filter((p) => p.id !== 'surface'), { id, o, n: 'Surface' }]; if (this.lograte > Math.log10(3600)) { this.savedRate = this.lograte; this.lograte = Math.log10(60); } } else if (this.savedRate !== undefined) { this.lograte = this.savedRate; this.savedRate = undefined; } this.ui?.refresh(true);
  }
  up() { const v = this.view; if (this.vSurface.mind) { this.vSurface.leaveMind(); return; } if (v.id === 'surface') { const s = v; this.go('planet', { S: s.S, p: s.p, parent: s.parent }); } else if (v.id === 'planet') { v.p.library ? this.go('cosmos') : this.go('system', v.S); } else if (v.id === 'system') { const c = v.S; c.gal !== undefined ? this.go('galaxy', c.gal) : this.go('cosmos'); } else if (v.id === 'hole' && v.o.gal !== undefined) this.go('galaxy', v.o.gal); else if (v.id === 'galaxy') { const i = v.i; this.go('cosmos'); this.sel = { kind: 'galaxy', i }; this.vCosmos.focusGalaxy(i); } this.ui?.refresh(true); }
  select(s) { this.sel = s; if (s?.kind === 'galaxy' && this.view === this.vCosmos && this.U.D <= 3) this.vCosmos.focusGalaxy(s.i); if (s?.kind === 'star') { this.vGalaxy.follow = true; this.vGalaxy.rig.dist = Math.min(this.vGalaxy.rig.dist, 0.5); } if (s?.kind === 'planet' && this.view === this.system) this.system.focusP = this.system.S.planets.indexOf(s.p); if (s?.kind === 'sun') this.system.focusP = -1, this.system.rig.target = [0, 0, 0]; this.ui?.refresh(true); }
  selName() { const s = this.sel; if (s?.kind === 'star') { const S = this.starSystem(s); return S.name; } return ''; }
  starSystem(s) { return this.U.system(this.U.galaxy(s.gal), s.id, this.t); }
  open(s = this.sel) { if (!s) return; if (s.kind === 'galaxy') this.go('galaxy', s.i); else if (s.kind === 'star') this.go('system', this.starSystem(s)); else if (s.kind === 'hole') this.go('hole', { gal: s.gal }); else if (s.kind === 'planet') this.go('planet', { S: this.system.S, p: s.p }); else if (s.kind === 'moon') this.go('planet', { S: this.system.S, p: moonWorld(s.m, s.p, this.system.S), parent: s.p, k: s.m.k }); }
  land(lat, lon, species) { const P = this.planet; let la = lat, lo = lon; if (la === undefined) { const b = this.landingSpot(species); la = b[0]; lo = b[1]; } this.go('surface', { S: P.S, p: P.p, parent: P.parent, lat: la, lon: lo, species }); }
  /** A dry, mild place near a coast if there is one */
  landingSpot() { const P = this.planet, p = P.p, B = P.L?.v.B, sea = P.L?.v.rock?.uSea ?? 0, f = P.L?.f; if (!B || !f) return [0.3, Math.random() * 6 - 3]; let best = [0.2, 0], bv = -1e9; for (let i = 0; i < 1400; i++) { const x = Math.floor(Math.random() * 128), y = 4 + Math.floor(Math.random() * 56), h = B.grid[y * 128 + x] - sea, la = ((y + 0.5) / 64 - 0.5) * Math.PI, Tk = f.bands[clamp(Math.floor((Math.sin(la) + 1) / 2 * 24), 0, 23)], coast = Math.abs(B.grid[y * 128 + (x + 1) % 128] - sea) < 0.4 ? 0.6 : 0, dry = Math.exp(-(((Math.abs(Math.sin(la)) - 0.42) / 0.17) ** 2)); const v = (f.ocean > 0.01 ? (h > 0.02 ? 2 : -2) : 0) - Math.abs(Tk - 293) / 22 + coast - Math.max(0, h - 1.2) * 0.8 - dry + Math.random() * 0.5; if (v > bv) { bv = v; best = [la, ((x + 0.5) / 128 - 0.5) * 2 * Math.PI]; } } return best; }
  /** Jump straight to a species found by the survey */
  teleport(e) { const U = this.U, G = U.galaxy(e.w.gal), S = U.system(G, e.w.id, this.t, e.w.gen), base = S.planets[e.w.pi], p = e.w.mi >= 0 ? moonWorld(base.moons[e.w.mi], base, S) : base; this.vGalaxy.enter(e.w.gal); this.path = [{ id: 'galaxy', o: e.w.gal, n: G.name }, { id: 'system', o: S, n: S.name }]; this.go('planet', { S, p, parent: e.w.mi >= 0 ? base : null }); this.ui?.busy('Growing this world from its birth'); return this.needHistory(p, S).then((h) => { this.ui?.busy(null); const s = h.species.find((q) => q.id === e.sid); this.planet.update(0); const E = this.system.planetLook(p, this.planet.posAU(), false, null, null, this.q, 0); this.planet.L = E; this.land(undefined, undefined, s ? s.id : undefined); }); }
  // ---- planet histories -----------------------------------------------------------------------------------------
  keyOf(p, S) { return (p.key ||= `${S.key || S.name}:${p.isMoon ? `${p.i}m${p.id}` : p.i}`) + (p.ver ? `v${p.ver}` : ''); }
  hist(p) { return p.library ? null : p.key ? this.hists.get(p.key + (p.ver ? `v${p.ver}` : ''))?.h : null; }
  needSystem(S) { if (S.library) return; for (const p of S.planets) if (p.env < 0.6) this.needHistory(p, S, true); else p.key ||= this.keyOf(p, S); }
  needHistory(p, S, low = false) {
    if (p.library) { p.key ||= p.name; return Promise.resolve(null); } const k = this.keyOf(p, S), e = this.hists.get(k); if (e) { if (!low && !e.h) { const i = this.hq.indexOf(e); if (i > 0) { this.hq.splice(i, 1); this.hq.unshift(e); } } return e.p; } const o = {}; o.p = new Promise((r) => (o.res = r)); o.k = k; const clean = { ...p, L: undefined, gl: undefined, el: undefined, world: undefined, parent: undefined, relief2: undefined, moons: p.moons.map((m) => ({ m: m.m })) }; o.msg = { laws: this.U.laws, useed: this.U.seed, planet: clean, star: { M: S.M }, seed: p.dice || 0, tweak: p.tweak || {} }; this.hists.set(k, o); low ? this.hq.push(o) : this.hq.unshift(o); if (this.hists.size > 260) this.hists.delete(this.hists.keys().next().value); this.pump(); return o.p;
  }
  pump() { const max = this.mobile ? 1 : 2; while (this.hw.length < max) { const w = worker('./life/life.worker.js'); w.idle = true; w.onmessage = ({ data }) => { if (data.type === 'progress') { return; } const o = w.job; w.idle = true; w.job = null; if (data.type === 'done') { const h = data.h, age = this.t - 0; o.h = h; h.lively = h.species.length ? (h.species.some((s) => s.x[T.multi] > 0.5) ? 'life' : 'microbes') : ''; o.res(h); this.ui?.refresh(true); } else { console.error(data.message); this.hists.delete(o.k); } this.pump(); }; this.hw.push(w); } for (const w of this.hw) if (w.idle && this.hq.length) { const o = this.hq.shift(); w.idle = false; w.job = o; w.postMessage(o.msg); } }
  vegOf(p, h, age) { if (p.library) return p.library.frame.landBio > 0 ? [0.035, 0.075, 0.018] : null; if (!h) return null; const b = Math.floor(age / (30 * MYR)); if (p.vegK === b && p.vegH === h) return p.vegC; let best = null, bs = 0; for (const s of h.species) if (s.born <= age && s.died > age && s.x[T.photo] > 0.5 && (s.x[T.habitat] > 0.42 || !best)) { const w = s.share * (s.x[T.habitat] > 0.42 ? 1 : 0.1); if (w > bs) { bs = w; best = s; } } p.vegK = b; p.vegH = h; return (p.vegC = best ? pigmentRGB(best.x[T.pigment]) : [0.05, 0.08, 0.03]); }
  dysonOf(S) { let d = 0; for (const p of S.planets) { const h = this.hist(p); if (h?.civ) d = Math.max(d, civAt(h.civ, this.t - S.birth)?.dyson || 0); } return d; }
  skyOf(S) { if (!S.sky || S.sky.t !== Math.floor(this.t / (200 * MYR))) { const p = S.pos || [0.3, 0, 0.1], r = Math.hypot(p[0], p[2]) || 0.1, G = S.gal !== undefined ? this.U.galaxy(S.gal) : null, n = norm([u01(hash2(S.seed, 1)) - 0.5, 0.75, u01(hash2(S.seed, 2)) - 0.5]), c = norm([1, -n[0] / n[1], 0]), on = this.t < 3e14 * YR && this.t > 4e8 * YR ? 1 : 0.02; S.sky = { t: Math.floor(this.t / (200 * MYR)), uSkySeed: hash2(S.seed, 9), uGalN: n, uGalC: c, uGalB: (G?.ell ? 0.5 : 1.35) * on * Math.exp(-r * 0.6), uSkyStars: 0.85 * on }; } return S.sky; }
  // ---- editing: change anything ------------------------------------------------------------------------------------
  edit(p, S, fn) { this.planetGfx.bakes.delete(p.key || p.name); fn(p); p.ver = (p.ver || 0) + 1; p.L = null; p.gl = null; p.el = null; p.elAge = undefined; if (!p.library) this.needHistory(p, S); this.ui?.refresh(true); }
  // ---- the life survey -----------------------------------------------------------------------------------------------
  startSurvey() { if (this.survey.on || !this.U.cat) return; const U = this.U; if (!(U.d.life0 > 0) && U.d.stars < 0.1) return; this.survey.on = true; const n = this.mobile ? 1 : clamp((navigator.hardwareConcurrency || 4) - 3, 1, 5), cat = { n: U.cat.n, mass: U.cat.mass, type: U.cat.type, born: U.cat.born, dens: U.cat.dens }; this.surveyT = this.t; for (let i = 0; i < n; i++) { const w = worker('./life/survey.worker.js'); let c = [0, 0, 0]; w.onmessage = ({ data }) => { if (data.type === 'count') { const S = this.survey; S.stars += data.stars - c[0]; S.worlds += data.worlds - c[1]; S.alive += data.alive - c[2]; c = [data.stars, data.worlds, data.alive]; } else if (data.type === 'found') { for (const s of data.species) this.found.push({ ...s, w: data.world, at: this.found.length }); if (this.found.length > 1500) this.found.splice(0, 200); this.ui?.found(data.world); } }; w.postMessage({ seed: U.seed, laws: U.laws, cat, t: Math.max(this.t, U.cosmo.t0 * 0.02), salt: freshSeed(), gal: this.view === this.vGalaxy ? this.vGalaxy.i : -1 }); this.sworkers.push(w); } }
  stopSurvey() { this.sworkers.forEach((w) => w.terminate()); this.sworkers = []; this.survey.on = false; }
  restartSurvey() { this.stopSurvey(); this.found = []; Object.assign(this.survey, { stars: 0, worlds: 0, alive: 0 }); this.startSurvey(); }
  // ---- portraits ------------------------------------------------------------------------------------------------------
  /** Small studio picture of a body as a canvas. Uses the main GL context between frames. */
  portrait(key, body, origin, size = 160, angle = 0.9) {
    const k = `${key}:${size}`; if (this.shots.has(k)) return this.shots.get(k); const g = this.g, gl = g.gl, m = body.plant && body.multi && body.form === 'flesh' ? meshPlant(body, 0) : meshBody(body, origin, size > 200 ? 52 : 34), o = this.surface.mesh('port', m, 1); o.skin = { ...skinOf(body, origin), bark: [0.12, 0.08, 0.05] }; const [lo, hi] = m.box || [[-0.5, m.low, -0.5], [0.5, m.high, 0.5]], wide = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), fit = clamp(0.98 / Math.max(wide, 0.3), 0.3, 1.5), ca = Math.cos(angle), sa = Math.sin(angle), mx = (lo[0] + hi[0]) / 2, mz = (lo[2] + hi[2]) / 2; this.surface.instances('port', new Float32Array([-(ca * mx + sa * mz) * fit, -(lo[1] + hi[1]) / 2 * fit, -(ca * mz - sa * mx) * fit, fit, angle, 1, 0, 0.5]), 1);
    const P = (this.pp ||= new Post(g)); if (this.ppS !== size) { P.resize(size, size, 3); g.free(this.ppT); this.ppT = g.target(size, size, { f: 'rgba8' }); this.ppS = size; } P.begin(); const cam = camera([1.12, 0.42, 1.3], [-1.12, -0.42, -1.3], [size, size], 38); this.surface.portrait(o, cam, 1); P.end({ bloom: 0.1, vignette: 0, exposure: 1.15, out: this.ppT }); const px = new Uint8ClampedArray(size * size * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ppT.fb); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px); this.surface.drop('port'); const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size); for (let y = 0; y < size; y++) for (let i = 0; i < size; i++) { const a = ((size - 1 - y) * size + i) * 4, b = (y * size + i) * 4, l = Math.max(px[a], px[a + 1], px[a + 2]); im.data[b] = px[a]; im.data[b + 1] = px[a + 1]; im.data[b + 2] = px[a + 2]; im.data[b + 3] = l < 14 ? l * 18 : 255; } x.putImageData(im, 0, 0); if (this.shots.size > 400) this.shots.delete(this.shots.keys().next().value); this.shots.set(k, c); return c;
  }
  toast(m) { this.ui?.toast(m); }
  onMind(on) { this.ui?.mind(on); }
  loop(now) {
    requestAnimationFrame(this.loop); const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (!this.U || document.hidden) return; this.step(dt);
  }
  step(dt) {
    this.realDt = dt; this.time += dt; this.frame++; const k = this.keys, ax = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0); this.move = [clamp(ax('KeyD', 'KeyA') + ax('ArrowRight', 'ArrowLeft') + this.stick[0], -1, 1), clamp(ax('KeyW', 'KeyS') + ax('ArrowUp', 'ArrowDown') + this.stick[1], -1, 1), clamp(ax('KeyE', 'KeyQ') + this.stick[2], -1, 1)];
    this.tick(dt); this.watch(); const V = this.view; V.update(dt); this.fadeT = Math.min(1, this.fadeT + dt * 1.8); const M = this.vSurface.mind, brain = M?.showBrain && V === this.vSurface; this.cam = brain ? M.brainCam(this.res) : V.rigCam ? V.rigCam(this.res) : V.rig.cam(this.res); const bare = document.body.classList.contains('bare'), side = brain || V !== this.vSurface || this.vSurface.follow; this.nx = (this.nx || 0) + ((bare || !side || this.vSurface.mind && !brain ? 0 : this.mobile ? 0 : clamp(340 / innerWidth, 0, 0.3)) - (this.nx || 0)) * (1 - Math.exp(-dt * 4)); this.ny = (this.ny || 0) + ((bare || !side || !this.mobile || innerWidth > innerHeight ? 0 : this.ui?.ins?.classList.contains('low') ? -0.06 : -0.34) - (this.ny || 0)) * (1 - Math.exp(-dt * 4)); this.cam = nudge(this.cam, this.nx, this.ny);
    this.post_.begin(); if (brain) M.gfx.draw(this.cam, 1.1); else V.draw(this.cam, this.q, this.time); const p = brain ? { bloom: 0.4, exposure: 1.2, vignette: 0.4 } : V.post(); this.post_.end({ time: this.time, ...p, fade: smooth(0, 1, this.fadeT) }); this.ui?.frame(dt);
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05; if (this.autoRes !== false) { if (this.fps < 24 && this.time > 6) { this.slowT += dt; if (this.slowT > 2.5 && this.dyn > 0.5) { this.dyn = Math.max(0.5, this.dyn * 0.85); this.slowT = 0; this.resize(); } } else { this.slowT = 0; if (this.fps > 57 && this.dyn < 1) { this.fastT = (this.fastT || 0) + dt; if (this.fastT > 8) { this.dyn = Math.min(1, this.dyn * 1.12); this.fastT = 0; this.resize(); } } } }
  }
}
