// Standing on a world: terrain, sea, sky and everything alive on it. The same height function runs on GPU and CPU
// so feet touch the ground.
import { FSV, HASH, NOISE, COLOR, CAM, SKY } from './glsl.js';
import { ATMO, RING } from './planet.js';
import { hash3, hash2, u01, Rng } from '../core/rng.js';
import { clamp, lerp, smooth } from '../core/units.js';

const TERR = `uniform vec4 uG;uniform vec4 uA;uniform vec3 uO;uniform int uOct;
float terr(vec2 p,int o){float h=uG.x+uG.y*p.x+uG.z*p.y;float m=fbm(vec3(p/6400.+uO.xy,uO.z),o)-.5,r=ridge(vec3(p/3800.+uO.yx,uO.z+3.),o);h+=uA.x*(m*1.5+(r-.3)*uA.y);h+=(fbm(vec3(p/85.+uO.xy,7.),min(o,4))-.5)*uA.z;if(o>3)h+=(vn(vec3(p/6.,1.))-.5)*uA.w;return h;}
`;
const vn = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), q = (t) => t * t * t * (t * (t * 6 - 15) + 10), fx = q(x - ix), fy = q(y - iy), fz = q(z - iz), H = (a, b, c) => u01(hash3((ix + a) >>> 0, (iy + b) >>> 0, (iz + c) >>> 0)), L = (a, b, t) => a + (b - a) * t; return L(L(L(H(0, 0, 0), H(1, 0, 0), fx), L(H(0, 1, 0), H(1, 1, 0), fx), fy), L(L(H(0, 0, 1), H(1, 0, 1), fx), L(H(0, 1, 1), H(1, 1, 1), fx), fy), fz); };
// matches GLSL M3*p with column-major constructor
const M = (p) => [-0.8 * p[1] - 0.6 * p[2], 0.8 * p[0] + 0.36 * p[1] - 0.48 * p[2], 0.6 * p[0] - 0.48 * p[1] + 0.64 * p[2]];
const fbm = (p, o) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * vn(...p); n += a; a *= 0.5; p = M(p).map((v) => v * 2.03 + 17); } return s / n; };
const ridge = (p, o) => { let a = 0.5, s = 0, n = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(2 * vn(...p) - 1); v *= v; s += a * v * w; n += a; w = clamp(v * 1.6, 0, 1); a *= 0.5; p = M(p).map((v) => v * 2.07 + 11); } return s / n; };
export const terrain = (T, x, z, o = 6) => { const { G, A, O } = T; let h = G[0] + G[1] * x + G[2] * z; h += A[0] * ((fbm([x / 6400 + O[0], z / 6400 + O[1], O[2]], o) - 0.5) * 1.5 + (ridge([x / 3800 + O[1], z / 3800 + O[0], O[2] + 3], o) - 0.3) * A[1]); h += (fbm([x / 85 + O[0], z / 85 + O[1], 7], Math.min(o, 4)) - 0.5) * A[2]; if (o > 3) h += (vn(x / 6, z / 6, 1) - 0.5) * A[3]; return h; };

