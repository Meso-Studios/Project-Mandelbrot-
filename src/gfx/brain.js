// A live piece of a mind on the graphics chip. Up to 262,144 spiking units, each listening to up to 128 others.
// Which others is never stored: the wiring rule from life/connectome.js is re-run for every link, every step.
import { FSV, HASH, COLOR } from './glsl.js';
import { clamp } from '../core/units.js';

const WIRE = `uniform float uCum[17];uniform float uP[256];uniform float uInh[16];uniform int uNA;uniform uint uSeed;uniform int uN;
int areaOf(float f){for(int a=0;a<uNA;a++)if(f<uCum[a+1])return a;return uNA-1;}`;
const STEP = `in vec2 vUv;out vec4 o;uniform sampler2D uS;uniform vec4 uUnit;uniform float uDrive[16];uniform float uGain,uNoise;uniform uint uTick;uniform int uK;${HASH}${WIRE}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);int id=c.y*uN+c.x;float tot=float(uN*uN);vec4 s=texelFetch(uS,c,0);int a=areaOf(float(id)/tot);float I=0.;
 for(int k=0;k<uK;k++){uint h=h3(uSeed,uint(id),uint(k)),h2_=pcg(h),h3_=pcg(h2_);float u=u01(h);int b=0;for(;b<uNA-1;b++){float p=uP[a*16+b];if(u<p)break;u-=p;}float f=uCum[b]+u01(h2_)*(uCum[b+1]-uCum[b]);int j=int(f*tot);vec4 q=texelFetch(uS,ivec2(j%uN,j/uN),0);float inh=step(u01(h2(uSeed,uint(j))),uInh[b]);I+=q.w*(inh>.5?-2.1:.62)*exp(1.2*(u01(h3_)-.5));}
 float n=u01(h3(uint(id),uTick,uSeed))-.5;float in_=I*uGain/sqrt(float(uK))*9.+uDrive[a]*(.4+1.2*u01(h2(uint(id),99u)))+n*uNoise;
 float v=s.x,w=s.y,sp=0.;for(int i=0;i<2;i++){v+=.5*(.04*v*v+5.*v+140.-w+in_);w+=.5*uUnit.x*(uUnit.y*v-w);if(v>30.){v=uUnit.z;w+=uUnit.w;sp=1.;}v=clamp(v,-95.,31.);}
 o=vec4(v,w,s.z*.93+sp*.5,sp);}`;                                                    // Izhikevich (2003) unit
const VIEW_V = `uniform sampler2D uS;uniform vec3 uPos[16];uniform vec3 uCam,uR,uU,uF;uniform vec2 uProj;uniform float uPx,uGl;out vec3 vC;${HASH}${COLOR}${WIRE}
void main(){int id=gl_VertexID;float tot=float(uN*uN);int a=areaOf(float(id)/tot);vec4 s=texelFetch(uS,ivec2(id%uN,id/uN),0);uint h=h2(uSeed^5u,uint(id));vec3 g=vec3(u01(h),u01(pcg(h)),u01(pcg(h^9u)));vec3 q=vec3(sqrt(-2.*log(g.x+1e-6))*cos(6.283*g.y),sqrt(-2.*log(g.x+1e-6))*sin(6.283*g.y),(g.z-.5)*2.6);vec3 p=uPos[a]*.62+q*.13;float r=length(p*vec3(1.,1.15,.9));p*=min(1.,.86/max(r,.001)+.02*g.z);
 vec3 v=p-uCam;float z=dot(v,uF);gl_Position=vec4(vec2(dot(v,uR),dot(v,uU))*uProj,0.,z);gl_PointSize=clamp(uPx/max(z,.1)*(1.+s.z*2.2),1.,14.);vec3 c=hsl(fract(float(a)*.618+.55),.7,.6);vC=(c*(.012+.55*s.z*s.z)+vec3(1.)*s.w*.35)*uGl;}`;
const VIEW_F = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;o=vec4(vC*(1.-r),0.);}`;
export class BrainGfx {
  constructor(g) { this.g = g; }
  load(C, q) {
    const { g } = this, gl = g.gl, n = q.brain; this.free(); this.C = C; this.n = n; this.K = q.brain >= 512 ? 128 : q.brain >= 256 ? 64 : 32; this.tick = 1;
    const d = new Float32Array(n * n * 4); for (let i = 0; i < n * n; i++) { d[i * 4] = -65 + Math.random() * 20; d[i * 4 + 1] = -13; } this.a = g.target(n, n, { f: 'rgba32f', linear: false, data: d }); this.b = g.target(n, n, { f: 'rgba32f', linear: false });
    const cum = new Float32Array(17).fill(1), P = new Float32Array(256), inh = new Float32Array(16), pos = new Float32Array(48); let s = 0; C.areas.forEach((A, i) => { cum[i] = s; s += A.share; inh[i] = A.inh; pos.set(A.pos, i * 3); C.P[i].forEach((v, j) => (P[i * 16 + j] = v)); }); cum[C.areas.length] = 1.0001;
    this.w = { uCum: cum, uP: P, uInh: inh, uNA: C.areas.length, uSeed: C.hash, uN: n }; this.pos = pos; this.stat = g.target(1, 1, { f: 'rgba32f', linear: false }); this.rate = 0;
  }
  free() { ['a', 'b', 'stat'].forEach((k) => { this.g.free(this[k]); this[k] = null; }); }
  get perStep() { return this.n * this.n * this.K; }
  step(drive, times = 1) {
    if (!this.a) return; const { g, C } = this, gl = g.gl, D = new Float32Array(16).fill(0); drive.forEach((v, i) => (D[i % 16] = clamp(v, 0, 1) * 9)); g.opaque(); gl.disable(gl.DEPTH_TEST);
    for (let t = 0; t < times; t++) { g.bind(this.b); g.use(g.program('bstep', FSV, STEP), { ...this.w, uS: this.a, uUnit: C.K.unit, uDrive: D, uGain: 1.5 * (0.6 + 0.6 * C.K.edge), uNoise: 9 + 5 * C.K.lively, uTick: this.tick++, uK: this.K }); g.tri(); [this.a, this.b] = [this.b, this.a]; }
  }
  spikes() { const { g, n } = this, gl = g.gl, w = Math.min(64, n), px = new Float32Array(w * w * 4); if (!this.a) return 0; gl.bindFramebuffer(gl.FRAMEBUFFER, this.a.fb); gl.readPixels(0, Math.floor(Math.random() * (n - w)), w, w, gl.RGBA, gl.FLOAT, px); let s = 0; for (let i = 3; i < px.length; i += 4) s += px[i]; return (this.rate = s / (w * w)); }
  draw(cam, glow = 1) { const { g } = this, gl = g.gl; if (!this.a) return; g.add(); gl.disable(gl.DEPTH_TEST); g.use(g.program('bview', VIEW_V, VIEW_F), { ...this.w, uS: this.a, uPos: this.pos, uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uPx: 0.0055 * cam.res[1] / cam.tan, uGl: glow * Math.min(4, 65536 / (this.n * this.n)) ** 0.6 }); gl.bindVertexArray(g.vao0); gl.drawArrays(gl.POINTS, 0, this.n * this.n); g.opaque(); }
}
