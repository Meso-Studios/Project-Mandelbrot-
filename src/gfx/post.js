// HDR pipeline: linear light in, bloom pyramid, filmic curve out.
import { FSV, COLOR, HASH } from './glsl.js';
const DOWN = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;out vec4 o;void main(){vec3 s=vec3(0.);float W=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(2.-abs(float(x)))*(2.-abs(float(y)));vec3 c=texture(uT,vUv+vec2(x,y)*uPx).rgb;if(!(c.r+c.g+c.b<1e5))c=vec3(0.);c=clamp(c,0.,60.);if(uFirst>.5)w/=1.+max(c.r,max(c.g,c.b));s+=c*w;W+=w;}o=vec4(s/W,1.);}`;
const UP = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;uniform float uK;out vec4 o;void main(){vec3 s=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture(uT,vUv+vec2(x,y)*uPx).rgb*(2.-abs(float(x)))*(2.-abs(float(y)));o=vec4(s/16.*uK,1.);}`;
const FINAL = `in vec2 vUv;uniform sampler2D uT,uB;uniform vec2 uRes;uniform float uBloom,uExp,uTime,uVig,uFade,uGrain;uniform vec3 uTint;uniform vec4 uSense;out vec4 o;${HASH}${COLOR}
vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
void main(){vec2 uv=vUv;
 if(uSense.x>.5){float n=uSense.x;vec2 q=uv*vec2(uRes.x/uRes.y,1.)*n;q.x+=.5*floor(mod(q.y,2.));vec2 c=floor(q)+.5;vec2 f=q-c;c.x-=.5*floor(mod(q.y,2.));uv=c/n/vec2(uRes.x/uRes.y,1.);uv=clamp(uv,0.,1.);vec3 x=texture(uT,uv).rgb+texture(uB,uv).rgb*uBloom;x*=smoothstep(.55,.35,length(f));x*=uExp;o=vec4(pow(aces(x),vec3(1./2.2)),1.);}
 else{float b=uSense.y;vec3 c=vec3(0.);if(b>.001){for(int i=0;i<12;i++){float a=float(i)*2.4;c+=texture(uT,uv+vec2(cos(a),sin(a))*sqrt(float(i)/12.)*b*vec2(uRes.y/uRes.x,1.)).rgb;}c/=12.;}else c=texture(uT,uv).rgb;c+=texture(uB,uv).rgb*uBloom;c*=uExp*uTint;float r=length(vUv-.5);c*=1.-uVig*r*r*1.5;o=vec4(pow(aces(c),vec3(1./2.2)),1.);}
 if(uSense.z>0.){float g=dot(o.rgb,vec3(.3,.59,.11));vec3 k=uSense.w<0.?vec3(g):mix(vec3(g),hsl(uSense.w,.75,g),.85);o.rgb=mix(o.rgb,k,uSense.z);}
 o.rgb+=(u01(h3(uint(gl_FragCoord.x),uint(gl_FragCoord.y),uint(uTime*60.)))-.5)*uGrain;o.rgb*=uFade;}`;
export class Post {
  constructor(g) { this.g = g; this.chain = []; }
  resize(w, h, levels) { const g = this.g; g.free(this.hdr); this.chain.forEach((t) => g.free(t)); this.hdr = g.target(w, h, { depth: true }); this.chain = []; let a = w, b = h; for (let i = 0; i < levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.chain.push(g.target(a, b)); } }
  begin() { const { g } = this, gl = g.gl; g.bind(this.hdr); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); g.opaque(); }
  end({ bloom = 0.12, exposure = 1, time = 0, vignette = 0.35, fade = 1, tint = [1, 1, 1], sense = [0, 0, 0, 0], out = null }) {
    const { g, chain } = this, gl = g.gl, dn = g.program('down', FSV, DOWN), up = g.program('up', FSV, UP), fi = g.program('final', FSV, FINAL); gl.disable(gl.DEPTH_TEST); g.opaque(); let src = this.hdr;
    chain.forEach((t, i) => { g.bind(t); g.use(dn, { uT: src, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); g.tri(); src = t; }); g.add();
    for (let i = chain.length - 1; i > 0; i--) { g.bind(chain[i - 1]); g.use(up, { uT: chain[i], uPx: [1 / chain[i].w, 1 / chain[i].h], uK: 0.92 }); g.tri(); } g.opaque();
    g.bind(out); g.use(fi, { uT: this.hdr, uB: chain[0], uRes: [out ? out.w : g.canvas.width, out ? out.h : g.canvas.height], uBloom: bloom / Math.max(1, chain.length * 0.55), uExp: exposure, uTime: time % 1000, uVig: vignette, uFade: fade, uGrain: 0.012, uTint: tint, uSense: sense }); g.tri();
  }
}
