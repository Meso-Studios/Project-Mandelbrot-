import { compile, grade, SHEETS } from './targets.js'; import * as Lib from './library.js'; import { scan, bruteForce } from './scan.js'; import { compileCreature, gradeCreature } from './speciesTargets.js'; import { readCreature } from './species.js';
let ref = null, rel = null, stop = 0;
const load = async (base) => { if (!ref) { const [a, b] = await Promise.all([fetch(new URL('data/reference.json', base)).then((r) => r.json()), fetch(new URL('data/earth-relief.bin', base)).then((r) => r.arrayBuffer())]); ref = a; rel = new Uint8Array(b); } };
onmessage = async ({ data }) => {
  if (data.type === 'stop') { stop++; return; }
  try {
    await load(data.base); const me = ++stop;
    if (data.type === 'creature') { const comp = compileCreature(data.target), N = BigInt('0x' + data.N), size = Lib.sizeOf(N), g = scan({ comp, N, salt: data.salt }); for (;;) { const r = g.next(); if (r.done) { const v = r.value; postMessage({ type: 'done', creature: true, digits: v.digits, tested: v.tested, nodes: v.nodes, proven: v.proven, elapsed: v.elapsed, misses: v.misses, grade: gradeCreature(readCreature(v.digits, data.salt), comp), steps: size.k }); return; } postMessage({ ...r.value, type: 'progress', steps: size.k, digits: r.value.digits.slice(-64) }); await new Promise((q) => setTimeout(q, 0)); if (me !== stop) return; } }
    if (data.type === 'scan') {
      const sheet = data.sheet || SHEETS[data.target], comp = compile(sheet, ref, rel), N = BigInt('0x' + data.N), g = scan({ comp, N, salt: data.salt, budget: data.budget }), size = Lib.sizeOf(N);
      for (;;) { const r = g.next(); if (r.done) { const v = r.value, p = Lib.readPlanet(v.digits, data.salt), gr = grade(p, sheet, ref, comp); postMessage({ type: 'done', digits: v.digits, tested: v.tested, nodes: v.nodes, proven: v.proven, elapsed: v.elapsed, misses: v.misses ?? 0, grade: gr, steps: size.k }); return; } postMessage({ ...r.value, type: 'progress', steps: size.k, digits: r.value.digits ? r.value.digits.slice(-64) : null }); await new Promise((q) => setTimeout(q, 0)); if (me !== stop) { postMessage({ type: 'stopped' }); return; } }
    }
    if (data.type === 'check') { const comp = compile(SHEETS[data.target || 'earth'], ref, rel), N = BigInt(data.n), run = (o) => { const g = scan(o); for (;;) { const r = g.next(); if (r.done) return r.value; } }, t0 = performance.now(), a = run({ comp, N, salt: data.salt }), t1 = performance.now(), b = bruteForce({ comp, N, salt: data.salt }), t2 = performance.now(); postMessage({ type: 'check', same: Lib.bigOf(a.digits) === Lib.bigOf(b.digits), addr: Lib.bigOf(a.digits).toString(), addr2: Lib.bigOf(b.digits).toString(), fast: t1 - t0, slow: t2 - t1, tested: a.tested, all: b.tested }); }
  } catch (e) { postMessage({ type: 'error', message: String(e && e.stack || e) }); }
};
