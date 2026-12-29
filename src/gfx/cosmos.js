// The universe at large: dark-matter tracers interpolated between N-body snapshots, galaxies riding on them,
// and before the first light, glowing plasma ringing with sound.
import { FSV, HASH, NOISE, COLOR, CAM } from './glsl.js';

const WEB_VS = `layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;layout(location=2) in float dA;layout(location=3) in float dB;layout(location=4) in vec2 eA;layout(location=5) in vec2 eB;
uniform float uMix,uSize,uScale,uGlow,uHeat,uW,uSlice,uEarly;uniform vec3 uFocus,uRel,uR,uU,uF;uniform vec2 uProj;uniform float uPy;uniform int uDim;uniform mat4 uRot;uniform vec2 uE5;out vec3 vC;out float vS;${HASH}${COLOR}
void main(){vec4 d=aB-aA;d-=floor(d+.5);vec4 p=aA+d*uMix;float den=(mix(dA,dB,uMix)*255.-100.)/60.;
 vec4 q=p-vec4(uFocus,.5);q-=floor(q+.5);float w=0.,fw=1.;
 if(uDim>=4){vec4 z=uRot*q;q=z;w=z.w;if(uDim>=5){vec2 e=mix(eA,eB,uMix)-.5;w+=e.x*uE5.x;}fw=uSlice>.5?exp(-pow((w-uW)/.055,2.)):1.;float pk=1./(1.25-w);q.xyz*=pk;}
 if(uDim==2)q.y=0.;
 vec3 c=q.xyz;if(uDim==2)c=vec3(q.x,0.,q.y),c=vec3((p-vec4(uFocus,.5)).x,0.,0.),c.x-=floor(c.x+.5),c.z=(p.y-uFocus.y)-floor(p.y-uFocus.y+.5);
 float R=length(c);vec3 v=(c*uScale)-uRel;float zc=dot(v,uF);vec2 xy=vec2(dot(v,uR),dot(v,uU));
 gl_Position=vec4(xy*uProj,0.,zc);float fade=smoothstep(.5,.36,R)*fw;
 float px=uSize*uPy/max(zc,.02);float over=max(1.,px);gl_PointSize=clamp(px*(1.+.5*smoothstep(1.,2.4,den)),1.,42.);float dim=px<1.?px*px:1.;
 vec3 cold=vec3(.10,.16,.42),mid=vec3(.42,.28,.78),hot=vec3(1.,.62,.32),core=vec3(1.,.93,.82);
 vec3 k=mix(cold,mid,smoothstep(-.4,.75,den));k=mix(k,hot,smoothstep(.7,1.6,den)*uHeat);k=mix(k,core,smoothstep(1.6,2.5,den)*uHeat);if(uDim>=4)k=mix(k,hsl(fract(.62+w*.9),.75,.6),.55);
 float l=.05+.9*pow(10.,clamp(den,-1.2,2.4)*.42)*.16;k=mix(k*l,blackbody(uEarly)*.12,step(1.,uEarly));vC=k*uGlow*fade*dim;vS=over;if(fade<.003)gl_Position=vec4(2.,2.,2.,1.);}`;
const WEB_FS = `in vec3 vC;in float vS;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;o=vec4(vC*(1.-r)*(vS>2.?exp(-r*2.5)*1.4:1.),0.);}`;
const GAL_VS = `layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;layout(location=2) in vec4 aI;
uniform float uMix,uScale,uNow,uLum,uDead,uSlice,uW;uniform vec3 uFocus,uRel,uR,uU,uF;uniform vec2 uProj;uniform float uPy;uniform int uDim,uSel;uniform mat4 uRot;out vec4 vC;out vec4 vT;flat out uint vId;${HASH}${COLOR}
void main(){vec4 d=aB-aA;d-=floor(d+.5);vec4 q=aA+d*uMix-vec4(uFocus,.5);q-=floor(q+.5);float fw=1.;if(uDim>=4){q=uRot*q;fw=uSlice>.5?exp(-pow((q.w-uW)/.055,2.)):1.;q.xyz/=(1.25-q.w);}vec3 c=q.xyz;if(uDim==2)c=vec3(q.x,0.,q.y);
 float R=length(c);vec3 v=c*uScale-uRel;float zc=dot(v,uF);gl_Position=vec4(vec2(dot(v,uR),dot(v,uU))*uProj,0.,zc);
 uint h=pcg(uint(gl_VertexID)+917u);float lm=aI.x,ty=aI.y,born=aI.z;float on=smoothstep(born,born*1.25+1e-6,uNow)*fw*smoothstep(.5,.38,R);
 float rad=.0011*pow(10.,(lm-10.5)*.3)*uScale;float px=rad*uPy/max(zc,.001)*2.;float dim=px<2.5?px*px/6.25:1.;gl_PointSize=clamp(px,2.5,90.);
 vec3 old=vec3(1.,.72,.46),yng=vec3(.62,.78,1.);vec3 k=mix(old,yng,aI.w);vC=vec4(k*on*uLum*(.5+.5*pow(10.,(lm-10.)*.35))*dim*(uSel==gl_VertexID?3.:1.),on);vT=vec4(ty,u01(h)*6.283,.15+.85*u01(pcg(h)),px);vId=uint(gl_VertexID);if(on<.004)gl_Position=vec4(2.,2.,2.,1.);}`;
