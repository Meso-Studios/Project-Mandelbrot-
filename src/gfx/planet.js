// Planets and stars seen from space. Terrain is baked from drifting plates, craters or a library relief; climate bands,
// air chemistry, clouds, seas, life and cities all come in as numbers from the simulation.
import { FSV, HASH, NOISE, GRAD, COLOR, CAM, SKY } from './glsl.js';

const BAKE = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${GRAD}
uniform vec4 uP[16];uniform vec4 uQ[16];uniform int uN,uOct;uniform float uT,uMode,uRelief,uCrater,uLand,uAge;uniform uint uSeed;uniform sampler2D uBase;
vec3 rot(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
float crater(vec3 d,float s,float dens){vec3 p=d*s;vec3 i=floor(p);float h=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 c=ivec3(i)+ivec3(x,y,z);vec3 r=hv(c+ivec3(int(uSeed&511u)));if(r.x*1.37-floor(r.x*1.37)>dens)continue;vec3 q=normalize(vec3(c)+r);float R=(.18+.42*r.z*r.z)/s;float e=length(d-q)/R;if(e<2.2){float bowl=e<1.?mix(-1.,.25,e*e*e):.25*exp(-(e-1.)*3.2);if(r.z>.8&&e<.25)bowl+=.5*(1.-e*4.);h+=bowl*R*30.;}}return h;}
void main(){float lon=(vUv.x*2.-1.)*3.14159265,lat=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(lat)*cos(lon),sin(lat),-cos(lat)*sin(lon));float h=0.,hot=0.,mt=0.;vec3 s0=vec3(float(uSeed&1023u),float((uSeed>>10)&1023u),float(uSeed>>20))*.37;
 if(uMode>1.5){h=300.*sinh(clamp(texture(uBase,vUv).r,-4.2,4.2))/1000.;float k=smoothstep(.02,.5,abs(h));h+=(fbm(d*42.+s0,uOct)-.5)*.35*k*(1.+max(h,0.)*.5);mt=smoothstep(1.5,4.,h);}
 else if(uMode>.5){vec3 w=d+.34*(vec3(gfb(d*2.6+s0,4),gfb(d*2.6+s0+9.,4),gfb(d*2.6+s0+21.,4))-.5);w=normalize(w);
  float b1=-9.,b2=-9.;int i1=0,i2=0;vec3 c1,c2;for(int i=0;i<uN;i++){vec3 c=rot(uP[i].xyz,uQ[i].xyz,uQ[i].w*uT);float v=dot(c,w)+uP[i].w*.12;if(v>b1){b2=b1;i2=i1;c2=c1;b1=v;i1=i;c1=c;}else if(v>b2){b2=v;i2=i;c2=c;}}
  vec3 q=rot(d,uQ[i1].xyz,-uQ[i1].w*uT);float cont=gfb(q*1.9+s0+float(i1)*3.7,8)+uP[i1].w*.12;float k=smoothstep(uLand-.035,uLand+.045,cont);
  vec3 q2=rot(d,uQ[i2].xyz,-uQ[i2].w*uT);float k2=smoothstep(uLand-.035,uLand+.045,gfb(q2*1.9+s0+float(i2)*3.7,6)+uP[i2].w*.12);
  float e=(b1-b2);vec3 vr=cross(uQ[i1].xyz,d)*uQ[i1].w-cross(uQ[i2].xyz,d)*uQ[i2].w;float conv=dot(vr,normalize(c2-c1))*26.;float near=exp(-e*22.),wide=exp(-e*9.);
  h=mix(-4.2+.9*fbm(q*4.+s0,4),.35+1.1*(fbm(q*3.3+s0+5.,6)-.35),k);h+=max(conv,0.)*k*(wide*2.8+near*2.2)*(.35+1.1*ridge(q*7.+s0,uOct));h+=max(conv,0.)*(1.-k)*(near*(k2>.5?-2.6:2.2)*(.6+vn(q*20.)));h+=max(-conv,0.)*(mix(1.9,-.9,k)*near);
  mt=clamp(max(conv,0.)*wide*k*2.,0.,1.);hot=clamp((abs(conv)+.15)*near*1.3,0.,1.)+smoothstep(.83,.9,vn(d*6.+s0+3.))*.4;float chain=smoothstep(.72,.8,vn(d*13.+s0*1.3));h+=chain*(1.-k)*1.6*vn(d*30.);h+=(ridge(q*18.+s0,max(3,uOct-2))-.4)*(.18+1.3*mt);h*=uRelief;}
 else{float b=gfb(d*1.9+s0,7),b2=ridge(d*4.+s0,uOct);h=(b-.5)*9.+b2*1.6;float sh=smoothstep(.76,.95,vn(d*2.6+s0+40.));h+=sh*7.;hot=sh+smoothstep(.55,.9,b2)*.5;h*=uRelief*.6;}
 if(uCrater>.01){float c=crater(d,3.,.35*uCrater)+crater(d,7.,.6*uCrater)*.9+crater(d,17.,.75*uCrater)*.8+crater(d,41.,.8*uCrater)*.7;if(uOct>5)c+=crater(d,97.,.8*uCrater)*.6;h+=c*uCrater*uRelief;}
 o=vec4(h,hot,mt,1.);}`;
export const ATMO = `
uniform vec3 uSun,uSunC,uTauR;uniform vec4 uTauM;uniform float uH;uniform int uAS;
float chap(float c){c=clamp(c,-.05,1.);return 1./(c+.15*pow(93.885-degrees(acos(c)),-1.253));}
vec4 atmo(vec3 ro,vec3 rd,float t0,float t1,out vec3 trans){vec3 sum=vec3(0.),od=vec3(0.);float Rt=1.+uH*6.;float b=dot(ro,rd),c=dot(ro,ro)-Rt*Rt,h=b*b-c;trans=vec3(1.);if(h<0.||uTauR.b+uTauM.w<1e-4)return vec4(0.);h=sqrt(h);t0=max(t0,-b-h);t1=min(t1,-b+h);if(t1<=t0)return vec4(0.);
 float dt=(t1-t0)/float(uAS),mu=dot(rd,uSun),pr=.0597*(1.+mu*mu),g=.76,pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));vec3 bR=uTauR/uH,bM=uTauM.xyz*uTauM.w/uH;
 for(int i=0;i<uAS;i++){vec3 p=ro+rd*(t0+dt*(float(i)+.5));float r=length(p),d=exp(-(r-1.)/uH);vec3 dd=(bR+bM*1.1)*d*dt;vec3 up=p/r;float cs=dot(up,uSun);float sh=smoothstep(-.02,.05,cs+.45*sqrt(max(0.,1.-1./(r*r))));vec3 ods=(uTauR+uTauM.xyz*uTauM.w*1.1)*d*chap(cs);vec3 T=exp(-(od+dd*.5)-ods);sum+=T*sh*(bR*pr+uTauM.xyz*uTauM.w/uH*pm*.9)*d*dt;od+=dd;}
 trans=exp(-od);return vec4(sum*uSunC*9.5,1.);}
