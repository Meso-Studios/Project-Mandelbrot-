// Black hole: every pixel is a photon traced backwards through Schwarzschild spacetime.
import { FSV, HASH, NOISE, COLOR, CAM, SKY } from './glsl.js';
const FS = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${COLOR}${CAM}${SKY}
uniform float uTime,uDisk,uTd,uSpin,uRin;uniform int uSteps;uniform vec3 uN;
vec4 disk(vec3 p,vec3 d,float r){vec3 e1=normalize(cross(uN,vec3(.31,.2,.93))),e2=cross(uN,e1);float a=atan(dot(p,e2),dot(p,e1));float om=1./(pow(r,1.5)+uSpin);float sw=a-uTime*om*6.;float n=fbm(vec3(cos(sw)*r*1.1,sin(sw)*r*1.1,r*.6-uTime*.05),5)*.75+.5*fbm(vec3(r*5.,cos(sw)*1.5,sin(sw)*1.5),4);
 float f=pow(uRin/r,3.)*(1.-sqrt(uRin/r)*.985);float T=uTd*pow(max(f,1e-5)*6.,.25);vec3 vd=normalize(cross(uN,p))*sqrt(.5/max(r-1.,.35));float g=sqrt(max(.02,1.-1.5/r))/(1.+dot(vd,d));float I=pow(g,4.)*pow(max(f,0.)*6.,1.)*(.25+1.5*n*n);
 float op=smoothstep(uRin,uRin*1.15,r)*smoothstep(15.,9.,r)*clamp(.35+1.3*n,0.,1.);return vec4(blackbody(T*g)*I*9.*uDisk,op*min(1.,uDisk*2.));}
void main(){vec3 p=uCam,d=rayDir(vUv);vec3 L=cross(p,d);float h2_=dot(L,L);vec3 col=vec3(0.);float tr=1.;bool in_=false;float jit=ign(gl_FragCoord.xy);
 for(int i=0;i<uSteps;i++){float r2=dot(p,p),r=sqrt(r2);if(r<1.){in_=true;break;}if(r>42.&&dot(p,d)>0.)break;float dt=clamp(.085*(r-.8),.02,3.2)*(260./float(uSteps));if(i==0)dt*=jit;
  vec3 a=-1.5*h2_*p/(r2*r2*r);vec3 v=d+a*dt*.5;vec3 q=p+v*dt;float s0=dot(p,uN),s1=dot(q,uN);
  if(s0*s1<0.&&uDisk>0.){float k=s0/(s0-s1);vec3 x=mix(p,q,k);float rr=length(x);if(rr>uRin&&rr<15.){vec4 c=disk(x,normalize(v),rr);col+=tr*c.rgb*c.a;tr*=1.-c.a*.92;}}
  float rq=length(q);vec3 a2=-1.5*h2_*q/pow(rq,5.);d=v+a2*dt*.5;p=q;if(tr<.02)break;}
 if(!in_&&tr>.01)col+=tr*sky(normalize(d))*1.2;o=vec4(col,1.);}`;
export class HoleScene {
  constructor(g) { this.g = g; }
  draw({ cam, q, time, disk = 1, Td = 7000, normal = [0.15, 0.97, 0.1], rin = 3, spin = 0, sky }) { const { g } = this; g.opaque(); g.gl.disable(g.gl.DEPTH_TEST); const l = Math.hypot(...normal); g.use(g.program('hole', FSV, FS), { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uTime: time % 5000, uSteps: q.hole, uDisk: disk, uTd: Td, uN: normal.map((v) => v / l), uRin: rin, uSpin: spin, ...sky }); g.tri(); }
}
