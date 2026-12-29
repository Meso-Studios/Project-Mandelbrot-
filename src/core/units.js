// SI constants and the astronomer's units used everywhere else.
export const G = 6.67430e-11, C = 2.99792458e8, HBAR = 1.054571817e-34, KB = 1.380649e-23;
export const SIGMA_SB = 5.670374419e-8, MP = 1.67262192e-27, ME = 9.1093837e-31, EV = 1.602176634e-19;
export const YR = 3.15576e7, MYR = YR * 1e6, GYR = YR * 1e9, DAY = 86400;
export const AU = 1.495978707e11, PC = 3.0856775814913673e16, LY = 9.4607304725808e15, MPC = PC * 1e6;
export const MSUN = 1.98892e30, RSUN = 6.957e8, LSUN = 3.828e26, TSUN = 5772;
export const MEARTH = 5.9722e24, REARTH = 6.371e6, MJUP = 317.83, RJUP = 11.209;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const log10 = Math.log10;

/** Black-body colour (linear sRGB, unit max) from a Planck fit in the CIE 1931 locus. */
export function blackbodyRGB(T) {
  T = clamp(T, 500, 60000);
  // Krystek (1985) rational fit to the Planckian locus in CIE 1960 (u, v)
  const u = (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T);
  const v = (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T);
  const d = 2 * u - 8 * v + 4, x = 3 * u / d, y = 2 * v / d;
  const X = x / y, Y = 1, Z = (1 - x - y) / y;
  let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  let g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  let b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
  if (T < 1900) b *= smooth(500, 1900, T);
  r = Math.max(r, 0); g = Math.max(g, 0); b = Math.max(b, 0);
  const m = Math.max(r, g, b) || 1;
  return [r / m, g / m, b / m];
}

export function fmt(x, digits = 3) {
  if (x === null || x === undefined || Number.isNaN(x)) return '–';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) {
    let e = Math.floor(Math.log10(a)); let m = x / Math.pow(10, e);
    if (Math.abs(m) >= 9.9995) { m /= 10; e++; }
    return `${m.toFixed(Math.max(0, digits - 1))}×10${sup(e)}`;
  }
  if (a >= 1000) return Math.round(x).toLocaleString('en-US');
  return String(+x.toPrecision(digits));
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const sup = (n) => String(n).replace('-', '⁻').replace(/\d/g, (d) => SUP[+d]);

/** Human duration from seconds, from Planck time to 10^100 years. */
export function fmtTime(s) {
  const a = Math.abs(s);
  if (a === 0) return '0 s';
  if (a < 1e-3) return `${fmt(s)} s`;
  if (a < 120) return `${fmt(s)} s`;
  if (a < 7200) return `${fmt(s / 60)} min`;
  if (a < 2 * DAY) return `${fmt(s / 3600)} h`;
  if (a < 2 * YR) return `${fmt(s / DAY)} days`;
  if (a < 1e6 * YR) return `${fmt(s / YR)} yr`;
  if (a < 1e9 * YR) return `${fmt(s / MYR, 4)} million yr`;
  if (a < 1e12 * YR) return `${fmt(s / GYR, 4)} billion yr`;
  return `${fmt(s / YR)} yr`;
}