const GAL_FS = `in vec4 vC;in vec4 vT;flat in uint vId;out vec4 o;${HASH}
void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float l;vec3 tint=vec3(1.);
 if(vT.w<5.){l=exp(-r*r*3.);}else{float c=cos(vT.y),s=sin(vT.y);p=mat2(c,-s,s,c)*p;
 if(vT.x<.5){p.y/=.55+.45*vT.z;r=length(p);l=exp(-r*5.)*1.7;}else{p.y/=max(.14,vT.z);r=length(p);float a=atan(p.y,p.x);float arm=.5+.5*cos(2.*(a-log(r+.03)*2.6));l=(exp(-r*9.)*2.2+exp(-r*3.2)*(.25+1.1*arm*smoothstep(.08,.3,r)))*step(r,1.4);tint=mix(vec3(1.05,.9,.75),vec3(.85,.95,1.15),smoothstep(.1,.5,r));}}
 o=vec4(vC.rgb*tint*l*smoothstep(1.,.75,length(gl_PointCoord*2.-1.)),0.);}`;
const FOG = `in vec2 vUv;out vec4 o;${CAM}${HASH}${NOISE}${COLOR}
uniform float uT,uOp,uTime,uBright,uRip;uniform vec3 uTintc;
void main(){vec3 d=rayDir(vUv);float t=uTime;vec3 acc=vec3(0.);float W=0.;
 // shells of plasma streaming outward past the eye, each seen a little later and larger
 for(int k=0;k<3;k++){float ph=fract(t*.05+float(k)/3.),z=exp(-ph*2.3),w=sin(ph*3.14159);vec3 q=d*(3.6*z)+float(k)*17.+uCam;q+=.55*(vec3(fbm(q*1.3+t*.03,3),fbm(q*1.3+7.,3),fbm(q*1.3+13.-t*.02,3))-.5)*2.;float n=fbm(q*1.9,5),r=ridge(q*2.6+n*1.4,4);float v=.30+1.25*n*n*1.6+.9*r*r*uRip;float T=uT*(.72+.62*n+.22*r);vec3 c=blackbody(T)*pow(v,1.35);acc+=c*w;W+=w;}
 vec3 c=acc/W*uBright;float ring=.5+.5*sin(26.*fbm(d*2.6+t*.015,4)+t*1.1);c*=1.+.28*uRip*(ring-.5);c=mix(c,c*uTintc,.7);o=vec4(c*uOp,uOp);}`;