/** How green the ground is at a point. Same rule the terrain shader paints with. */
export const greenAt = (x, z, h, slope, bio, Tk) => { const S = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; return S(0.30, 0.62, fbm([x / 210, z / 210, 9], 4) + bio * 0.42) * bio * S(0.42, 0.16, slope) * S(266, 280, Tk) * S(0.4, 2.2, h); };
const LIGHT = `${ATMO}uniform float uVis,uAlt,uNight,uUnder;uniform vec3 uFogU;uniform vec3 uAmb;
vec3 air(vec3 rd){vec3 T;rd.y=max(rd.y,.012);vec4 a=atmo(vec3(0.,1.00005+uAlt,0.),normalize(rd),0.,1e9,T);return a.rgb*1.3+uAmb*.35;}
vec3 fog(vec3 c,vec3 v,float d){if(uUnder>1.5){float k=exp(-d*d/210.);return c*k+uFogU*(1.-k)*(1.+v.y);}if(uUnder>.5){float k=exp(-d/14.);return c*exp(-d*vec3(.22,.07,.05))*k+uFogU*(1.-k);}vec3 f=exp(-d/uVis*vec3(.75,1.,1.45));return c*f+air(v)*(1.-f);}
`;
const P3 = `uniform vec3 uCam,uR,uU,uF;uniform vec2 uProj;
vec4 proj(vec3 w){vec3 v=w-uCam;float z=dot(v,uF);return vec4(vec2(dot(v,uR),dot(v,uU))*uProj,(log2(max(1e-5,z+1.))*.125-1.)*z,z);}
`;
const TV = `${HASH}${NOISE}${TERR}${P3}uniform vec2 uN;uniform float uR0,uCurve,uWater;out vec3 vW;
void main(){float i=floor(float(gl_VertexID)/(uN.y+1.)),j=float(gl_VertexID)-i*(uN.y+1.);float r=uR0*(exp(i/uN.x*log(1.+42000./uR0))-1.),a=j/uN.y*6.2831853;vec2 p=uCam.xz+r*vec2(cos(a),sin(a));float h=uWater>.5?0.:terr(p,6);vW=vec3(p.x,h-r*r*uCurve,p.y);gl_Position=proj(vW);}`;
const TF = `in vec3 vW;out vec4 o;${HASH}${NOISE}${TERR}${COLOR}${LIGHT}uniform vec3 uCam,uRockA,uRockB,uVeg,uIceC;uniform float uBio,uTk,uLapse,uKind,uLava,uTime,uCity,uCurve;uniform int uFO;
void main(){vec3 vv=vW-uCam;float d=length(vv);vec2 p=vW.xz;float e=max(.06,d*.0016);int oc=d>4000.?max(3,uFO-3):uFO;float h=terr(p,oc);vec3 n=normalize(vec3(h-terr(p+vec2(e,0.),oc),e,h-terr(p+vec2(0.,e),oc)));h=vW.y+dot(vv.xz,vv.xz)*uCurve;
 if(uKind>1.5){vec3 q=vec3(p/900.,uTime*.01);float c=fbm(q,5);vec3 cc=mix(uRockA,uRockB,c);float l=.45+.55*max(0.,dot(n,uSun));vec3 col=cc*uSunC*l*smoothstep(-.1,.2,uSun.y)+cc*uAmb;o=vec4(fog(col*1.2,vv/d,d*1.6),1.);return;}
 float sl=1.-n.y,ft=smoothstep(900.,60.,d);vec3 P=vec3(p.x,h,p.y);float g=fbm(P/23.,4),g2=mix(.5,vn(P*1.7),ft),g3=mix(.5,fbm(P*.61+9.,3),smoothstep(260.,20.,d));vec3 rock=mix(uRockA,uRockB,clamp(fbm(P/140.,4)*1.7-.35,0.,1.))*(.5+.5*g+.22*g2+.3*g3);
 float bed=vn(vec3(h*.16+g*1.8,p*.0016))*.6+vn(vec3(h*.61+g*2.,4.,p.x*.004))*.4;rock*=mix(1.,.62+.76*bed,smoothstep(.10,.34,sl)*.75);float gully=ridge(vec3(p/46.,h/210.),4);rock*=1.-.35*smoothstep(.45,.12,gully)*smoothstep(.12,.4,sl);
 vec3 soil=mix(uRockA,uRockB,.35)*(.46+.5*g+.34*g3)+.015;soil*=1.-.35*smoothstep(.62,.8,g2)*ft;vec3 c=mix(soil,rock,smoothstep(.10,.30,sl));float Tk=uTk-max(0.,h)*.001*uLapse;
 float bm=smoothstep(.30,.62,fbm(vec3(p/210.,9.),4)+uBio*.42)*uBio*smoothstep(.42,.16,sl)*smoothstep(266.,280.,Tk)*smoothstep(.4,2.2,h);vec3 vc=uVeg*(.55+.75*g+.4*(g2-.5))*mix(vec3(1.2,1.05,.75),vec3(.8,1.,.9),vn(vec3(p/60.,3.)));c=mix(c,vc,bm*.93);
 float beach=smoothstep(2.6,.3,h)*step(-60.,h)*(uLava<.01?1.:0.);c=mix(c,mix(uRockA*1.25+.06,vec3(.55,.48,.36),.45)*(.8+.3*g),beach*.85*smoothstep(.3,.1,sl));
 float sn=smoothstep(266.,258.,Tk+(g-.5)*10.)*smoothstep(.5,.2,sl);c=mix(c,uIceC*.9,sn*step(.001,uIceC.r));
 float wet=uUnder>.5?0.:smoothstep(.5,.05,h);c*=1.-.45*wet*step(h,.6);
 float ndl=max(0.,dot(n,uSun));vec3 T=exp(-(uTauR+uTauM.xyz*uTauM.w*.35)*min(chap(max(uSun.y,0.)),30.))*smoothstep(-.03,.04,uSun.y);float ao=.55+.45*n.y;vec3 L=uSunC*T*ndl*1.25+uAmb*ao+uSunC*T*.05*max(0.,-n.x*uSun.x+.5);
 vec3 col=c*L;if(uUnder>.5){float ca=pow(1.-abs(2.*vn(vec3(p*.7+uTime*.35,uTime*.4))-1.),6.);col=c*(uFogU*3.+uSunC*max(0.,uSun.y)*.7*(.5+1.6*ca));}
 if(uLava>.01){float cr=smoothstep(.56,.70,ridge(vec3(p/38.,uTime*.01),5))*smoothstep(8.,-4.,h)*uLava;col=mix(col,blackbody(1450.)*2.4*(.5+vn(vec3(p/3.,uTime*.2))),clamp(cr,0.,1.));}
 o=vec4(fog(col,vv/d,d),1.);}`;
