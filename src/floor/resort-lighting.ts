import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { keepIslands, prepareVolume, type LightLayout } from '../render/resort-rays.ts';
import type { createUltraRenderer } from '../render/ultra-renderer.ts';
import type { StoragePort } from '../save/store.ts';

export function resortLighting(renderer:WebGLRenderer, desktop:boolean, roots:Object3D[], layout:LightLayout,
  storage:Promise<StoragePort|undefined>, channel:string, change:(enabled:boolean)=>void) {
  const input=document.querySelector<HTMLInputElement>('#ultra-lighting')!;
  const note=document.getElementById('ultra-note')!;
  const key='capycasino:'+channel+':ultra';
  const gl=renderer.getContext() as WebGL2RenderingContext;
  const supported=desktop && typeof Worker!=='undefined' && renderer.extensions.has('EXT_color_buffer_float')
    && gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)>=510;
  const originals=supported?keepIslands(roots[0]!):new WeakMap();
  let ultra:ReturnType<typeof createUltraRenderer>|undefined;
  let request:AbortController|undefined, edited=false;
  const hint='Warm bounced light and glossy reflections. Uses more GPU power.';
  const unavailable=desktop?'This browser lacks the graphics features for Ultra.':'Ultra is available on the desktop tier.';
  input.disabled=!supported;
  input.checked=false;
  note.textContent=supported?hint:unavailable;
  function store() {
    edited=true;
    const value=String(input.checked);
    try { localStorage.setItem(key,value); }
    catch { void storage.then(port=>port?.setItem(key,value)).catch(()=>{}); }
  }
  function stop(){
    request?.abort();
    request=undefined;
    ultra?.dispose();
    ultra=undefined;
    change(false);
  }
  function fallback(){
    stop();
    input.checked=false;
    store();
    note.textContent='Ultra could not start. Standard lighting is active.';
  }
  async function apply() {
    stop();
    if(!input.checked){note.textContent=hint; return;}
    note.textContent='Preparing the lights…';
    const {signal}=request=new AbortController();
    try {
      const [{createUltraRenderer},data]=await Promise.all([
        import('../render/ultra-renderer.ts'),prepareVolume(roots,layout,originals,signal),
      ]);
      if(signal.aborted)return;
      ultra=createUltraRenderer(renderer,data);
      change(true);
      note.textContent='Path tracing is on. Lighting refines as you play.';
    }catch{if(!signal.aborted)fallback();}
  }
  if(supported){
    input.onchange=()=>{store();void apply();};
    void (async()=>{
      let raw;
      try {raw=localStorage.getItem(key);}catch{/* Try the channel database. */}
      if(raw==null)try {raw=await (await storage)?.getItem(key);}catch{/* Session only. */}
      if(!edited && raw==='true'){input.checked=true;await apply();}
    })();
    renderer.domElement.addEventListener('webglcontextlost',()=>{
      if(input.checked)fallback();
    });
  }
  return {
    get refining(){return !!ultra && ultra.samples<24;},
    get stats(){return ultra?.stats;},
    render(scene:Scene,camera:PerspectiveCamera,ms:number){
      if(ultra)try{ultra.render(scene,camera,ms);return;}catch{fallback();}
      renderer.render(scene,camera);
    },
  };
}