export class CosmosScene {
  constructor(g) { this.g = g; this.snaps = []; this.gal = null; this.rot = [0.4, 0.2, 0.1]; }
  clear() { const gl = this.g.gl; for (const s of this.snaps) if (s) { [s.bp, s.bd, s.be].forEach((b) => b && gl.deleteBuffer(b)); } this.snaps.forEach((s) => s?.vao && gl.deleteVertexArray(s.vao)); this.snaps = []; if (this.gal) this.gal.bufs.forEach((b) => gl.deleteBuffer(b)); this.gal = null; }
  addSnapshot(i, s) { const gl = this.g.gl; this.snaps[i] = { D: s.D, a: s.a, n: s.n, bp: this.g.buffer(s.pos), bd: this.g.buffer(s.den), be: s.ext ? this.g.buffer(s.ext) : null }; gl.bindBuffer(gl.ARRAY_BUFFER, null); this.pairKey = null; }
  setGalaxies(cat) {
    const g = this.g, n = cat.n, info = new Float32Array(n * 4); for (let i = 0; i < n; i++) { info[i * 4] = cat.mass[i]; info[i * 4 + 1] = cat.type[i]; info[i * 4 + 2] = cat.born[i]; info[i * 4 + 3] = cat.blue[i]; }
    this.gal = { n, bufs: cat.pos.map((p) => g.buffer(p)), info: g.buffer(info), vaos: new Map() };
  }
  span(D) { const s = this.snaps; let hi = 0; while (hi < s.length && s[hi]) hi++; if (hi < 2) return hi ? [0, 0, 0] : null; let i = 0; while (i < hi - 2 && s[i + 1].D <= D) i++; const f = (D - s[i].D) / Math.max(1e-6, s[i + 1].D - s[i].D); return [i, i + 1, Math.min(1, Math.max(0, f))]; }
  draw(c) {
    const { g } = this, gl = g.gl, sp = this.span(c.D); const { cam } = c;
    if (sp && c.webAlpha > 0.002) {
      const [i, j, f] = sp, A = this.snaps[i], B = this.snaps[j], key = i * 100 + j;
      if (this.pairKey !== key) { if (this.pair) gl.deleteVertexArray(this.pair); const U = gl.UNSIGNED_SHORT, L = [[A.bp, 0, 4, U, true], [B.bp, 1, 4, U, true], [A.bd, 2, 1, gl.UNSIGNED_BYTE, true], [B.bd, 3, 1, gl.UNSIGNED_BYTE, true]]; if (A.be) L.push([A.be, 4, 2, U, true], [B.be, 5, 2, U, true]); this.pair = g.vao(L); this.pairKey = key; }
      const p = g.program('web', WEB_VS, WEB_FS); g.add(); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.pair);
      const n = Math.min(A.n, B.n), size = 0.42 / Math.cbrt(n) * (c.dim === 2 ? 0.35 : 1);
      g.use(p, { uMix: f, uSize: size * c.scale, uScale: c.scale, uGlow: c.webAlpha * Math.pow(2.6e5 / n, 0.55) * 1.7, uHeat: c.heat, uFocus: c.focus, uRel: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uPy: cam.proj[1] * cam.res[1] / 2, uDim: c.dim, uRot: c.rot4, uW: c.w || 0, uSlice: c.slice ? 1 : 0, uE5: c.e5 || [0, 0], uEarly: c.early || 0 }); gl.drawArrays(gl.POINTS, 0, n);
      if (this.gal && c.galLum > 0.002) {
        if (!this.gal.vaos.has(key)) this.gal.vaos.set(key, g.vao([[this.gal.bufs[i], 0, 4, gl.UNSIGNED_SHORT, true], [this.gal.bufs[j], 1, 4, gl.UNSIGNED_SHORT, true], [this.gal.info, 2, 4]]));
        gl.bindVertexArray(this.gal.vaos.get(key)); g.use(g.program('gals', GAL_VS, GAL_FS), { uMix: f, uScale: c.scale, uNow: c.now, uLum: c.galLum, uFocus: c.focus, uRel: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uPy: cam.proj[1] * cam.res[1] / 2, uDim: c.dim, uRot: c.rot4, uW: c.w || 0, uSlice: c.slice ? 1 : 0, uSel: c.sel ?? -1 }); gl.drawArrays(gl.POINTS, 0, this.gal.n);
      }
      gl.bindVertexArray(null);
    }
    if (c.fog > 0.001) { g.over(); g.use(g.program('fog', FSV, FOG), { uCam: c.focus, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uT: c.fogT, uOp: Math.min(1, c.fog), uTime: c.time, uBright: c.fogBright, uRip: c.ripple, uTintc: c.fogTint || [1, 1, 1] }); g.tri(); }
    g.opaque();
  }
}
export function rot4(a, b, c) {
  // rotation in the XW, YW and ZW planes, column-major
  const mul = (A, B) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const R = (ax, t) => { const m = new Float32Array(16); for (let i = 0; i < 4; i++) m[i * 5] = 1; const co = Math.cos(t), s = Math.sin(t); m[ax * 5] = co; m[15] = co; m[ax * 4 + 3] = s; m[12 + ax] = -s; return m; }; return mul(mul(R(0, a), R(1, b)), R(2, c));
}