const WF = `in vec3 vW;out vec4 o;${HASH}${NOISE}${TERR}${COLOR}${LIGHT}uniform vec3 uCam,uSeaC,uIceC;uniform float uTime,uLava,uFrozen,uWind;
void main(){vec3 vv=vW-uCam;float d=length(vv);vec3 rd=vv/d;vec2 p=vW.xz;float bed=terr(p,6);if(bed>.35&&d<9000.)discard;float t=uTime;
 if(uLava>.01){float n=fbm(vec3(p/14.+t*.02,t*.03),5),c=ridge(vec3(p/22.,t*.02),4);vec3 L=blackbody(1300.+500.*n)*mix(.06,3.2,smoothstep(.38,.72,c));o=vec4(fog(L,rd,d),1.);return;}
 float k=exp(-d*.004)*uWind;vec2 g=vec2(0.);for(int i=0;i<4;i++){float f=.12*pow(2.1,float(i));vec2 q=p*f+t*vec2(.6,.35)*(1.+float(i)*.4)*(i%2==0?1.:-1.);float e=.35;g+=vec2(vn(vec3(q+vec2(e,0.),float(i)))-vn(vec3(q-vec2(e,0.),float(i))),vn(vec3(q+vec2(0.,e),float(i)))-vn(vec3(q-vec2(0.,e),float(i))))*.42;}
 vec3 n=normalize(vec3(-g.x*(k+.04),1.,-g.y*(k+.04)));vec3 T=exp(-(uTauR+uTauM.xyz*uTauM.w*.35)*min(chap(max(uSun.y,0.)),30.))*smoothstep(-.03,.04,uSun.y);
 if(uUnder>.5){float f=max(0.,-rd.y);vec3 s=mix(uFogU*1.4,uSunC*T*1.6+uFogU,smoothstep(.55,.8,abs(rd.y)))*(.7+.6*n.x*8.*k+.4);o=vec4(fog(s,rd,d),1.);return;}
 float F=.02+.98*pow(1.-max(0.,dot(n,-rd)),5.);vec3 r=reflect(rd,n);r.y=abs(r.y);vec3 sky=air(r);float gl=pow(max(0.,dot(r,uSun)),mix(900.,90.,min(1.,d/4000.)))*mix(26.,5.,min(1.,d/4000.));float dep=max(0.,-bed);vec3 body=mix(uSeaC*2.6+.012,uSeaC,1.-exp(-dep*.22))*(uSunC*T*max(0.,uSun.y)*2.4+uAmb*1.6);
 vec3 c=mix(body,sky,F)+uSunC*T*gl*(F+.03);float foam=smoothstep(.9,.0,dep+.35*sin(t*.8+vn(vec3(p*.12,1.))*9.))*smoothstep(.35,.7,vn(vec3(p*1.3+t*.2,3.)));c=mix(c,(uSunC*T*max(.1,uSun.y)+uAmb)*.8,foam*.7);if(uFrozen>.5){float cr=ridge(vec3(p/30.,0.),4);c=uIceC*(uSunC*T*max(0.,uSun.y)+uAmb)*(.75+.3*fbm(vec3(p/9.,0.),4))*(1.-.35*smoothstep(.7,.85,cr));}
 float a=uFrozen>.5?1.:clamp(dep*1.4+F,0.,1.);o=vec4(fog(c,rd,d)*a,a);}`;
