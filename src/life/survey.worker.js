// The life survey. Walks the universe star by star, simulates promising worlds from birth, and reports what lives there now.
import { Universe, moonWorld, frameAt } from '../world.js';
import { history } from './evolution.js';
import { T } from './dna.js';
import { makeHeredity } from './genesis.js';
import { develop } from './development.js';
import { connectome } from './connectome.js';
import { kindOf } from './describe.js';
import { Rng, hash2 } from '../core/rng.js';
import { insolation } from '../physics/planet.js';
let run = 0;
// The first number a world's history draws is how lucky its chemistry is. Worlds that drew badly almost never spark, so the
// survey reads that number first and spends its time on the others. Living worlds it skips this way are a small undercount.
const lucky = (p) => new Rng(hash2(p.seed, 0)).normal(0, 0.8) > 0.33;
onmessage = async ({ data }) => {
  if (data.type === 'stop') { run++; return; }
  const me = ++run, U = new Universe(data.seed, data.laws), r = new Rng(data.salt), t = data.t; if (data.cat) U.cat = data.cat; let stars = 0, worlds = 0, alive = 0, last = performance.now();
  if (!(U.cosmo.aFirst > 0)) { postMessage({ type: 'none' }); return; }
  while (me === run) {
    const gi = data.gal >= 0 && r.chance(0.35) ? data.gal : r.int(U.cat ? U.cat.n : 100), G = U.galaxy(gi); if (G.formMyr * 3.15576e13 > t) { await 0; if (performance.now() - last > 200) { last = performance.now(); postMessage({ type: 'count', stars, worlds, alive }); await new Promise((q) => setTimeout(q, 120)); } continue; }
    const id = 1048576 + Math.floor(r.next() * Math.min(G.nStars, 9e15)), s = U.star(G, id, t); stars++;
    if (s.alive && s.M > 0.25 * U.d.M0) {
      const S = U.system(G, id, t), st = U.starAt(S, t); if (st.phase <= 6) {
        const list = []; for (const p of S.planets) { list.push([p, -1]); p.moons.forEach((m, k) => { if (m.m > 0.004) list.push([moonWorld(m, p, S), k]); }); }
        for (const [p, k] of list) {
          const F = insolation(st.L, p.a) / 1361; const good = p.env < 0.003 && p.m > 0.02 && p.m < 9 && F > 0.3 && F < 1.2 && p.water > 1e-5; if (!good && !r.chance(p.env > 0.05 ? 0.05 : 0.10)) continue; worlds++; if (!lucky(p)) continue;
          const h = history({ planet: p, star: { M: S.M }, laws: U.laws, d: U.d, matter: U.matter, seed: 0, maxT: t - S.birth + 1e14, probe: true }), age = t - S.birth, live = h.species.filter((q) => q.born <= age && q.died > age);
          if (live.length) { alive++; live.sort((a, b) => b.share - a.share); const pick = [...new Set([...live.slice(0, 4), ...[...live].sort((a, b) => b.x[T.brain] * b.x[T.multi] - a.x[T.brain] * a.x[T.multi]).slice(0, 3), ...[...live].sort((a, b) => b.x[T.size] * b.x[T.multi] - a.x[T.size] * a.x[T.multi]).slice(0, 2)])], fr = frameAt(h, age);
            postMessage({ type: 'found', world: { gal: gi, galName: G.name, id, gen: S.gen, pi: S.planets.indexOf(k < 0 ? p : p.parent), mi: k, name: p.name, T: fr.T, n: live.length, civ: !!(h.civ && age > h.civ.start && age < h.civ.end), O2: fr.O2 }, species: pick.map((q) => { const O = h.origins[q.o], b = develop(makeHeredity(O), q.genome, O, { sig: q.sig, env: h.env }), C = connectome(b, O); return { sid: q.id, name: q.name, kind: kindOf(q.x, O), mass: b.mass, len: b.len, units: C.units, links: C.links, normal: O.normal, body: O.names.body, solvent: O.names.solvent, hue: b.hue, genome: q.genome, sig: q.sig, env: h.env, origin: O, share: q.share }; }) }); }
          if (performance.now() - last > 150) { last = performance.now(); postMessage({ type: 'count', stars, worlds, alive }); await new Promise((q) => setTimeout(q, 0)); if (me !== run) return; }
        }
      }
    }
    if (performance.now() - last > 150) { last = performance.now(); postMessage({ type: 'count', stars, worlds, alive }); await new Promise((q) => setTimeout(q, 0)); }
  }
};
