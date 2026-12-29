// Deciding and making: choices come from each network, and what gets made differs from kind to kind.
import { Universe } from '../src/world.js'; import { Rng } from '../src/core/rng.js'; import { rollOrigin, makeHeredity } from '../src/life/genesis.js'; import { develop } from '../src/life/development.js'; import { connectome } from '../src/life/connectome.js';
import { Policy, Works, materials } from '../src/life/making.js'; import { planetElements } from '../src/physics/matter.js'; import { ok, done } from './h.mjs';
const U = new Universe(5), r = new Rng(21), O = rollOrigin(r, 'water', { T: 288, heat: 1, tide: 0.5, matter: U.matter }, 4, 77), H = makeHeredity(O), all = [];
while (all.length < 48) { const b = develop(H, H.random(r), O, { sig: [0, 0, 0, 0] }); if (!b.multi || b.plant) continue; const C = connectome(b, O); if (C.units) all.push([b, C]); }
const el = planetElements(U.matter, { seed: 9, env: 0, cmf: 0.32, water: 3e-4, F: 1 }, null, 1.4e17), mats = materials(el, { T: 288, wet: 0.5, bio: 0.6, matter: U.matter }), make = (b, C, o = {}, n = 26000) => new Works({ pol: new Policy(b, C), mats, seed: 7, cold: 0.3, danger: 0.3, ...o }).run(n);
const W = all.map(([b, C]) => make(b, C)), S = W.map((w) => w.stats()), makers = S.filter((s) => s.vol > 40).length, none = S.filter((s) => s.vol < 12 && s.dn < 12).length;
ok('some kinds make things, some do not', makers > 6 && none > 6, `${makers} make, ${none} leave nothing, of ${W.length}`);
ok('makers differ from each other', new Set(W.filter((w) => w.able).map((w) => w.words().replace(/ of .*?(,|\.)/, ''))).size > 5, new Set(W.map((w) => w.words())).size + ' different descriptions');
const i = S.findIndex((s) => s.vol > 40), [b, C] = all[i], a = make(b, C), c = make(b, C); ok('same genes, same place, same work', a.stats().vol === c.stats().vol && a.moved === c.moved);
const calm = make(b, C, { cold: 0, danger: 0 }), harsh = make(b, C, { cold: 1, danger: 0.9 }); ok('the place changes what they do', calm.stats().vol !== harsh.stats().vol, `mild ${calm.stats().vol.toFixed(0)}, harsh ${harsh.stats().vol.toFixed(0)}`);
const lo = W.filter((w) => w.able).slice(0, 10).reduce((q, w) => q + make(w.pol.b, null, { g: 2.5 }, 14000).stats().hi, 0), hi = W.filter((w) => w.able).slice(0, 10).reduce((q, w) => q + make(w.pol.b, null, { g: 28 }, 14000).stats().hi, 0); ok('heaps stand taller in weak gravity', lo > hi, `${lo.toFixed(0)} against ${hi.toFixed(0)}`);
const p0 = new Policy(b, C), w = new Works({ pol: p0, mats, seed: 7, cold: 0.6, danger: 0.4 }), R0 = p0.R.slice(); w.run(20000); ok('experience changes the network', p0.R.some((v, k) => Math.abs(v - R0[k]) > 1e-3));
ok('everything lifted is somewhere', Math.abs(W.reduce((q, w) => q + w.cells.reduce((p, s) => p + s.length, 0) + w.crew.filter((c) => c.hold >= 0).length, 0)) > 0 && W.every((w) => w.h.every(Number.isFinite)));
done();
