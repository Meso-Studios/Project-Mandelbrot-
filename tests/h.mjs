let f = 0, n = 0;
export const ok = (m, c, v = '') => { n++; if (!c) f++; console.log(c ? 'ok  ' : 'FAIL', m, v); };
export const near = (m, v, t, tol) => ok(`${m}: ${typeof v === 'number' ? v.toPrecision(5) : v} (want ${typeof t === 'number' ? +t.toPrecision(5) : t} ±${tol * 100}%)`, Math.abs(v - t) <= Math.abs(t) * tol);
export const done = () => { console.log(`\n${n - f}/${n} passed`); process.exit(f ? 1 : 0); };
