import { history } from './evolution.js';
import { deriveLaws, nucleosynthesis } from '../physics/laws.js';
import { Matter } from '../physics/matter.js';
onmessage = ({ data }) => {
  const { job, laws, useed, planet, star, seed, tweak, maxT, snRate } = data;
  try {
    const d = deriveLaws(laws), matter = new Matter(laws, d, nucleosynthesis(laws, d), useed);
    const h = history({ planet, star, laws, d, matter, seed, tweak, maxT, snRate, progress: (f) => postMessage({ job, type: 'progress', f }) });
    postMessage({ job, type: 'done', h });
  } catch (e) { postMessage({ job, type: 'error', message: String(e && e.stack || e) }); }
};