const SKYF = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${COLOR}${CAM}${SKY}${LIGHT}${RING}
uniform mat3 uL2E;uniform vec3 uHere;uniform vec4 uDisc[6];uniform vec4 uDiscC[6];uniform int uND;uniform float uTime,uCloud,uCloudH;uniform vec3 uCloudC;uniform mat3 uL2S;uniform float uStarK;
void main(){vec3 rd=rayDir(vUv);if(uUnder>1.5){vec3 c=uFogU*(1.+rd.y);for(int k=0;k<3;k++){float s=14.+float(k)*17.;vec3 p=rd*s+uCam*(.9-.25*float(k))+vec3(0.,uTime*.02,float(k)*9.);ivec3 i=ivec3(floor(p));vec3 r=hv(i);vec3 q=fract(p)-.25-.5*r;float d=dot(q,q);c+=vec3(.10,.20,.22)*step(.72,r.z)*exp(-d*(26.+60.*r.y))*(.35+r.x)*(.5-.12*float(k));}o=vec4(c,1.);return;}if(uUnder>.5){float up=max(0.,rd.y);vec3 c=uFogU*mix(.55,1.,smoothstep(-.8,.1,rd.y))*(1.+up*2.2);vec2 q=rd.xz/max(.25,rd.y+.7);float ry=ridge(vec3(q*3.2+uSun.xz*.6+uCam.xz*.02,uTime*.05),3);c+=uSunC*max(0.,uSun.y)*uFogU*3.2*pow(ry,2.5)*smoothstep(-.35,.7,rd.y);
  for(int k=0;k<3;k++){float s=9.+float(k)*13.;vec3 p=rd*s+uCam*(1.6-.4*float(k))+vec3(uTime*.03,-uTime*.05,float(k)*9.);vec3 r=hv(ivec3(floor(p)));vec3 e=fract(p)-.3-.4*r;c+=(uFogU+.02)*step(.8,r.z)*exp(-dot(e,e)*(900.+1800.*r.y))*(.8+r.x)*1.6;}o=vec4(c,1.);return;}
 vec3 T;vec4 a=atmo(vec3(0.,1.00005+uAlt,0.),rd,0.,1e9,T);float lum=dot(a.rgb,vec3(.3,.5,.2));vec3 c=sky(uL2S*rd)*T*uStarK*(1.-smoothstep(.0,.16,lum));
 vec4 rg=ring(uHere,uL2E*rd,1e9,uL2E*uSun,uSunC);c=c*(1.-rg.a)+rg.rgb*T;
 for(int i=0;i<uND;i++){vec4 q=uDisc[i];float ca=dot(rd,q.xyz);float an=acos(clamp(ca,-1.,1.));if(uDiscC[i].a>.5){float s=smoothstep(q.w*1.03,q.w*.97,an);c+=uDiscC[i].rgb*T*(s*26.+.10*exp(-max(0.,an-q.w)*42.)+.018*exp(-an*7.));}else if(an<q.w){vec3 ax=normalize(rd-q.xyz*ca);float r=an/q.w;vec3 n=normalize(ax*r-q.xyz*sqrt(max(0.,1.-r*r)));float l=max(0.,dot(n,uSun));float cr=.75+.5*fbm(n*5.+float(i)*7.,5);c=mix(c,uDiscC[i].rgb*uSunC*l*cr*.9*T,smoothstep(1.,.96,r));}}
 c+=a.rgb*1.3+uAmb*.10*smoothstep(-.1,.4,rd.y);
 if(uCloud>.02&&rd.y>.004){float t=uCloudH/(rd.y+.02);vec2 p=rd.xz*t/uCloudH;float n=fbm(vec3(p*.55+uTime*.004,uTime*.006+3.),6),n2=fbm(vec3(p*2.3-uTime*.006,5.),4);float d=smoothstep(.70-.42*uCloud,.92-.36*uCloud,n+.18*(n2-.5));float n3=fbm(vec3((p+uSun.xz*.16)*.55+uTime*.004,uTime*.006+3.),4);vec3 ST=exp(-(uTauR+uTauM.xyz*uTauM.w*.35)*min(chap(max(uSun.y,0.)),30.))*smoothstep(-.09,.05,uSun.y);float lit=.45+.9*clamp(n-n3+.32,0.,1.);vec3 cc=uCloudC*(uSunC*ST*lit*1.1+uAmb*1.2)+uSunC*ST*pow(max(0.,dot(rd,uSun)),12.)*.5*(1.-d*.6);float f=smoothstep(.004,.11,rd.y);c=mix(c,cc,d*f*.95);}
 o=vec4(c,1.);}`;
export const MV = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aX;layout(location=3) in vec4 i0;layout(location=4) in vec4 i1;layout(location=5) in float aO;
${P3}uniform float uTime,uGait;uniform vec2 uLowS;out vec3 vL,vN,vW,vK;flat out vec4 vI;out float vM,vA;
void main(){vec3 p=aP;float w=aX.x,ph=aX.y,md=aX.z,T=uTime*uGait*(.35+i1.w*1.6)+i1.y,am=.25+min(1.,i1.w);
 if(md>.9&&md<1.1){float f=sin(T*1.2+ph);p.y+=f*w*w*(abs(p.x)*.75);p.x*=1.-.12*w*f*f;}
 else if(md>1.4&&md<1.6){float s=sin(T+ph);p.z+=s*w*.13*am;p.y+=max(0.,cos(T+ph))*w*.07*am;}
 else if(md>1.9&&md<2.1){p.x+=sin(T*.8-w*2.6+ph)*w*.11;}
 else if(md>2.9&&md<3.1){p.x+=sin(T*.5+ph+w*3.)*w*.07;p.z+=cos(T*.45+ph*1.3+w*2.)*w*.07;p.y+=sin(T*.5+ph)*w*.035;}
 else if(md>3.9&&md<4.1){p.y+=sin(T*.35+ph)*w*.05;p.z+=cos(T*.3+ph)*w*.04;}
 else if(md>4.9&&md<5.1){p*=1.+.045*sin(uTime*1.3+ph+i1.y)*w;}
 else if(md>5.9&&md<7.1){p.y+=sin(uTime*.7+i1.y)*.03;p.xz*=1.+.05*sin(uTime*1.4+i1.y)*step(0.,.2-p.y);}
 else if(md>8.9){p.y*=i1.w;}
 else if(md>7.9){float s=uTime*.9+i0.x*.13+i0.z*.11;p.x+=(sin(s)+.4*sin(s*2.7+ph))*w*w*.045;p.z+=cos(s*.8+ph)*w*w*.03;}
 p.y+=.006*sin(uTime*1.7+i1.y)*step(md,.5);float c=cos(i1.x),s=sin(i1.x);vec3 q=p*i0.w;q.xz=mat2(c,-s,s,c)*q.xz;vec3 n=aN;n.xz=mat2(c,-s,s,c)*n.xz;vW=q+i0.xyz;vN=n;vK=aN;vA=aO;vL=aP;vI=i1;vM=aX.w;gl_Position=proj(vW);}`;
