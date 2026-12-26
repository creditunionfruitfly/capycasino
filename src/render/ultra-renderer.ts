import { Data3DTexture, DataTexture, DepthTexture, FloatType, HalfFloatType,
  LinearMipmapLinearFilter, Matrix4, RGBAFormat, ShaderMaterial, Vector2, Vector3,
  WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { TraceBudget, traceSize } from './trace-budget.ts';
import { pathFragment } from './shaders/light-paths.ts';
import { composite, denoise, fullscreen, highlights } from './shaders/resort-finish.ts';
import type { prepareVolume } from './resort-rays.ts';

export function createUltraRenderer(renderer:WebGLRenderer, data:Awaited<ReturnType<typeof prepareVolume>>) {
  const {cells,lamps,near,grid}=data;
  const solids=new Data3DTexture(cells,grid.nx,grid.ny,grid.nz);
  const fixtures=new DataTexture(lamps,2,lamps.length/8,RGBAFormat,FloatType);
  const lampList=new DataTexture(near,grid.width,grid.depth);
  for(const texture of [solids,fixtures,lampList])texture.needsUpdate=true;

  const gl=renderer.getContext() as WebGL2RenderingContext;
  const msaa=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) as Int32Array;
  const beauty=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthTexture:new DepthTexture(1,1),
    samples:msaa.includes(4)?4:0});
  const buffer=()=>new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false});
  let previous=buffer(), current=buffer();
  const bloom=buffer(), smooth=buffer();
  bloom.texture.minFilter=LinearMipmapLinearFilter;
  bloom.texture.generateMipmaps=true;
  const drawing=new Vector2(), pixel=new Vector2(), stepSize=new Vector2();
  const fromClip=new Matrix4(), lastClip=new Matrix4(), clip=new Matrix4();
  const eye=new Vector3(),clipPlanes=new Vector2();
  const uniforms={
    solids:{value:solids},fixtures:{value:fixtures},lampList:{value:lampList},
    origin:{value:new Vector3(...grid.origin)},scale:{value:grid.scale},
    clip:{value:clip},fromClip:{value:fromClip},lastClip:{value:lastClip},eye:{value:eye},
    frame:{value:0},historyWeight:{value:0},pixel:{value:pixel},stepSize:{value:stepSize},
    clipPlanes:{value:clipPlanes},sceneColor:{value:beauty.texture},sceneDepth:{value:beauty.depthTexture},
    lighting:{value:current.texture},glow:{value:bloom.texture},history:{value:previous.texture},
  };
  const shader=(fragmentShader:string)=>new ShaderMaterial({vertexShader:fullscreen,
    fragmentShader,uniforms,depthTest:false,depthWrite:false});
  const integrate=shader(pathFragment), blur=shader(denoise), bright=shader(highlights), finish=shader(composite);
  const quad=new FullScreenQuad(integrate);
  function draw(material:ShaderMaterial,target:WebGLRenderTarget|null){
    quad.material=material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }
  let frame=0, width=0,height=0, level=-1, budget=new TraceBudget();
  function resize(){
    renderer.getDrawingBufferSize(drawing);
    if(width!==drawing.x || height!==drawing.y){
      width=drawing.x; height=drawing.y;
      budget=new TraceBudget(); level=-1;
    }
    if(level===budget.level)return;
    level=budget.level;
    const {w,h,raysX,raysY}=traceSize(width,height,level);
    beauty.setSize(w,h);pixel.set(1/w,1/h);
    bloom.setSize(Math.ceil(w/4),Math.ceil(h/4));
    previous.setSize(raysX,raysY);
    current.setSize(previous.width,previous.height);
    smooth.setSize(previous.width,previous.height);
    stepSize.set(1/current.width,1/current.height);
    frame=0;
  }
  return {
    get samples(){return frame;},
    get stats(){return {samples:frame,level,paths:current.width*current.height,fixtures:lamps.length/8-1};},
    render(scene:Scene,camera:PerspectiveCamera,ms:number){
      if(frame>2)budget.sample(ms);
      resize();
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      fromClip.copy(clip).invert();
      eye.copy(camera.position);
      clipPlanes.set(camera.near,camera.far);
      uniforms.frame.value=frame%65536;
      uniforms.historyWeight.value=Math.min(frame/(frame+1),clip.equals(lastClip) ? .992 : .935);
      uniforms.history.value=previous.texture;
      uniforms.lighting.value=current.texture;
      const reset=renderer.info.autoReset, onError=renderer.debug.onShaderError;
      let failed=false;
      try {
        renderer.info.autoReset=false;
        renderer.info.reset();
        renderer.setRenderTarget(beauty);
        if(!frame && gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
          throw Error('HDR unavailable');
        renderer.render(scene,camera);
        renderer.debug.onShaderError=(ctx,program,vs,fs)=>{
          failed=true;
          if(import.meta.env.DEV)console.warn('Ultra shader',ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));
        };
        draw(integrate,current);
        draw(blur,smooth);
        uniforms.lighting.value=smooth.texture;
        draw(bright,bloom);
        draw(finish,null);
        if(failed)throw Error('Lighting unavailable');
        [previous,current]=[current,previous];
        lastClip.copy(clip);
        frame++;
      } finally {
        renderer.setRenderTarget(null);
        renderer.info.autoReset=reset;
        renderer.debug.onShaderError=onError;
      }
    },
    dispose(){
      quad.dispose();
      for(const item of [integrate,bright,finish,blur,beauty,current,previous,bloom,smooth,solids,fixtures,lampList])
        item.dispose();
    },
  };
}