`;
export const RING = `
uniform vec4 uRing;uniform vec3 uRingC;uniform sampler2D uRingT;uniform float uRingMode;uniform uint uRingSeed;
vec2 ringAt(float r){if(r<uRing.x||r>uRing.y||uRing.z<=0.)return vec2(0.);float f=(r-uRing.x)/(uRing.y-uRing.x);if(uRingMode>.5)return texture(uRingT,vec2(f,.5)).rg;float s=float(uRingSeed&255u);float n=.6*vn(vec3(r*9.,s,0.))+.3*vn(vec3(r*38.,s,2.))+.25*vn(vec3(r*140.,s,4.));float gap=smoothstep(.03,.06,abs(f-.3-.4*u01(uRingSeed)))*smoothstep(.0,.03,f)*smoothstep(1.,.97,f);return vec2(clamp((1.-exp(-uRing.z*(.3+3.*n*n)))*gap,0.,1.),.55+.6*n);}
vec4 ring(vec3 ro,vec3 rd,float tHit,vec3 sun,vec3 sunC){if(uRing.z<=0.||abs(rd.y)<1e-5)return vec4(0.);float t=-ro.y/rd.y;if(t<0.||t>tHit)return vec4(0.);vec3 p=ro+rd*t;float r=length(p);vec2 q=ringAt(r);if(q.x<.002)return vec4(0.);float b=dot(p,sun),h=b*b-(dot(p,p)-1.);float sh=(b<0.&&h>0.)?1.-smoothstep(0.,.02,h):1.;float same=step(0.,ro.y*sun.y);float l=mix(.25,1.,same)*(.35+.65*abs(sun.y))+.35*pow(max(0.,dot(rd,sun)),8.);return vec4(uRingC*q.y*sunC*sh*l*.55,1.)*q.x;}
float ringShadow(vec3 p,vec3 sun){if(uRing.z<=0.||p.y*sun.y>=0.)return 1.;float t=-p.y/sun.y;return 1.-.85*ringAt(length(p+sun*t)).x;}
`;
const HEAD = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${GRAD}${COLOR}${CAM}${ATMO}${RING}
uniform mat3 uSpin;uniform float uTime;uniform uint uSeed;uniform float uPix;
bool hit(vec3 ro,vec3 rd,float R,out float t){float b=dot(ro,rd),c=dot(ro,ro)-R*R,h=b*b-c;if(h<0.)return false;h=sqrt(h);t=-b-h;if(t<0.)t=-b+h;return t>0.&&(c>0.||h>0.);}
vec2 eq(vec3 d){return vec2(atan(-d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);}
`;
const ROCK = `${HEAD}
uniform sampler2D uHgt,uBand;uniform float uSea,uOcean,uLapse,uBio,uCloud,uCity,uLava,uIceA,uKelv,uDet,uGeo,uSat;uniform vec3 uRockA,uRockB,uVeg,uSeaC,uIceC,uCloudC;uniform vec4 uOre,uHitD;uniform int uCO,uOct;
float hraw(vec3 d){return textureLod(uHgt,eq(d),0.).r;}
float hgt(vec3 d,float lod){float h=textureLod(uHgt,eq(d),0.).r;if(uDet>0.){float a=.16*(.35+clamp(abs(h-uSea)*.4,0.,1.4));float f=260.;for(int i=0;i<uOct;i++){if(1./f<lod*.6)break;h+=a*(vn(d*f+3.)-.5);a*=.52;f*=2.1;}}return h;}
float clouds(vec3 d,float t){if(uCloud<.01)return 0.;float la=asin(d.y);float w=t*.012+.30*cos(la*3.)*sin(t*.006+la);vec3 q=vec3(cos(w)*d.x-sin(w)*d.z,d.y,sin(w)*d.x+cos(w)*d.z);
 for(int i=0;i<3;i++){vec3 c=normalize(hv(ivec3(i,int(uSeed&255u),7))-.5);c.y=.22+.35*c.y*sign(c.y);c.y*=i==1?-1.:1.;c=normalize(c);float a=dot(q,c);float s=smoothstep(.972,1.,a);float g=s*2.6*(c.y>0.?1.:-1.);q=q*cos(g)+cross(c,q)*sin(g)+c*dot(c,q)*(1.-cos(g));}
 float ab=abs(la),dry=uCloud<.9?1.:0.;vec3 x=q*vec3(1.8,2.7,1.8)+float(uSeed&63u);vec3 wv=vec3(fbm(x*1.2,3),fbm(x*1.2+19.,3),fbm(x*1.2+41.,3))-.5;x+=wv*vec3(2.1,1.1,2.1);float big=gfb(x,3),mid=fbm(x*3.3+wv*3.,uCO),wisp=ridge(x*vec3(5.,12.,5.)+wv*9.,max(2,uCO-1));
 float belt=.10*exp(-ab*ab*34.)-.11*exp(-pow((ab-.43)/.19,2.))+.07*exp(-pow((ab-.98)/.27,2.));float n=big*.60+mid*.40+belt*dry,th=.5+(.52-uCloud)*.36;float s=smoothstep(th-.035,th+.15,n);s*=mix(.42+1.05*wisp,1.,s*.62);return clamp(s*1.08+.10*smoothstep(th-.12,th,n)*wisp,0.,1.);}
void main(){vec3 ro=uCam,rd=rayDir(vUv);float t,tR=1e9;vec3 col=vec3(0.),T;float al=0.;bool H=hit(ro,rd,1.,t);vec3 sun=uSun;
 if(H){vec3 p=ro+rd*t,n=normalize(p);vec3 d=n*uSpin;float lod=max(uPix*t/max(.08,abs(dot(rd,n))),2e-5);float h=hgt(d,lod);vec3 tx=normalize(cross(abs(d.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.),d)),ty=cross(d,tx);float e=max(lod*1.2,3.0/float(textureSize(uHgt,0).x));float hx=hgt(normalize(d+tx*e),lod),hy=hgt(normalize(d+ty*e),lod);
  float sea=uSea;bool wet=uOcean>.002&&h<sea;float la=abs(d.y);float Tk=texture(uBand,vec2(d.y*.5+.5,.5)).r/uKelv-(wet?0.:max(0.,h-sea)*uLapse);float jitter=(fbm(d*11.,4)-.5);
  vec3 g=(tx*(hx-h)+ty*(hy-h))/e*.018*uGeo;g*=1.35;vec3 nn=normalize(d-(wet?vec3(0.):g));vec3 sl=sun*uSpin;float dayv=dot(d,sl);float ndl=max(0.,dot(nn,sl))*smoothstep(-.06,.08,dayv);
  float moist;{float dry=exp(-pow((la-.42)/.17,2.)),wetb=exp(-la*la*22.)+.65*exp(-pow((la-.76)/.2,2.));float coast=0.;for(int i=0;i<4;i++){float a=float(i)*1.57;coast+=step(textureLod(uHgt,eq(normalize(d+(tx*cos(a)+ty*sin(a))*.13)),0.).r,sea);}moist=clamp(.38+.55*wetb-.55*dry+.16*coast-.18+jitter*.9,0.,1.)*min(1.,uOcean*5.);}
  vec3 base=mix(uRockA,uRockB,clamp(fbm(d*5.+float(uSeed&31u),5)*1.5-.25+(h-sea)*.045,0.,1.));base*=.66+.62*fbm(d*37.,4);{float er=ridge(d*24.+float(uSeed&15u),4);base*=1.-.30*smoothstep(.42,.08,er)*smoothstep(-.2,1.4,h-sea);}float slope=clamp(length(g)*2.2,0.,1.);
  float veg=0.;if(uBio>.001){veg=uBio*smoothstep(.22,.55,moist)*smoothstep(268.,281.,Tk)*smoothstep(327.,309.,Tk)*(1.-slope*.55);vec3 vc=mix(uVeg*vec3(1.35,1.15,.8),uVeg*.62,smoothstep(.35,.85,moist))*(.75+.5*fbm(d*60.,3));base=mix(base,vc,clamp(veg*1.25,0.,.96));}
  float ice=smoothstep(266.,259.,Tk+jitter*14.)*uIceA;vec3 c;float spec=0.;vec3 hv_=normalize(sl-rd*uSpin);
  if(wet){float dep=sea-h;vec3 wc=mix(uSeaC*2.+vec3(.0,.035,.03),uSeaC*.62,1.-exp(-dep*1.7));wc=mix(wc,base*.6,exp(-dep*14.)*.7);c=wc;vec3 wn=normalize(d+(vec3(vn(d*900.+uTime),vn(d*900.+9.),vn(d*900.+uTime+20.))-.5)*.02*smoothstep(.02,.0005,lod));float rough=fbm(d*16.,3);spec=pow(max(0.,dot(wn,hv_)),420.)*1.4+pow(max(0.,dot(wn,hv_)),mix(28.,90.,rough))*.13;c*=.86+.28*fbm(d*7.+4.,4);float si=smoothstep(264.,256.,Tk+jitter*16.)*uIceA;c=mix(c,uIceC*.86,si);spec*=1.-si;ndl=max(0.,dayv)*smoothstep(-.06,.08,dayv);}
  else c=mix(base,uIceC,ice);
  if(uOre.w>.5){vec3 s=vec3(uOre.x*1.7,uOre.x*.31,uOre.x*2.9);float v=ridge(d*4.+s,5)*fbm(d*2.+s,3)*2.1;float m=smoothstep(.42,.95,v+uOre.y*.25)*(wet?.45:1.);c=mix(vec3(dot(c,vec3(.33)))*.42,hsl(uOre.z,.95,.55),m);}
  float rs=ringShadow(n,sun);float cl=clouds(d,uTime),cs=cl>0.||uCloud>.01?clouds(normalize(d+(sl-d*dayv)*.012),uTime):0.;
  vec3 odv=exp(-(uTauR+uTauM.xyz*uTauM.w*.35)*min(chap(max(dayv,0.)),30.));vec3 lit=uSunC*ndl*odv*(1.-.72*cs)*rs;vec3 amb=uSunC*(uTauR*.55+.0025)*smoothstep(-.18,.3,dayv)*(1.-.4*cl);
  col=c*(lit+amb)*1.15+spec*lit*(1.-cs);
  if(uLava>0.){float r=texture(uHgt,eq(d)).g;float cr=smoothstep(.52,.72,ridge(d*7.+float(uSeed&63u)+uTime*.002,5));float m=clamp(uLava*(cr*.9+r*.8),0.,1.);float Tl=1100.+900.*m;col=mix(col,blackbody(Tl)*m*2.6,smoothstep(.12,.5,m));}
  if(uCity>.001&&!wet){vec2 ec=eq(d);vec3 q=d*70.;float c1=smoothstep(.62,.86,fbm(q,4))*smoothstep(.45,.62,fbm(d*9.+4.,4)),c2=step(.55,hf(d*1100.))*step(.3,vn(d*300.));float m=c1*(.35+c2*1.2)*smoothstep(1.7,.2,h-sea)*smoothstep(258.,275.,Tk)*smoothstep(.0,.35,uCity);float gr=smoothstep(.965,.995,max(1.-abs(fract(q.x*2.+vn(q)*.8)-.5)*2.*.9,1.-abs(fract(q.z*2.+vn(q+5.)*.8)-.5)*1.8))*.35*uCity;col+=vec3(1.,.72,.36)*(m*1.9+gr*c1)*smoothstep(.06,-.12,dayv)*(1.-cl*.8);if(uCity>.8)col=mix(col,vec3(.30,.32,.35)*lit+vec3(1.,.8,.5)*.22*smoothstep(.1,-.1,dayv),clamp((uCity-.8)*3.,0.,.8)*c1);}
  if(uHitD.w>0.){float a=acos(clamp(dot(d,uHitD.xyz),-1.,1.));float f=uHitD.w;float rr=f*1.6;col+=vec3(1.,.5,.16)*(exp(-pow((a-rr)*18.,2.))*2.5*(1.-f)+exp(-a*a*160.)*10.*exp(-f*5.));col=mix(col,vec3(.12,.09,.07)*uSunC*max(0.,dayv),smoothstep(rr,rr*.2,a)*.6*(1.-f));}
  vec3 cc=uCloudC*(uSunC*max(0.,dayv+.04)*mix(vec3(1.),odv,.7)*rs*(.50+.62*smoothstep(0.,.55,cl-cs+.3))*(.82+.24*cl)+amb*1.8);col=mix(col,cc,cl*.94);tR=t;al=1.;
  if(uSat<1.)col=mix(vec3(dot(col,vec3(.3,.6,.1))),col,uSat);}
 vec4 at=atmo(ro,rd,0.,H?t:1e9,T);col=col*T+at.rgb;float cover=H?1.:1.-dot(T,vec3(.333));vec4 rg=ring(ro,rd,H?t:1e9,sun,uSunC);bool front=rg.a>0.;col=rg.rgb+col*(1.-rg.a);cover=rg.a+cover*(1.-rg.a);o=vec4(col,cover);}`;