const MF = `in vec3 vL,vN,vW,vK;flat in vec4 vI;in float vM,vA;out vec4 o;${HASH}${NOISE}${COLOR}${LIGHT}uniform vec3 uCam,uCA,uCB,uLeaf,uBark,uGlowC;uniform vec4 uPat;uniform vec4 uMat[8];uniform float uTri,uGlow,uCover,uBlood,uTime,uPort,uCity;
vec3 bump(vec3 n,vec3 P,float h,float k){vec3 dx=dFdx(P),dy=dFdy(P),a=cross(dy,n),b=cross(n,dx);float t=dot(dx,a);vec3 g=sign(t)*(dFdx(h)*a+dFdy(h)*b);vec3 q=abs(t)*n-k*g;float l=dot(q,q);return l>1e-24&&l<1e24?q/sqrt(l):n;}
float vor(vec3 p){vec3 i=floor(p),f=p-i;float m=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=vec3(x,y,z);vec3 r=c+hv(ivec3(i+c))-f;m=min(m,dot(r,r));}return sqrt(m);}
void main(){vec3 vv=vW-uCam;float d=length(vv);vec3 rd=vv/d,n=dot(vN,vN)>1e-12?normalize(vN):-rd;if(vM>2.5&&vM<3.5||vM>6.5&&vM<7.5)n=faceforward(n,rd,n);vec3 c;float gl=uPat.w,em=0.,tr=0.;int m=int(vM+.5);
 if(m==0||m==4||m==10){float s=uPat.y,k;vec3 q=vec3(abs(vL.x),vL.yz);if(uPat.z<.5)k=smoothstep(-.15,.15,sin(q.z*s*9.+fbm(q*s*1.6,3)*7.)*.5+uPat.x-.5);else if(uPat.z<1.5)k=smoothstep(.42,.34,vor(q*s*3.2))*step(.25,uPat.x);else if(uPat.z<2.5)k=smoothstep(.02,.16,vor(q*s*2.4)-.18)*uPat.x;else k=smoothstep(-.08,.2,q.y-.12+.12*fbm(q*9.,3))*uPat.x;
  c=mix(uCA,uCB,k*.8);if(uTri>.5){if(m==10)c=uCB;if(m==4)c=uLeaf;}else c=mix(c,c*1.55+.035,smoothstep(.15,-.7,vK.y)*.6);c*=mix(.78+.3*fbm(vL*24.,3)+.14*vn(vL*95.),1.,uTri*.75);c*=1.+vI.z*.13;float fade=smoothstep(26.,5.,d/max(.4,1.));
  if(uCover<.5){float w=fbm(vL*vec3(34.,34.,20.),4);n=bump(n,vW,w*(uTri>.5?.007:.05)*fade,.35);c*=uTri>.5?.95+.1*w:.88+.24*w;}
  else if(uCover<1.5){float v=vor(vL*vec3(34.,34.,26.));n=bump(n,vW,-v*.022*fade,.5);c*=.72+.42*smoothstep(.62,.1,v);gl*=1.2;}
  else if(uCover<2.5){float w=vn(vec3(vL.x*150.,vL.y*120.,vL.z*36.)+fbm(vL*8.,2)*6.),w2=vn(vL*vec3(60.,46.,14.)+3.);n=bump(n,vW,(w+w2*1.6)*.016*fade,.5);c*=.66+.34*w+.28*w2;float f=pow(1.-max(0.,dot(n,-rd)),2.5);c*=1.+f*1.1;gl=.03;}
  else{float v=vor(vL*vec3(13.,13.,10.)),v2=vor(vL*40.);n=bump(n,vW,-(v*.09+v2*.02)*fade,.6);c*=.55+.7*smoothstep(.6,.12,v);gl=max(gl,.35);}
  em=uGlow*.10*k;}
 else if(m==1){vec3 ax=normalize(normalize(vec3(vL.x,(vL.y-.2)*.6,vL.z)+1e-4)+vec3(0.,.05,.35));float e=dot(normalize(vK),ax);vec3 iris=mix(uGlowC*.42,uCB*.7+.06,.5)*(.55+.7*vn(vec3(atan(vK.y,vK.x)*7.,e*20.,1.)));c=mix(mix(vec3(.30,.26,.22),uCA*.5,.55),iris,smoothstep(.66,.72,e));c=mix(c,vec3(.004),smoothstep(.885,.91,e));gl=1.9;}
 else if(m==2){c=mix(vec3(.55,.48,.38),uCB,.35)*(.7+.4*vn(vL*40.));gl=.7;}
 else if(m==3){c=mix(uCB,uCA,.4+.4*vn(vL*22.));tr=.55;gl=.35;em=uGlow*.12;}
 else if(m==5){vec3 R=refract(rd,n,.62);float in1=ridge(vL*5.+R*1.6+vI.y,3),in2=vn(vL*17.+R*3.);c=mix(uCA,uGlowC,.35+.4*in1)*(.35+.55*in1+.35*in2);em=.05+.34*uGlow*(.35+.9*in1*in1)*(.7+.3*sin(uTime*1.8+vL.y*9.+vI.y));gl=1.5;tr=.35;c+=.10*pow(1.-max(0.,dot(n,-rd)),2.);}
 else if(m==6){c=uBark*(.55+.7*vn(vL*vec3(60.,14.,60.)));gl=.05;}
 else if(m==7){c=uLeaf*(.7+.5*vn(vL*30.))*(1.+.35*vI.z);tr=.5;gl=.12;}
 else if(m==9){c=mix(vec3(.16,.035,.035),uCB*.25,.3)*(.5+.6*vn(vL*60.));gl=.9;}
 else{int k=int(vI.z+.5);vec4 M=k>7?vec4(.018,.014,.011,0.):uMat[k];float w1=fbm(vW*3.1,4),w2=vn(vW*19.),w3=fbm(vW*vec3(.7,5.,.7)+vI.y,3);c=M.rgb*(.5+.55*w1+.28*w2+.25*w3)*(.86+.28*hf(vec3(vI.y*97.,3.,1.)));n=bump(n,vW,(w1*.05+w2*.012)*smoothstep(40.,4.,d)*(M.a>.5?.25:1.),.5);gl=.05+M.a*1.2;if(M.a>.5)c=mix(c,air(reflect(rd,n))*.5,.18*min(M.a,1.6)*pow(1.-max(0.,dot(n,-rd)),2.));
  if(uCity>.8&&k<8){vec3 q=vW*vec3(.42,.55,.42);float on=step(.86,hf(floor(q)+floor(vI.y*50.)))*smoothstep(.5,.2,length(fract(q)-.5))*step(abs(n.y),.6);o.rgb=mix(vec3(1.,.66,.3),uGlowC,.35)*on*smoothstep(.10,-.08,uSun.y)*1.8;}else o.rgb=vec3(0.);}
 vec3 extra=m==11?o.rgb:vec3(0.);vec3 T=uPort>.5?vec3(1.):exp(-(uTauR+uTauM.xyz*uTauM.w*.35)*min(chap(max(uSun.y,0.)),30.))*smoothstep(-.03,.04,uSun.y);if(uUnder>1.5)T=vec3(1.);else if(uUnder>.5)T*=vec3(.35,.7,.8);
 float dl=dot(n,uSun),l=max(0.,dl*.85+.15)+tr*max(0.,-dl)*.8;vec3 amb=uUnder>.5&&uUnder<1.5?uFogU*3.+.03:uAmb*(.62+.38*n.y)+uAmb*.25;vec3 h=normalize(uSun-rd);float sp=pow(max(0.,dot(n,h)),mix(9.,90.,clamp(gl,0.,1.)))*gl*.55;float rim=pow(1.-max(0.,dot(n,-rd)),3.);float ao=vA*vA*.85+.15;amb*=ao;if(m<=4||m==10){vec3 ss=vec3(.55,.13,.07)*uBlood*c*smoothstep(-.35,.08,dl)*smoothstep(.45,.05,dl)*.55;l*=mix(1.,ao,.55);amb+=uSunC*T*ss/max(c,vec3(.03))*.55;}
 vec3 col=c*(uSunC*T*l*1.2+amb)+uSunC*T*sp+amb*rim*.35+(m==5?uGlowC:mix(c,uGlowC,.7))*em*1.3+extra;vec3 oc=uPort>.5?col:fog(col,rd,d);if(!(oc.r+oc.g+oc.b<1e4))oc=c;o=vec4(oc,1.);}`;
