import { Cosmology } from './cosmology.js';
import { simulate, matchGalaxies } from './nbody.js';

onmessage = ({ data }) => {
  const { laws, seed, quality, tracers, galaxies, job } = data;
  try {
    const cosmo = new Cosmology(laws), snaps = [], light = [];
    simulate({
      cosmo, seed, D: laws.D, quality, tracers, nsnap: 12,
      progress: (f) => postMessage({ job, type: 'progress', f }),
      snapshot: (i, s) => {
        light.push({ D: s.D, a: s.a, pos: s.pos.slice(), den: s.den });
        postMessage({ job, type: 'snap', i, s }, [s.pos.buffer, ...(s.ext ? [s.ext.buffer] : [])]);
      },
    });
    const g = matchGalaxies({ snaps: light, seed, count: galaxies, cosmo, D: laws.D });
    postMessage({ job, type: 'galaxies', g });
  } catch (e) { postMessage({ job, type: 'error', message: String(e && e.stack || e) }); }
};
