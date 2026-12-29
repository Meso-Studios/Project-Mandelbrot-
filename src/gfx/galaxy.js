// A galaxy: stars on differentially rotating orbits bunched by a density wave, marched gas and dust, a bright nucleus.
import { FSV, HASH, NOISE, COLOR, CAM, SKY } from './glsl.js';

/** Same formulas as galaxyStar() in world.js. Keep both in step. */
export const STARS = `
uniform uint uSeed;uniform float uT,uForm,uTau,uBulge,uArms,uPitch,uArmA,uOmP,uRd,uThick,uVflat,uGas,uEll,uBar,uLife;uniform float uM0;
float imfInv(float u){float w1=.7617,w2=.2383;if(u<w1){float f=u/w1;return pow(pow(.08,-.3)+f*(pow(.5,-.3)-pow(.08,-.3)),-1./.3);}float f=(u-w1)/w2;return pow(pow(.5,-1.3)+f*(pow(150.,-1.3)-pow(.5,-1.3)),-1./1.3);}
float msLife(float m){return .95*(1593.89+2706.708*pow(m,4.)+146.6143*pow(m,5.5)+pow(m,7.))/(.0414196*m*m+.3426349*pow(m,7.))*uLife;}
float omega(float r){return uVflat/sqrt(r*r+.0036);}
vec3 starPos(uint id,out float bulge){uint a=h2(uSeed,id);uint b=pcg(a),c=pcg(b),d=pcg(c),e=pcg(d);float u1=u01(a),u2=u01(b),u3=u01(c),u4=u01(d),u5=u01(e);bulge=step(u1,uBulge);
 float th=u3*6.2831853;if(bulge>.5||uEll>.5){float r=(uEll>.5?.34:.085)*pow(u2,1.6)/(1.02-.97*pow(u2,.8))*.5;r=min(r,1.25);float z=2.*u4-1.;float s=sqrt(1.-z*z);float o=omega(r+.05)*uT*.35;vec3 p=r*vec3(s*cos(th+o),z*(uEll>.5?mix(.62,1.,u01(uSeed)):.72),s*sin(th+o));if(uBar>0.&&uEll<.5){float ph=-uOmP*uT;p.xz=mat2(cos(ph),-sin(ph),sin(ph),cos(ph))*(p.xz*vec2(1.+2.2*uBar,.75));}return p;}
 float r=-uRd*log(1.-u2*.985+1e-4)*(.55+.45*u5)*1.35;r=min(r,1.3);float g=u4*2.-1.;float z=uThick*sign(g)*pow(abs(g),2.4)*(1.+r);th+=omega(r)*uT;
 if(uArms>0.){float ph=uArms*(th-uOmP*uT)-uArms*log(max(r,.03)/.1)/tan(uPitch);th-=uArmA/uArms*sin(ph)*smoothstep(.05,.2,r);}return vec3(r*cos(th),z,r*sin(th));}
/** x mass, y age (Myr) now, z lifetime, w alive */
vec4 starLife(uint id,float bulge){uint k=h3(uSeed,id,91u);float u=u01(k);bool bright=id<1048576u;float m=imfInv(bright?1.-(1.-u)*.10:u);float L=msLife(m);float v=u01(pcg(k));float age;if(L*1.4<4000.&&bulge<.5&&uEll<.5){float cy=max(L*2.2,30.);float ph=v*cy;float n=floor((uT-uForm-ph)/cy);age=uT-uForm-ph-n*cy;float act=u01(h4(uSeed,id,uint(max(n,0.)),7u));float sf=uGas*exp(-max(0.,uT-uForm-3000.)/max(uTau,1.)*.6);if(n<0.||act>sf)age=1e9;}else{float tb=(bulge>.5||uEll>.5)?900.*v:-uTau*log(1.-v*(1.-exp(-14000./uTau)));age=uT-uForm-tb;}return vec4(m,age,L,age>=0.&&age<L*1.16?1.:0.);}
`;
const PT_VS = `${HASH}${COLOR}${STARS}uniform vec3 uRel,uR,uU,uF;uniform vec2 uProj;uniform float uGlow,uPx;out vec3 vC;out float vG;
void main(){uint id=uint(gl_VertexID);float b;vec3 p=starPos(id,b);vec4 s=starLife(id,b);float m=s.x,f=s.y/s.z;vec3 v=p-uRel;float z=dot(v,uF);gl_Position=vec4(vec2(dot(v,uR),dot(v,uU))*uProj,0.,z);
 float T=5772.*pow(m,.55)*(m>20.?pow(m/20.,-.25):1.),L=m<.43?.23*pow(m,2.3):m<2.?pow(m,4.):m<20.?1.4*pow(m,3.5):3500.*m*.7;if(f>1.){float q=(f-1.)/.16;T=m>8.?mix(18000.,3700.,smoothstep(0.,.4,q)):mix(5000.,3400.,q);L*=1.+min(60.,500./max(m*m,.2))*q;}
 float sn=(m>8.&&s.y>s.z*1.12&&s.y<s.z*1.12+max(.3,s.z*.02))?1.:0.;if(sn>.5){s.w=1.;T=9000.;L=6e6;}
 float l=pow(L,.42)*s.w;float px=uPx/max(z,.004);float sz=(.5+.55*pow(L,.16))*px;float dim=sz<1.2?sz*sz/1.44:1.;gl_PointSize=clamp(sz,1.2,64.);vC=blackbody(T)*l*uGlow*dim*(b>.5?.8:1.);if(m>6.&&f<.4&&b<.5)vC+=vec3(.9,.16,.3)*uGlow*l*.25*dim;vG=sz;if(s.w<.5||z<.0005)gl_Position=vec4(2.,2.,2.,1.);}`;