const SHV = `${P3}layout(location=3) in vec4 i0;layout(location=4) in vec4 i1;out vec2 vQ;uniform float uShR;uniform vec3 uSunD;void main(){vec2 q=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:-1.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:-1.);vQ=q;vec2 sd=uSunD.xz/max(uSunD.y,.25);float L=min(length(sd),1.7);vec2 a=L>.01?normalize(sd):vec2(1.,0.),b=vec2(-a.y,a.x),of=(a*q.x*(1.+.75*L)-a*L*.8+b*q.y)*i0.w*uShR;vec3 w=i0.xyz+vec3(of.x,0.,of.y);w.y=i1.z>-9.?i0.y+.02:i0.y;w.y+=.03;gl_Position=proj(w);}`;
const SHF = `in vec2 vQ;out vec4 o;uniform float uK;void main(){float r=dot(vQ,vQ);if(r>1.)discard;o=vec4(0.,0.,0.,(1.-r)*(1.-r)*uK);}`;

const NOMAT = new Float32Array(32);
export class SurfaceScene {
  constructor(g) { this.g = g; this.grids = new Map(); this.meshes = new Map(); }
  grid(nr, na) { const k = nr * 1000 + na; if (!this.grids.has(k)) { const idx = new Uint32Array(nr * na * 6); let c = 0; for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx[c++] = a; idx[c++] = b; idx[c++] = a + 1; idx[c++] = a + 1; idx[c++] = b; idx[c++] = b + 1; } this.grids.set(k, { vao: this.g.vao([], idx), n: idx.length }); } return this.grids.get(k); }
  /** Register a mesh with its own instance buffer */
  mesh(key, m, cap) { const { g } = this, gl = g.gl, old = this.meshes.get(key); if (old) this.drop(key); const vb = g.buffer(m.v), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, cap * 32, gl.DYNAMIC_DRAW); const S = 44, vao = g.vao([[vb, 0, 3, gl.FLOAT, false, S, 0], [vb, 1, 3, gl.FLOAT, false, S, 12], [vb, 2, 4, gl.FLOAT, false, S, 24], [vb, 5, 1, gl.FLOAT, false, S, 40], [ib, 3, 4, gl.FLOAT, false, 32, 0, 1], [ib, 4, 4, gl.FLOAT, false, 32, 16, 1]], m.i); const o = { vao, vb, ib, n: m.n, cap, count: 0, low: m.low, high: m.high, box: m.box }; this.meshes.set(key, o); return o; }
  drop(key) { const m = this.meshes.get(key); if (!m) return; const gl = this.g.gl; gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); this.meshes.delete(key); }
  clear(prefix = '') { for (const k of [...this.meshes.keys()]) if (k.startsWith(prefix)) this.drop(k); }
  instances(key, data, count) { const m = this.meshes.get(key), gl = this.g.gl; if (!m) return; if (count > 0) { gl.bindBuffer(gl.ARRAY_BUFFER, m.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 8); } m.count = count; }
  light(e) { return { uSun: e.sun, uSunC: e.sunC, uTauR: e.tauR, uTauM: e.tauM, uH: e.H, uVis: e.vis, uAlt: e.alt ?? 0.0004, uUnder: +e.under || 0, uFogU: e.fogU || [0, 0, 0], uAmb: e.amb }; }
  draw(e, cam, q) {
    const { g } = this, gl = g.gl, L = this.light(e), C = { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uRes: cam.res, uTan: cam.tan }, T = { uG: [...e.T.G, 0], uA: e.T.A, uO: e.T.O }, tm = e.time % 4000;
    g.opaque(); gl.disable(gl.DEPTH_TEST); const nd = Math.min(6, e.discs.length), D = new Float32Array(24), DC = new Float32Array(24); e.discs.slice(0, 6).forEach((s, i) => { D.set([...s.dir, s.r], i * 4); DC.set([...s.rgb, s.star ? 1 : 0], i * 4); });
    g.use(g.program('ssky', FSV, SKYF), { ...L, ...C, ...e.skyU, uAS: q.atmo, uL2E: e.l2e, uL2S: e.l2s || e.l2e, uHere: e.here, uDisc: D, uDiscC: DC, uND: nd, uTime: tm, uCloud: e.cloud, uCloudH: 3000, uCloudC: e.cloudC || [1, 1, 1], uStarK: 1.2 * lerp(1, 0.12, smooth(-0.08, 0.1, e.sun[1])), uRing: e.ring || [0, 0, 0, 0], uRingC: e.ringC || [1, 1, 1], uRingT: e.ringT || e.white, uRingMode: e.ringT ? 1 : 0, uRingSeed: e.ringSeed || 1 }); g.tri();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); const hq = q.oct > 6 ? [260, 420] : q.oct > 4 ? [170, 280] : [100, 160];
    if (!e.noGround) { const gr = this.grid(...hq); g.use(g.program('terr', TV, TF), { ...L, ...C, ...T, uN: hq, uR0: 1.6, uCurve: e.curve, uWater: 0, uOct: q.oct > 5 ? 6 : 5, uFO: q.oct > 5 ? 7 : 5, uAS: 4, uRockA: e.rockA, uRockB: e.rockB, uVeg: e.veg, uIceC: e.iceC, uBio: e.bio, uTk: e.Tk, uLapse: e.lapse, uKind: e.kind || 0, uLava: e.lava, uTime: tm, uCity: e.city || 0 }); gl.bindVertexArray(gr.vao); gl.drawElements(gl.TRIANGLES, gr.n, gl.UNSIGNED_INT, 0); }
    if (e.shadowK > 0) { g.over(); gl.depthMask(false); for (const [k, m] of this.meshes) if (m.count && m.shadow) { g.use(g.program('blob', SHV, SHF), { ...C, uShR: m.shadow, uK: e.shadowK, uSunD: e.sun }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, m.count); } gl.depthMask(true); g.opaque(); }
    for (const [k, m] of this.meshes) { if (!m.count || !m.skin || k.startsWith('port')) continue; this.paint(m, { ...L, ...C, uTime: e.time % 3000, }, 0); }
    if (e.sea) { g.over(); const gr = this.grid(90, 120); g.use(g.program('sea', TV, WF), { ...L, ...C, ...T, uN: [90, 120], uR0: 3, uCurve: e.curve, uWater: 1, uOct: 5, uAS: 4, uSeaC: e.seaC, uIceC: e.iceC, uTime: tm, uLava: e.lava, uFrozen: e.frozen ? 1 : 0, uWind: e.wind ?? 0.5 }); gl.bindVertexArray(gr.vao); gl.drawElements(gl.TRIANGLES, gr.n, gl.UNSIGNED_INT, 0); g.opaque(); }
    gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
  }
  paint(m, U, port) { const { g } = this, gl = g.gl, s = m.skin; g.use(g.program('mesh', MV, MF), { ...U, uMat: s.mats || NOMAT, uCity: s.city || 0, uAS: 3, uGait: m.gait || 6, uCA: s.A, uCB: s.B, uLeaf: s.leaf, uBark: s.bark || s.B, uPat: s.pat, uGlow: s.glow, uGlowC: s.glowC, uCover: s.cover || 0, uTri: s.tri || 0, uBlood: s.blood || 0, uPort: port }); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, m.count); }
  /** Studio shot of one body into the current target (post.hdr must be bound) */
  portrait(m, cam, time, bg = [0.02, 0.025, 0.035]) {
    const { g } = this, gl = g.gl; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); g.opaque();
    this.paint(m, { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uTime: time % 3000, uSun: [0.52, 0.62, 0.59], uSunC: [1.5, 1.42, 1.3], uTauR: [0, 0, 0], uTauM: [1, 1, 1, 0], uH: 0.01, uVis: 1e9, uAlt: 0, uUnder: 0, uFogU: [0, 0, 0], uAmb: [0.30, 0.36, 0.46] }, 1); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
  }
}