const GASP = `${HEAD}
uniform sampler2D uBands;uniform vec4 uSpot[12];uniform vec4 uSpotC[12];uniform int uNS,uOct;uniform float uTurb,uHaze,uGlowT,uPoly,uFlow;
vec3 band(float y){return texture(uBands,vec2(.5,clamp(y,.004,.996))).rgb;}
void main(){vec3 ro=uCam,rd=rayDir(vUv);float t;vec3 col=vec3(0.),T;bool H=hit(ro,rd,1.,t);
 if(H){vec3 p=ro+rd*t,n=normalize(p),d=n*uSpin;float la=asin(clamp(d.y,-1.,1.)),lo=atan(-d.z,d.x);float y=la/3.14159265+.5;float jet=(texture(uBands,vec2(.5,y)).a-.5)*uFlow;float a=uTime*jet*.6;vec3 q=vec3(cos(a)*d.x-sin(a)*d.z,d.y,sin(a)*d.x+cos(a)*d.z);
  float sh=abs(texture(uBands,vec2(.5,y+.012)).a-texture(uBands,vec2(.5,y-.012)).a)*2.5;
  vec3 w=q*vec3(5.,16.,5.);float s0=float(uSeed&127u);vec3 k=vec3(fbm(w+s0,4),fbm(w+s0+17.,4),fbm(w*1.9+s0+31.,uOct))-.5;vec3 w2=q*vec3(11.,40.,11.)+k*5.;float f=fbm(w2+s0,uOct)-.5,f2=ridge(q*vec3(26.,85.,26.)+k*9.,max(3,uOct-2))-.45;
  float amp=uTurb*(.010+.030*clamp(sh,0.,1.));float yy=y+(k.x*1.6+f*.7)*amp;
  if(uPoly>2.5&&la>1.0){float r=1.5708-la;float hex=cos(3.14159/uPoly)/cos(mod(lo,6.2831853/uPoly)-3.14159/uPoly);yy=mix(yy,1.-(r/hex)*.3183*.97,smoothstep(.75,.35,abs(r-.21)*3.));}
  vec3 c=band(yy);vec3 spin=vec3(0.);
  for(int i=0;i<uNS;i++){vec4 s=uSpot[i];float dx=lo-s.y;dx-=6.2831853*floor(dx/6.2831853+.5);vec2 e=vec2(dx*cos(s.x),(la-s.x)/uSpotC[i].w)/s.z;float r=length(e);if(r<1.9){float an=atan(e.y,e.x)+3.2*exp(-r*1.4)-uTime*.12;float sw=fbm(vec3(cos(an)*r*2.6,sin(an)*r*2.6,float(i)+r*3.),5);float m=smoothstep(1.08,.72,r+.16*(sw-.5));vec3 sc=uSpotC[i].rgb*(.72+.6*sw);c=mix(c,band(yy)*1.22,smoothstep(1.55,1.05,r)*smoothstep(.85,1.1,r)*.6);c=mix(c,sc,m);}}
  c*=1.+uTurb*(f*.55+f2*.32)*(.5+clamp(sh,0.,1.));vec3 sl=uSun;float dv=dot(n,sl);float mu=max(.02,-dot(rd,n));float l=pow(max(0.,dv),.85)*smoothstep(-.06,.12,dv);
  col=c*uSunC*l*(.55+.45*pow(mu,.45))*ringShadow(n,sl)*1.05;col=mix(col,vec3(dot(col,vec3(.33)))*uTauM.xyz*1.1,uHaze*pow(1.-mu,2.));if(uGlowT>900.){float g=.35+.9*f+.5*f2;col+=blackbody(uGlowT+500.*g)*pow(uGlowT/2200.,4.)*(.35+max(0.,g))*(1.-.5*clamp(dv,0.,1.));}
  vec3 lq=d*26.,lc=floor(lq);float lh=hf(lc+floor(uTime*4.)*vec3(3.,5.,7.)),lt=step(.9965,lh)*exp(-dot(fract(lq)-.5,fract(lq)-.5)*22.)*(.4+1.2*fbm(d*60.,3))*smoothstep(0.,-.2,dv);col+=vec3(.6,.7,1.)*lt*.5*uTurb;}
 vec4 at=atmo(ro,rd,0.,H?t:1e9,T);col=col*T+at.rgb*.8;float cover=H?1.:1.-dot(T,vec3(.333));vec4 rg=ring(ro,rd,H?t:1e9,uSun,uSunC);col=rg.rgb+col*(1.-rg.a);cover=rg.a+cover*(1.-rg.a);o=vec4(col,cover);}`;
