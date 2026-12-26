export const fullscreen = `
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

// Downsample hot cores before filtering so a small bulb survives a broad blur.
export const highlights = `
varying vec2 st;
uniform sampler2D sceneColor;
uniform vec2 pixel;
void main(){
  vec3 sum=vec3(0.);
  for(int y=0;y<2;y++) for(int x=0;x<2;x++){
    vec4 c=texture2D(sceneColor,st+(vec2(x,y)-.5)*pixel*2.);
    float bloom=abs(c.a-.57)<.025 || abs(c.a-.70)<.012 ? .12 : 1.;
    sum+=c.rgb*bloom*smoothstep(.78,1.6,max(max(c.r,c.g),c.b));
  }
  gl_FragColor=vec4(sum*.25,1.);
}
`;

// A second, wider filter runs at tracing resolution. Leave the history
// unfiltered to keep penumbras sharp when the camera moves.
export const denoise = `
varying vec2 st;
uniform sampler2D lighting;
uniform vec2 stepSize;
void main(){
  vec4 center=texture2D(lighting,st);
  vec3 sum=center.rgb;
  float weight=1.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    if((x==0 && y==0) || abs(x)+abs(y)>3)continue;
    vec2 d=vec2(x,y);
    vec4 tap=texture2D(lighting,st+d*stepSize*1.55);
    float z=(center.a-tap.a)/(.028+.032*center.a);
    float w=exp2(-.32*dot(d,d)-z*z);
    sum+=w*tap.rgb;
    weight+=w;
  }
  gl_FragColor=vec4(sum/weight,center.a);
}
`;

export const composite = `
varying vec2 st;
uniform sampler2D sceneColor, sceneDepth, lighting, glow;
uniform vec2 clipPlanes, pixel, stepSize;
uniform mat4 clip, fromClip;
uniform vec3 eye;
float depthAt(vec2 uv) {
  float z=texture2D(sceneDepth,uv).r;
  return clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,z);
}
// The nearer side of a pair should not darken an inclined plane. Only
// curved creases or a depth step close to the receiver get contact shade.
float crease(vec2 d,float depth,float radius) {
  float a=depth-depthAt(st+d), b=depth-depthAt(st-d);
  float w=smoothstep(.0,radius*.25,a+b);
  return w*(1.-smoothstep(radius,radius*2.,max(abs(a),abs(b))));
}

vec3 diffuse(float depth){
  // Joint bilateral upsampling leaves the full-resolution gaming pieces,
  // animated silhouettes and high-frequency textiles at their original edges.
  vec3 sum=vec3(0.);
  float weight=0.;
  vec2 base=floor(st/stepSize)+.5;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 uv=(base+vec2(x,y))*stepSize;
    vec4 tap=texture2D(lighting,uv);
    vec2 d=(uv-st)/stepSize;
    float delta=abs(tap.a-depth)/(.012+.024*depth);
    float w=exp2(-dot(d,d)*.59-delta*delta);
    sum+=tap.rgb*w;
    weight+=w;
  }
  return (sum+vec3(.045,.04,.036))/(weight+.05);
}
vec3 haze(float level) {
  vec2 d=exp2(level)*pixel*2.;
  return .25*(textureLod(glow,st+d,level).rgb+textureLod(glow,st-d,level).rgb
    +textureLod(glow,st+vec2(-d.x,d.y),level).rgb+textureLod(glow,st+vec2(d.x,-d.y),level).rgb);
}

// A polished floor can also catch moving guests. Reuse their live image
// where the reflected ray crosses the visible depth buffer. The traced
// world still contributes glossy light from beyond the viewport.
vec3 reflection(vec3 base){
  float z=texture2D(sceneDepth,st).r;
  vec4 world=fromClip*vec4(vec3(st,z)*2.-1.,1.);
  vec3 p=world.xyz/world.w;
  if(abs(p.y)>.045) return base;
  vec3 dir=reflect(normalize(p-eye),vec3(0,1,0));
  vec4 end=clip*vec4(p+dir*11.,1.);
  if(end.w<2.*clipPlanes.x){
    vec4 startClip=clip*vec4(p,1.);
    if(startClip.w<=2.*clipPlanes.x)return base;
    end=mix(startClip,end,(startClip.w-2.*clipPlanes.x)/(startClip.w-end.w));
  }
  vec3 start=vec3(st,z), span=end.xyz/end.w*.5+.5-start;
  float lo=.01;
  for(int i=1;i<=24;i++){
    float hi=float(i)/24.;
    vec3 q=start+span*hi;
    if(any(greaterThan(abs(q.xy-.5),vec2(.5))))break;
    if(q.z>texture2D(sceneDepth,q.xy).x) {
      for(int j=0;j<4;j++){
        float mid=.5*(lo+hi);
        vec3 point=start+span*mid;
        if(point.z>texture2D(sceneDepth,point.xy).x)hi=mid;
        else lo=mid;
      }
      q=start+span*hi;
      float d=clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,q.z);
      float fade=(1.-smoothstep(.08,.55,abs(d-depthAt(q.xy))))*(1.-smoothstep(.36,.5,max(abs(q.x-.5),abs(q.y-.5))));
      vec3 reflected=texture2D(sceneColor,q.xy).rgb*vec3(.95,.80,.64);
      float fresnel=.30+.26*pow(1.-clamp(dir.y,0.,1.),3.);
      return mix(base,reflected,fade*fresnel*smoothstep(.02,.14,hi));
    }
    lo=hi;
  }
  return base;
}

void main(){
  vec4 surface=texture2D(sceneColor,st);
  float depth=depthAt(st);
  vec3 bounce=diffuse(depth);
  vec2 radius=pixel*clamp(.085/(pixel.y*depth),3.,23.);
  float shade=crease(vec2(radius.x,0.),depth,.23)+crease(vec2(0.,radius.y),depth,.23)
    +crease(radius*.44,depth,.1)+crease(radius*vec2(-.44,.44),depth,.1);
  float energy=max(max(surface.r,surface.g),surface.b);
  bool actor=abs(surface.a-.57)<.025;
  if(actor)bounce=mix(bounce,vec3(1.,.94,.89),.52);
  float selfLit=(actor ? .12 : 1.)*smoothstep(.72,1.22,energy);
  vec3 rgb=surface.rgb*mix(bounce*(1.-.135*shade),vec3(1.),selfLit);
  if(surface.a<.33)rgb=reflection(rgb);
  rgb+=vec3(1.,.83,.58)*(.16*haze(1.)+.23*haze(2.6)+.20*haze(4.3));
  rgb=mix(rgb,vec3(.27,.13,.13),.20*smoothstep(10.,52.,depth));
  vec2 lens=st-.5;
  rgb*=1.-.46*dot(lens,lens);
  // Preserve the warmth in the midtones while rolling the bulbs into ivory.
  rgb=max(rgb*vec3(1.25,1.39,1.57)-.003,vec3(0.));
  rgb=rgb*(1.+.16*rgb)/(1.+.7*rgb);
  if(abs(surface.a-.70)<.012)rgb=mix(rgb,surface.rgb,.91);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
}
`;
