// Library creatures come with a neuron count but no wiring. This gives them the ordinary kind: carbon, a tape, ions.
import { Rng } from '../core/rng.js';
import { rollOrigin, makeHeredity } from '../life/genesis.js';
let O = null, H = null;
export function carbon(matter) { for (let i = 1; !O && i < 400; i++) { const q = rollOrigin(new Rng(i * 7919), 'water', { T: 288, heat: 1, tide: 0.7, matter }, 4, i); if (q.normal && q.form === 'flesh' && q.mindF > 0.8) O = q; } H ||= makeHeredity(O); return O; }
export function giveMind(b, matter, units) { const o = carbon(matter); if (!b.net) { b.net = H.full(H.random(new Rng(b.hash))).net; if (units > 1) b.units = units; } return o; }