const PT_FS = `in vec3 vC;in float vG;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float k=vG>6.?exp(-r*9.)*2.+.16*(1.-r)*(1.-r)+.25*exp(-abs(p.x*p.y)*220.)*(1.-r)*step(14.,vG):exp(-r*2.6)*(1.-r);o=vec4(vC*k,0.);}`;
const GAS = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${COLOR}${CAM}${SKY}
uniform float uRd,uThick,uArms,uPitch,uArmA,uOmP,uT,uGas,uBulge,uEll,uBar,uDust,uAgn,uTime,uSkyMul;uniform int uSteps;uniform vec3 uYoung,uOld;uniform uint uSeed;
void main(){vec3 rd=rayDir(vUv),ro=uCam;vec3 c=sky(rd)*uSkyMul;float H=max(uThick*5.,.05);vec3 col=vec3(0.),tr=vec3(1.);
 float tb=-dot(ro,rd);vec3 pc=ro+rd*max(tb,0.);float rb=length(pc*vec3(1.,uEll>.5?1.1:1.35,1.));
 float glow=uEll>.5?.030/(rb*rb*3.+.004)*exp(-rb*2.4):uBulge*.020/(rb*rb*9.+.003)*exp(-rb*5.);
 if(uEll<.5&&uGas>.002){float t0=(-H-ro.y)/rd.y,t1=(H-ro.y)/rd.y;if(t0>t1){float s=t0;t0=t1;t1=s;}t0=max(t0,0.);float R=1.35;float b=dot(ro,rd),cc=dot(ro,ro)-R*R,h=b*b-cc;if(h>0.&&t1>t0){h=sqrt(h);t0=max(t0,-b-h);t1=min(t1,-b+h);if(t1>t0){
  float dt=(t1-t0)/float(uSteps);dt=min(dt,.12);float t=t0+dt*ign(gl_FragCoord.xy+fract(uTime)*7.);bool mid=false;
  for(int i=0;i<uSteps;i++){vec3 p=ro+rd*t;float r=length(p.xz);float th=atan(p.z,p.x);
   float ph=uArms*(th-uOmP*uT)-uArms*log(max(r,.03)/.1)/tan(uPitch);float arm=uArms>0.?pow(.5+.5*cos(ph),2.2):.45;float lane=uArms>0.?pow(.5+.5*cos(ph+.85),9.):.3;
   float a=-uOmP*uT;vec3 q=vec3(cos(a)*p.x-sin(a)*p.z,p.y*2.5,sin(a)*p.x+cos(a)*p.z);q+=vec3(float(uSeed&255u));float n=fbm(q*9.,4),n2=ridge(q*16.,3);
   float base=exp(-r/uRd)*smoothstep(1.3,.9,r)*smoothstep(.0,.13,r+.02);float zz=p.y/(uThick*(1.+r));float dz=1./(cosh(zz*1.5)*cosh(zz*1.5));float dd=exp(-pow(p.y/(uThick*.45),2.));
   float g=base*dz*(.18+1.7*arm*smoothstep(.06,.25,r))*(.35+1.3*n)*uGas;float du=uDust*dd*base*(lane*1.7+.35*arm)*smoothstep(.36,.8,n2+.25*n)*smoothstep(.04,.2,r)*26.;
   float hii=smoothstep(.62,.86,n)*arm;vec3 e=mix(uOld*.9,uYoung,clamp(arm*1.1,0.,1.))*g*13.+vec3(1.,.20,.36)*hii*g*22.;
   vec3 ex=exp(-du*dt*vec3(.75,1.,1.4)*9.);if(!mid&&(t>tb||i==uSteps-1)){col+=tr*uOld*glow;mid=true;}col+=tr*e*dt*2.2;tr*=ex;t+=dt;if(t>t1)break;}
  if(!mid)col+=tr*uOld*glow;}else col+=uOld*glow;}else col+=uOld*glow;}else col+=uOld*glow;
 float dn=length(pc);col+=vec3(.7,.85,1.)*uAgn*(.00002/(dn*dn+1e-6))*tr;if(uAgn>.15){float j=length(cross(ro,rd));vec3 ax=vec3(.12,1.,.07);float jd=abs(dot(normalize(ax),normalize(cross(rd,ax))));vec3 nr=cross(rd,normalize(ax));float dist=abs(dot(ro,normalize(nr)));float s=dot(cross(ro,normalize(ax)),nr)/dot(nr,nr);float al=dot(ro+rd*max(0.,tb),normalize(ax));col+=vec3(.45,.6,1.)*uAgn*exp(-dist*dist/(.00006+.0006*al*al))*exp(-abs(al)*1.4)*.7;}
 o=vec4(c*tr+col,1.);}`;
export class GalaxyScene {
  constructor(g) { this.g = g; this.vao = g.vao0; }
  uniforms(G, tMyr) { return { uSeed: G.seed, uT: tMyr, uForm: G.formMyr, uTau: G.tau, uBulge: G.bulge, uArms: G.arms, uPitch: G.pitch, uArmA: G.armA, uOmP: G.omP, uRd: G.rd, uThick: G.thick, uVflat: G.vflat, uGas: G.gasNow, uEll: G.ell ? 1 : 0, uBar: G.bar, uLife: G.lifeK, uM0: 1 }; }
  draw({ G, t, cam, q, time, sky }) {
    const { g } = this, gl = g.gl, U = this.uniforms(G, t), age = Math.max(0, t - G.formMyr), on = Math.min(1, age / 300);
    g.opaque(); gl.disable(gl.DEPTH_TEST);
    g.use(g.program('gas', FSV, GAS), { ...U, uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uDust: G.dust, uAgn: G.agnNow, uTime: time, uSteps: q.vol, uYoung: G.young, uOld: G.oldRGB.map((v) => v * on * G.lightNow), uSkySeed: G.seed, uGalB: 0, uGalN: [0, 1, 0], uGalC: [1, 0, 0], uSkyStars: 0.25, uSkyMul: 0.7 }); g.tri();
    g.add(); g.use(g.program('gstars', PT_VS, PT_FS), { ...U, uRel: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uProj: cam.proj, uGlow: 0.075 * Math.sqrt(180000 / q.stars) * on, uPx: 0.0021 * cam.res[1] / cam.tan }); gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, q.stars); g.opaque();
  }
}
