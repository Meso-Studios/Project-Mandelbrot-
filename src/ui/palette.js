// The interface wears the temperature of the universe: white-hot at the bang, ember at first light, cold blue now.
import { clamp } from '../core/units.js';
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join()})`;
const STOPS = [[0, [143, 184, 221]], [2.4, [143, 184, 221]], [3.0, [255, 150, 92]], [3.5, [255, 176, 103]], [4.0, [255, 226, 190]], [5, [214, 228, 255]], [32, [236, 240, 255]]];
export function heatColor(T) { const l = clamp(Math.log10(Math.max(T, 1)), 0, 32); for (let i = 1; i < STOPS.length; i++) if (l <= STOPS[i][0]) return mix(STOPS[i - 1][1], STOPS[i][1], (l - STOPS[i - 1][0]) / (STOPS[i][0] - STOPS[i - 1][0])); return STOPS.at(-1)[1]; }