const STAR = `in vec2 vUv;out vec4 o;${HASH}${NOISE}${COLOR}${CAM}
uniform float uTk,uTime,uSpots,uRot,uAct,uLumi,uR0,uNeb,uDyson;uniform uint uSeed;
void main(){vec3 ro=uCam,rd=rayDir(vUv);float b=dot(ro,rd),c=dot(ro,ro)-1.,h=b*b-c;vec3 col=vec3(0.);float a=0.;vec3 bb=blackbody(uTk);float t=uTime;float dmin=sqrt(max(0.,dot(ro,ro)-b*b));
 if(h>0.&&-b-sqrt(h)>0.){vec3 n=normalize(ro+rd*(-b-sqrt(h)));float mu=-dot(rd,n);float w=t*uRot;vec3 d=vec3(cos(w)*n.x-sin(w)*n.z,n.y,sin(w)*n.x+cos(w)*n.z);float g=fbm(d*26.+vec3(0.,t*.12,0.),4),g2=ridge(d*9.+t*.03,5);float sp=smoothstep(.70,.80,fbm(d*4.+float(uSeed&63u)+t*.004,4))*uSpots*smoothstep(.75,.3,abs(d.y));float Tl=uTk*(1.+.10*(g-.5)+.05*(g2-.4)-.28*sp);float ld=.35+.65*pow(max(mu,0.),.55);col=blackbody(Tl)*pow(Tl/uTk,4.)*ld*uLumi*mix(vec3(1.),vec3(1.,.82,.62),pow(1.-max(mu,0.),1.5));if(uDyson>.01){vec3 q=d*14.;float pan=smoothstep(.04,.09,abs(fract(q.x+q.y)-.5))*smoothstep(.04,.09,abs(fract(q.y-q.z)-.5));float cov=step(hf(q),uDyson);col*=1.-cov*pan*.97;}a=1.;}
 float e=max(dmin-1.,0.);if(b<0.||c<0.){vec3 p=normalize(ro-rd*b);float ry=fbm(vec3(p*3.5+vec3(0.,0.,t*.05)),5);float cor=exp(-e*3.4)*(.22+.6*ry)+.055/(1.+e*e*7.);float arc=smoothstep(.62,.86,ridge(p*6.+vec3(t*.02),4))*exp(-e*13.)*uAct;col+=(1.-a)*(bb*cor*uLumi*.32+mix(bb,vec3(1.,.28,.12),.7)*arc*1.6);
 if(uNeb>.01){float s=dmin/9.;float sh=exp(-pow((s-.55-.2*fbm(p*2.5,4))*6.,2.))*(.4+fbm(p*7.+s*3.,5));col+=uNeb*(vec3(.15,.75,.65)*sh+vec3(.9,.22,.25)*exp(-pow((s-.85)*7.,2.))*fbm(p*5.,5))*.55;}}
 o=vec4(col*smoothstep(11.5,9.,dmin),a);}`;
