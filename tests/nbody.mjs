import { defaultLaws } from '../src/physics/laws.js'; import { Cosmology } from '../src/physics/cosmology.js';
import { simulate, matchGalaxies, fftn } from '../src/physics/nbody.js'; import { ok, near, done } from './h.mjs';
{ const n = 16, N = n ** 3, a = Float32Array.from({ length: N }, () => Math.random()), b = new Float32Array(N), c = a.slice();
  fftn(a, b, n, 3, -1); fftn(a, b, n, 3, 1); let e = 0; for (let i = 0; i < N; i++) e = Math.max(e, Math.abs(a[i] / N - c[i])); ok('FFT round trip', e < 1e-5, e); }
const run = (o, seed, quality = 0) => { const cosmo = new Cosmology({ ...defaultLaws(), ...o }), snaps = []; const t = Date.now();
  simulate({ cosmo, seed, D: cosmo.D, quality, snapshot: (i, s) => (snaps[i] = s) }); return { cosmo, snaps, ms: Date.now() - t }; };
const varOf = (s) => { let m = 0; for (const d of s.den) m += 10 ** ((d - 100) / 60); return m / s.den.length; };  // mass-weighted overdensity = 1+var
const A = run({}, 1234); console.log('3D 64^3 ms', A.ms, A.snaps.map((s) => varOf(s).toFixed(2)).join(' '));
ok('structure grows with time', varOf(A.snaps[11]) > varOf(A.snaps[6]) && varOf(A.snaps[6]) > varOf(A.snaps[2]));
const B = run({}, 1234), C = run({}, 999);
ok('same seed, same cosmos', B.snaps[11].pos.every((v, i) => v === A.snaps[11].pos[i]));
ok('other seed, other cosmos', !C.snaps[11].pos.every((v, i) => v === A.snaps[11].pos[i]));
// linear regime check: low-k growth from measured density vs theory
const E = run({ s8: 0.08 }, 5), rms = (s) => { let r = 0; for (let i = 0; i < s.n * 4; i++) { let d = (s.pos[i] - E.snaps[0].pos[i]) / 65535; d -= Math.round(d); r += d * d; } return Math.sqrt(r); };
near('linear growth ratio (N-body vs theory)', rms(E.snaps[10]) / rms(E.snaps[5]), E.snaps[10].D / E.snaps[5].D, 0.03);
const smoothU = run({ s8: 0.02 }, 1234); ok('smooth universe stays smooth', varOf(smoothU.snaps[11]) < 1.5, varOf(smoothU.snaps[11]));
const g = matchGalaxies({ snaps: A.snaps, seed: 1, count: 6000, cosmo: A.cosmo, D: 3 }); ok('galaxies made', g.n > 3000, g.n + ' logM ' + g.mass[0].toFixed(2) + '..' + g.mass[g.n - 1].toFixed(2));
for (const D of [2, 4, 5]) { const r = run({ D }, 7); ok(`${D}D gravity runs`, r.snaps.length === 12, `${r.ms} ms, clump ${varOf(r.snaps[1]).toFixed(2)} -> ${varOf(r.snaps[11]).toFixed(2)} n=${r.snaps[0].n}`); }
done();
