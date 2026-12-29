import { App } from './app.js';
import { UI } from './ui/ui.js';
import { h, btn } from './ui/dom.js';
import { Universe } from './world.js';
import { defaultLaws, LAW_DEFS } from './physics/laws.js';
import { freshSeed } from './core/rng.js';

const root = document.getElementById('ui'), canvas = document.getElementById('view'); Universe.base = defaultLaws();
const fail = (t) => root.replaceChildren(h('div.open', {}, h('h1', {}, 'Project Mandelbrot'), h('p', {}, t)));
function saved() { try { return JSON.parse(localStorage.getItem('mandelbrot')) || {}; } catch { return {}; } }
function fromLink() { const p = new URLSearchParams(location.hash.slice(1)); if (!p.has('u')) return null; const laws = defaultLaws(); for (const s of (p.get('l') || '').split(',')) { const [k, v] = s.split(':'); const d = LAW_DEFS[k]; if (d && Number.isFinite(+v)) laws[k] = Math.min(d.hi, Math.max(d.lo, +v)); } const t = Number(p.get('t')); return { seed: Number(p.get('u')) >>> 0, laws, t: t > 0 ? t : undefined }; }
try {
  const s = saved(), touch = matchMedia('(pointer: coarse)').matches, app = new App(canvas, { quality: s.q ?? (touch ? 0 : 1), mobile: touch }), ui = new UI(app, root); ui.layoutPref = s.layout; ui.layout(); window.PM = app;
  if (!app.g.floatRT) throw new Error('This device cannot draw to floating point textures.');
  document.body.classList.add('bare'); const link = fromLink(), sd = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'Seed number', 'aria-label': 'Seed number', style: { width: '150px' } }), scr = h('div.open.keep');
  const begin = (seed, laws, t) => { scr.classList.add('gone'); setTimeout(() => scr.remove(), 1300); document.body.classList.remove('bare'); if (s.sound) ui.setSound(true); app.bigBang(seed, laws, t ? { at: t, intro: false } : {}); if (!t) { ui.skipB = h('button.btn.skip.keep', { type: 'button', onclick: () => { app.intro = null; app.jump(Math.min(app.U.cosmo.t0, app.U.cosmo.tEnd * 0.45)); app.lograte = Math.log10(3e6 * 3.156e7); ui.introDone(); } }, 'Skip to today'); root.append(ui.skipB); } app.last = performance.now(); requestAnimationFrame(app.loop); };
  scr.append(h('h1', {}, 'Project Mandelbrot'), h('p', {}, link ? `Someone sent you universe ${link.seed}.` : 'One big bang. Gravity, stars, chemistry and genes do the rest. No two come out the same, and nobody has seen yours.'), btn(link ? 'Go there' : 'Start a big bang', () => (link ? begin(link.seed, link.laws, link.t) : begin(freshSeed(), defaultLaws())), true), h('div.alt', {}, link ? h('button', { type: 'button', onclick: () => begin(freshSeed(), defaultLaws()) }, 'Start my own instead') : [sd, h('button', { type: 'button', onclick: () => begin(Number(sd.value.replace(/\D/g, '')) >>> 0, defaultLaws()) }, 'Start from this seed')]));
  root.append(scr); window.PMbegin = begin;
} catch (e) { console.error(e); fail(/WebGL2|floating/.test(e.message) ? 'This needs WebGL 2 with float textures. Try a recent Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on.' : `Something broke while starting: ${e.message}`); document.body.classList.remove('bare'); }
