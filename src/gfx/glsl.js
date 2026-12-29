// Shared shader code. The hash is the same PCG used on the CPU, so both sides agree on where every star is.
export const HASH = `
uint pcg(uint v){v=v*747796405u+2891336453u;uint w=((v>>((v>>28u)+4u))^v)*277803737u;return (w>>22u)^w;}
uint h2(uint a,uint b){return pcg(pcg(a)^b);} uint h3(uint a,uint b,uint c){return pcg(h2(a,b)^c);} uint h4(uint a,uint b,uint c,uint d){return pcg(h3(a,b,c)^d);}
float u01(uint h){return float(h)*2.3283064365386963e-10;}
float hf(vec3 p){uvec3 q=uvec3(ivec3(floor(p)));return u01(h3(q.x,q.y,q.z));}
vec3 hv(ivec3 p){uint h=h3(uint(p.x),uint(p.y),uint(p.z));return vec3(u01(h),u01(pcg(h)),u01(pcg(h^77u)));}
`;
export const NOISE = `
float vn(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);ivec3 q=ivec3(i);
#define VH(i_,j_,k_) u01(h3(uint(q.x+i_),uint(q.y+j_),uint(q.z+k_)))
return mix(mix(mix(VH(0,0,0),VH(1,0,0),f.x),mix(VH(0,1,0),VH(1,1,0),f.x),f.y),mix(mix(VH(0,0,1),VH(1,0,1),f.x),mix(VH(0,1,1),VH(1,1,1),f.x),f.y),f.z);}
const mat3 M3=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p,int o){float a=.5,s=0.,n=0.;for(int i=0;i<o;i++){s+=a*vn(p);n+=a;a*=.5;p=M3*p*2.03+17.;}return s/n;}
float ridge(vec3 p,int o){float a=.5,s=0.,n=0.,w=1.;for(int i=0;i<o;i++){float v=1.-abs(2.*vn(p)-1.);v*=v;s+=a*v*w;n+=a;w=clamp(v*1.6,0.,1.);a*=.5;p=M3*p*2.07+11.;}return s/n;}
`;
// gradient noise: no lattice squares, so coastlines and cloud decks have no preferred direction
export const GRAD = `
float gn(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;for(int k=0;k<8;k++){ivec3 c=ivec3(k&1,(k>>1)&1,k>>2);vec3 g=normalize(hv(i+c)*2.-1.+1e-4),w=mix(1.-u,u,vec3(c));s+=dot(g,f-vec3(c))*w.x*w.y*w.z;}return .5+.78*s;}
float gfb(vec3 p,int o){float a=.5,s=0.,n=0.;for(int i=0;i<o;i++){s+=a*gn(p);n+=a;a*=.52;p=M3*p*2.03+17.;}return s/n;}
`;
export const COLOR = `
vec3 blackbody(float T){T=clamp(T,500.,60000.);float u=(0.860117757+1.54118254e-4*T+1.28641212e-7*T*T)/(1.+8.42420235e-4*T+7.08145163e-7*T*T);float v=(0.317398726+4.22806245e-5*T+4.20481691e-8*T*T)/(1.-2.89741816e-5*T+1.61456053e-7*T*T);
float d=2.*u-8.*v+4.;float x=3.*u/d,y=2.*v/d;vec3 X=vec3(x/y,1.,(1.-x-y)/y);vec3 c=mat3(3.2406,-.9689,.0557,-1.5372,1.8758,-.2040,-.4986,.0415,1.0570)*X;if(T<1900.)c.b*=smoothstep(500.,1900.,T);c=max(c,0.);return c/max(c.r,max(c.g,c.b));}
vec3 hsl(float h,float s,float l){vec3 r=clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);return l+s*(r-.5)*(1.-abs(2.*l-1.));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
/** Distant sky: stars by cell hashing, plus the glow of the home galaxy seen from inside */
export const SKY = `
uniform vec3 uGalN; uniform vec3 uGalC; uniform float uGalB; uniform uint uSkySeed; uniform float uSkyStars;
vec3 skyStars(vec3 d,float dens){vec3 c=vec3(0.);for(int k=0;k<2;k++){float s=k==0?90.:210.;vec3 p=d*s;ivec3 i=ivec3(floor(p));vec3 r=hv(i+ivec3(int(uSkySeed&1023u)+k*999));vec3 q=vec3(i)+.15+.7*r;float dd=length(cross(d,q))/max(1e-4,1.);float w=fwidth(p.x)+fwidth(p.y)+fwidth(p.z);float on=step(1.-dens*(k==0?.05:.07),fract(r.x*91.7+r.y*37.1));float m=pow(fract(r.z*57.3+r.y),14.)*7.+.10;float sz=max(.05,w*.35);c+=on*m*exp(-dd*dd/(sz*sz))*blackbody(2800.+pow(fract(r.y*13.7),3.)*17000.)*(.05/sz);}return c;}
vec3 skyGalaxy(vec3 d){if(uGalB<=0.)return vec3(0.);float z=dot(d,uGalN),c=max(0.,dot(d,uGalC));float n=fbm(d*5.+float(uSkySeed&255u),4),dust=smoothstep(.42,.72,fbm(d*9.+31.,4));float band=exp(-abs(z)*(9.-5.*c))*(.25+.75*c*c)+.9*exp(-(1.-c)*26.)*exp(-abs(z)*7.);float lane=exp(-z*z*260.)*dust*1.5;return vec3(.85,.80,.78)*band*(.35+.9*n)*uGalB*exp(-lane*vec3(1.,1.35,1.9))*.16;}
vec3 sky(vec3 d){return skyStars(d,uSkyStars*(.6+1.6*uGalB*exp(-abs(dot(d,uGalN))*5.)))+skyGalaxy(d);}
`;
export const FSV = `out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const CAM = `uniform vec3 uCam,uR,uU,uF;uniform vec2 uRes;uniform float uTan;
vec3 rayDir(vec2 uv){vec2 p=(uv*2.-1.)*vec2(uRes.x/uRes.y,1.)*uTan;return normalize(uF+p.x*uR+p.y*uU);}`;
