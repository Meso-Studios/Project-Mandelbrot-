// Rebuilds a planet from nothing but its address. This file and everything it imports have never heard of Earth, or of you.
import { readPlanet } from './library.js';
import { readCreature } from './species.js';
onmessage = ({ data }) => { const t = performance.now(), p = (data.creature ? readCreature : readPlanet)(data.digits, data.salt); let h = 2166136261; for (const w of p.words) h = Math.imul(h ^ w, 16777619); postMessage({ words: p.words, hash: (h >>> 0).toString(16).padStart(8, '0'), ms: performance.now() - t, names: data.creature ? [p.name] : p.life.species.slice(0, 64).map((s) => s.name) }); };
