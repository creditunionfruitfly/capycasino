import { expect, test } from '@playwright/test';
import { pathFragment } from '../../src/render/shaders/light-paths.ts';

// An isolated float target makes actual light transport observable without
// thresholds on a particular art asset, GPU tone curve or screenshot.
test('a world blocker shadows the receiver and a hidden emitter lights it by a bounce',async({page,isMobile})=>{
  test.skip(isMobile,'Desktop graphics.');
  const result=await page.evaluate(shader=>{
    const size=16, canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const gl=canvas.getContext('webgl2',{antialias:false})!;
    if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Missing float color target');
    const program=gl.createProgram()!;
    const compile=(type:number,source:string)=>{
      const s=gl.createShader(type)!;
      gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)??'Compilation failed');
      gl.attachShader(program,s);
    };
    compile(gl.VERTEX_SHADER,`#version 300 es
      out vec2 st;
      void main(){st=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(st*2.-1.,0,1);}`);
    compile(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float; precision highp int; precision highp sampler2D; out vec4 result;
      #define gl_FragColor result
      #define varying in
      #define texture2D texture
      ${shader}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'Link failed');
    gl.useProgram(program);
    const loc=(name:string)=>gl.getUniformLocation(program,name);
    function tex(id:number,name:string,w:number,h:number,data:Uint8Array|Float32Array|null,layers=0){
      const t=layers?gl.TEXTURE_3D:gl.TEXTURE_2D;
      const byte=data instanceof Uint8Array, fmt=byte?gl.RGBA8:gl.RGBA32F, type=byte?gl.UNSIGNED_BYTE:gl.FLOAT;
      gl.activeTexture(gl.TEXTURE0+id);
      const texture=gl.createTexture();gl.bindTexture(t,texture);
      gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      if(layers)gl.texImage3D(t,0,fmt,w,h,layers,0,gl.RGBA,type,data);
      else gl.texImage2D(t,0,fmt,w,h,0,gl.RGBA,type,data);
      if(name)gl.uniform1i(loc(name),id);
      return texture;
    }
    const target=tex(7,'',size,size,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Bad target');
    tex(0,'sceneDepth',1,1,new Uint8Array([128,0,0,0]));
    tex(1,'sceneColor',1,1,new Uint8Array([255,255,255,255]));
    tex(2,'history',1,1,new Float32Array([9,1,3,1]));
    tex(3,'fixtures',2,2,new Float32Array([0,0,0,0,0,0,0,0,0,3,0,6,1,1,1,1]));
    gl.uniform2f(loc('pixel'),1/size,1/size);gl.uniform1f(loc('scale'),5);gl.uniform1f(loc('frame'),7);
    gl.uniform3f(loc('origin'),-4,-1,-4);gl.uniform3f(loc('eye'),0,2,0);
    gl.uniformMatrix4fv(loc('fromClip'),false,new Float32Array([.25,0,0,0,0,0,-.25,0,0,0,0,0,0,0,0,1]));
    gl.uniformMatrix4fv(loc('lastClip'),false,new Float32Array([4,0,0,0,0,0,0,0,0,-4,0,0,0,0,0,1]));
    const render=(mode:string,lamp=0,weight=0)=>{
      gl.uniform1f(loc('historyWeight'),weight);
      tex(4,'lampList',1,1,new Uint8Array([lamp,0,0,0]));
      const cells=new Uint8Array(40*30*40*4);
      for(let x=0;x<40;x++)for(let y=0;y<30;y++)for(let z=0;z<40;z++){
        const i=4*(x+40*(y+30*z)), shell=x===0||z===0||y===0||x===39||y===29||z===39;
        if(mode==='emitter'&&shell)cells.set([0,0,255,255],i);
        if(mode==='block'&&y===12)cells.set([0,0,0,1],i);
        // A green reflector above the camera hit sees an emitter behind the receiver.
        if(mode==='bounce'&&(y===11||y===4))cells.set(y===11?[0,220,0,1]:[0,255,0,255],i);
      }
      tex(5,'solids',40,30,cells,40);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const out=new Float32Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.FLOAT,out);
      if(gl.getError() || !out.every(Number.isFinite))throw Error('Invalid light sample');
      return [0,1,2].map(c=>out.filter((_,i)=>i%4===c).reduce((a,b)=>a+b)/size/size);
    };
    return {empty:render('empty'),direct:render('empty',1),blocked:render('block',1),
      emitter:render('emitter'),bounce:render('bounce'),prev:render('empty',0,.5)};
  },pathFragment);
  expect(result.direct[0]).toBeGreaterThan(result.blocked[0]!+.45);
  expect(result.emitter[2]).toBeGreaterThan(result.empty[2]!+1);
  expect(result.bounce[1]).toBeGreaterThan(result.empty[1]!+.55);
  expect(result.prev[0]).toBeGreaterThan(4.5);
});