export class PlanetGfx {
  constructor(g) { this.g = g; this.bakes = new Map(); this.white = g.texture(1, 1, { f: 'rgba8', data: new Uint8Array([255, 255, 255, 255]) }); }
  /** Bake (or re-bake, when plates have moved) a height map. Returns {tex, sea} */
  bake(key, L, q, tMyr) {
    let B = this.bakes.get(key); const { g } = this, gl = g.gl, W = q.height, step = L.mode === 1 ? Math.round(tMyr / L.stepMyr) : 0;
    if (B && B.W === W && B.step === step && B.ver === (L.ver || 0)) { B.used = performance.now(); return B; }
    if (!B || B.W !== W) { if (B) g.free(B.t); B = { W, t: g.target(W, W / 2, { f: 'rgba16f', wrapS: 'repeat' }) }; this.bakes.set(key, B); }
    if (this.bakes.size > 24) { let o = null, k0; for (const [k, b] of this.bakes) if (b !== B && (!o || (b.used || 0) < (o.used || 0))) { o = b; k0 = k; } g.free(o.t); this.bakes.delete(k0); }
    g.bind(B.t); g.opaque(); gl.disable(gl.DEPTH_TEST); g.use(g.program('bake', FSV, BAKE), { uP: L.P, uQ: L.Q, uN: L.n, uOct: q.oct, uT: step * L.stepMyr, uMode: L.mode, uRelief: L.relief, uCrater: L.crater, uLand: L.land, uSeed: L.seed, uBase: L.base || this.white }); g.tri();
    // Sea level: the height below which the required share of the globe lies
    const w = 128, hh = 64, s = this.small || (this.small = g.target(w, hh, { f: 'rgba32f', linear: false })); g.bind(s); g.use(g.program('copy', FSV, 'in vec2 vUv;uniform sampler2D uT;out vec4 o;void main(){o=texture(uT,vUv);}'), { uT: B.t }); g.tri();
    const px = new Float32Array(w * hh * 4); gl.readPixels(0, 0, w, hh, gl.RGBA, gl.FLOAT, px); B.grid = new Float32Array(w * hh); for (let i = 0; i < w * hh; i++) B.grid[i] = px[i * 4]; B.step = step; B.ver = L.ver || 0; B.used = performance.now(); B.sorted = null; B.fixed = L.mode === 2; return B;
  }
  seaLevel(B, ocean) {
    if (B.fixed) return 0; if (ocean <= 0.002) return -99; if (ocean >= 0.995) return 99;
    if (!B.sorted) { const v = []; for (let y = 0; y < 64; y++) { const c = Math.cos((y + 0.5 - 32) / 64 * Math.PI); for (let x = 0; x < 128; x++) v.push([B.grid[y * 128 + x], c]); } v.sort((a, b) => a[0] - b[0]); let s = 0; for (const q of v) { s += q[1]; q[2] = s; } B.sorted = v; }
    const v = B.sorted, tot = v[v.length - 1][2] * ocean; let lo = 0, hi = v.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m][2] < tot) lo = m + 1; else hi = m; } return v[lo][0];
  }
  bands(key, arr) { this._b = this._b || new Map(); let t = this._b.get(key); const gl = this.g.gl; if (!t) { t = this.g.texture(arr.length, 1, { f: 'r32f', data: Float32Array.from(arr) }); this._b.set(key, t); if (this._b.size > 60) { const k = this._b.keys().next().value; this.g.free(this._b.get(k)); this._b.delete(k); } } else { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, arr.length, 1, gl.RED, gl.FLOAT, Float32Array.from(arr)); } return t; }
  common(v, cam) { return { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uPix: 2 * cam.tan / cam.res[1], uSpin: v.spin, uTime: v.time, uSeed: v.seed, uSun: v.sun, uSunC: v.sunC, uTauR: v.tauR, uTauM: v.tauM, uH: v.H, uAS: v.as, uRing: v.ring || [0, 0, 0, 0], uRingC: v.ringC || [1, 1, 1], uRingT: v.ringT || this.white, uRingMode: v.ringT ? 1 : 0, uRingSeed: v.ringSeed || 1 }; }
  scissor(cam, R) {   // limit work to the screen box around the sphere
    const { gl } = this.g, z = -(cam.pos[0] * cam.f[0] + cam.pos[1] * cam.f[1] + cam.pos[2] * cam.f[2]), dist = Math.hypot(...cam.pos); if (dist < R * 1.05) return true; if (z < -R) return false;
    const W = cam.res[0], H = cam.res[1], x = -(cam.pos[0] * cam.r[0] + cam.pos[1] * cam.r[1] + cam.pos[2] * cam.r[2]), y = -(cam.pos[0] * cam.u[0] + cam.pos[1] * cam.u[1] + cam.pos[2] * cam.u[2]); if (z < R * 1.2) return true;
    const e = R / Math.sqrt(Math.max(1e-9, z * z - R * R)) * 1.25, sx = x / z / cam.tan / (W / H), sy = y / z / cam.tan, ex = e / cam.tan / (W / H), ey = e / cam.tan, x0 = Math.max(0, Math.floor((sx - ex + 1) / 2 * W)), x1 = Math.min(W, Math.ceil((sx + ex + 1) / 2 * W)), y0 = Math.max(0, Math.floor((sy - ey + 1) / 2 * H)), y1 = Math.min(H, Math.ceil((sy + ey + 1) / 2 * H)); if (x1 <= x0 || y1 <= y0) return false; gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0); return true;
  }
  draw(v, cam, q) {
    const { g } = this, gl = g.gl; if (!this.scissor(cam, Math.max(1 + v.H * 7, v.ring ? v.ring[1] : 0))) return; g.over(); gl.disable(gl.DEPTH_TEST); const c = this.common(v, cam);
    if (v.gas) { const G = v.gas; g.use(g.program('gasp', FSV, GASP), { ...c, uBands: G.tex, uSpot: G.spot, uSpotC: G.spotC, uNS: G.ns, uOct: Math.min(q.oct, 6), uTurb: G.turb, uHaze: G.haze, uGlowT: G.glow, uPoly: G.poly, uFlow: G.flow }); }
    else g.use(g.program('rock', FSV, ROCK), { ...c, ...v.rock, uHgt: v.B.t, uCO: q.cloud, uOct: v.far ? 0 : q.oct, uDet: v.far ? 0 : 1 }); g.tri(); gl.disable(gl.SCISSOR_TEST); g.opaque();
  }
  star(s, cam) { const { g } = this, gl = g.gl; if (!this.scissor(cam, s.neb > 0.01 ? 12 : 5)) return; g.over(); gl.disable(gl.DEPTH_TEST); g.use(g.program('star', FSV, STAR), { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uTk: s.T, uTime: s.time, uSpots: s.spots, uRot: s.rot, uAct: s.act, uLumi: s.lum, uSeed: s.seed, uNeb: s.neb || 0, uDyson: s.dyson || 0 }); g.tri(); gl.disable(gl.SCISSOR_TEST); g.opaque(); }
  skyPass(sky, cam) { const { g } = this; g.opaque(); g.gl.disable(g.gl.DEPTH_TEST); g.use(g.program('sky', FSV, `in vec2 vUv;out vec4 o;${HASH}${NOISE}${COLOR}${CAM}${SKY}uniform float uK;void main(){o=vec4(sky(rayDir(vUv))*uK,1.);}`), { uCam: cam.pos, uR: cam.r, uU: cam.u, uF: cam.f, uRes: cam.res, uTan: cam.tan, uK: 1, ...sky }); g.tri(); }
}
