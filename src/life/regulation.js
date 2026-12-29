// SYSTEM 30 - Gene regulation. Ten switch genes make proteins that recognise short words in other genes' promoters.
// Which switch touches which gene is read from the sequences themselves; the network then settles to a steady state.
export const NREG = 10;

export function network(H, g) {
  const n = H.size / H.gene, W = new Float32Array(n * NREG), bias = new Float32Array(n), motif = [], sign = new Float32Array(NREG), R = n - NREG;
  for (let j = 0; j < NREG; j++) { const m = H.motif(g, j); motif.push(m); sign[j] = m.q > 0.15 ? 1 : m.q < -0.15 ? -1 : 0.4; }
  for (let t = 0; t < n; t++) { bias[t] = H.basal(g, t); for (let j = 0; j < NREG; j++) W[t * NREG + j] = H.bind(motif, j, g, t) * sign[j]; }
  const net = { W, bias, motif, sign, n, R, reg: new Float32Array(NREG).fill(0.5) };
  // Fixed point of dx/dt = sigmoid(Wx + b) - x among the switches themselves; oscillators are averaged
  const avg = new Float32Array(NREG); let x = net.reg;
  for (let k = 0; k < 22; k++) { const y = new Float32Array(NREG); for (let i = 0; i < NREG; i++) { let s = bias[R + i]; for (let j = 0; j < NREG; j++) s += W[(R + i) * NREG + j] * x[j]; y[i] = 0.45 * x[i] + 0.55 / (1 + Math.exp(-2 * s)); } x = y; if (k > 13) for (let i = 0; i < NREG; i++) avg[i] += x[i] / 8; }
  net.reg = avg; return net;
}
export function settle(net, field = net.reg) { const e = new Float32Array(net.n); for (let t = 0; t < net.n; t++) { let s = net.bias[t]; for (let j = 0; j < NREG; j++) s += net.W[t * NREG + j] * field[j]; e[t] = 1 / (1 + Math.exp(-s)); } return e; }
