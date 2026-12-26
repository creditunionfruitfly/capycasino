// Rasterized first hit, two cosine-weighted diffuse bounces through the
// world volume and a shadow ray to a sampled area emitter at each event.
export const pathFragment = `
varying vec2 st;
uniform highp sampler3D solids;
uniform sampler2D sceneDepth, history, fixtures, lampList, sceneColor;
uniform mat4 fromClip, lastClip;
uniform vec3 eye, origin;
uniform float scale, frame, historyWeight;
uniform vec2 pixel;

uint state;
float random01() {
  state ^= state << 13; state ^= state >> 17; state ^= state << 5;
  return float(state >> 8) * (1./16777216.);
}
vec2 disk() {
  float angle=6.2831853*random01(), r=sqrt(random01());
  return r*vec2(cos(angle),sin(angle));
}
vec3 hemisphere(vec3 n) {
  vec3 u=normalize(cross(n,abs(n.y)<.9 ? vec3(0,1,0) : vec3(0,0,1)));
  vec2 d=disk();
  return u*d.x+cross(n,u)*d.y+n*sqrt(max(0.,1.-dot(d,d)));
}

// Traverse crossed cells exactly, including occluders outside the camera.
vec4 trace(vec3 p, vec3 dir, float limit, out vec3 normal, out float distanceM) {
  vec3 start=(p-origin)*scale;
  ivec3 cell=ivec3(floor(start)), size=textureSize(solids,0);
  vec3 sg=sign(dir), dt=1./max(abs(dir),vec3(.000001));
  vec3 edge=(.5+sg*(.5-fract(start)))*dt;
  for(int k=0;k<116;k++) {
    float t=min(edge.x,min(edge.y,edge.z));
    if(t>limit*scale) break;
    vec3 axis=step(edge,vec3(t));
    cell+=ivec3(axis*sg);
    if(any(lessThan(cell,ivec3(0))) || any(greaterThanEqual(cell,size))) break;
    vec4 hit=texelFetch(solids,cell,0);
    if(hit.a>0.) {
      normal=normalize(-axis*sg);
      distanceM=t/scale;
      return hit;
    }
    edge+=axis*dt;
  }
  distanceM=limit;
  normal=vec3(0,1,0);
  return vec4(0.);
}

// Select a fixture in proportion to its unoccluded contribution. The
// reciprocal probability keeps the expected lighting equal to their sum.
vec3 directLight(vec3 p, vec3 n) {
  ivec2 bin=ivec2(clamp(p.xz-origin.xz,vec2(0.),vec2(textureSize(lampList,0)-1)));
  ivec4 ids=ivec4(texelFetch(lampList,bin,0)*255.+.5);
  float sum=0.;
  vec3 center=vec3(0.), hue=vec3(0.);
  for(int i=0;i<4;i++) {
    if(ids[i]==0) break;
    vec4 pos=texelFetch(fixtures,ivec2(0,ids[i]),0);
    vec4 lamp=texelFetch(fixtures,ivec2(1,ids[i]),0);
    vec3 delta=pos.xyz-p;
    float d=max(length(delta),.001), falloff=max(0.,1.-d/pos.w);
    float w=max(0.,dot(n,delta)/d)*falloff*falloff*lamp.w;
    sum+=w;
    if(w>random01()*sum){center=pos.xyz;hue=lamp.rgb;}
  }
  if(sum==0.)return vec3(0.);
  vec2 jitter=disk()*(center.y>4.?1.05:.48);
  vec3 start=p+n*(1.03/scale);
  vec3 toLamp=center+vec3(jitter.x,0,jitter.y)-start;
  float dist=max(length(toLamp),.001), t;
  vec3 face;
  vec4 blocker=trace(start,toLamp/dist,dist-.68,face,t);
  bool visible=blocker.a==0. || blocker.a>.5;
  return hue*sum*(visible?2.45:.08);
}
vec3 path(vec3 p,vec3 n,vec3 dir) {
  vec3 radiance=vec3(0.), throughput=vec3(1.);
  for(int bounce=0;bounce<2;bounce++){
    vec3 start=p+n*(1.03/scale);
    float t;
    vec4 hit=trace(start,dir,13.,n,t);
    if(hit.a==0.) {radiance+=throughput*vec3(.12,.105,.125);break;}
    p=start+t*dir;
    if(hit.a>.1){radiance+=throughput*hit.rgb*(hit.a>.5?3.8:1.35);break;}
    throughput*=min(vec3(.81),hit.rgb*.86);
    radiance+=throughput*directLight(p,n);
    dir=hemisphere(n);
  }
  return radiance;
}

vec3 point(vec2 uv){
  float z=texture2D(sceneDepth,uv).x;
  vec4 w=fromClip*vec4(vec3(uv,z)*2.-1.,1.);
  return w.xyz/w.w;
}
vec3 slope(vec3 p,vec2 d){
  vec3 a=point(st+d)-p, b=p-point(st-d);
  return dot(a,a)<dot(b,b)?a:b;
}

void main() {
  uvec2 px=uvec2(gl_FragCoord.xy);
  state=(px.x*1973u+px.y*9277u+uint(frame)*26699u)|1u;
  random01(); random01();
  float z=texture2D(sceneDepth,st).x;
  vec4 world=fromClip*vec4(vec3(st,z)*2.-1.,1.);
  float depth=1./world.w;
  vec3 p=world.xyz*depth, view=normalize(eye-p);
  if(depth>48.){gl_FragColor=vec4(.75,.63,.56,depth);return;}
  vec3 normal=cross(slope(p,vec2(pixel.x,0.)),slope(p,vec2(0.,pixel.y)));
  vec3 n=dot(normal,normal)>1.e-20 ? normalize(normal) : view;
  if(dot(n,view)<0.)n=-n;
  vec3 light=vec3(.35,.34,.39)+directLight(p,n);
  light+=.6*path(p,n,hemisphere(n));
  if(texture2D(sceneColor,st).a<.33 && n.y>.9) {
    vec3 ray=normalize(reflect(-view,n)+.075*hemisphere(n));
    light+=path(p,n,ray)*(.26+.48*pow(1.-clamp(dot(n,view),0.,1.),3.));
  }
  // Reproject static surfaces. A different linear depth means a disocclusion,
  // a moving actor, or a camera cut: never paint the old object over it.
  vec4 prev=lastClip*vec4(p,1.);
  vec2 uv=.5+.5*prev.xy/max(prev.w,.001);
  vec4 old=texture2D(history,uv);
  bool match=all(lessThan(abs(uv-.5),vec2(.5))) && abs(old.a-prev.w)<.035+.012*depth;
  light=mix(min(light,vec3(5.)),old.rgb,match?historyWeight:0.);
  gl_FragColor=vec4(light,depth);
}`;
