import {writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {at,group} from './ink.mjs';
import {crew} from './crew.mjs';
import {props} from './equipment.mjs';

const folder='public/assets/art/labor/';
mkdirSync(folder,{recursive:true});
const {jobs}=JSON.parse(readFileSync('data/jobs.json','utf8'));
const roles=['griddle-stack','bento-by-bike','mop-sweep','stem-trim','parcel-post','sock-hop','shelf-shuffle','seedling-squad'];
for(const {id} of jobs){
  const n=roles.indexOf(id);
  if(n<0)throw Error('No sprite sheet for '+id);
  // Three rows of four 256px poses, two rows of eight 128px props.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" stroke-linecap="round" stroke-linejoin="round">'+crew(n)
    +props(n).map((s,i)=>at(i%8*128,768+128*Math.floor(i/8),group('translate(5 5) scale(.92)',s))).join('')+'</svg>\n';
  const file=folder+id+'-work.svg';
  writeFileSync(file,svg);
  writeFileSync(file+'.prov.yaml',[
    'source: Original capybara poses and tool illustrations in tools/art/labor/',
    'tool: tools/art/labor/build.mjs',
    "date: '2026-12-27'",
    'license: original',
    'author_role: artist',
    'notes: Hand-drawn vectors for '+id+', 12 poses and 16 props on one 1024px sheet. No embedded fonts or external resources.','',
  ].join('\n'));
}
console.log('Built '+jobs.length+' Labor sprite sheets.');
