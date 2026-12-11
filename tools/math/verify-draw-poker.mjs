import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const {profiles}=JSON.parse(readFileSync(new URL('../../data/floor-programs.json',import.meta.url),'utf8'));
const ids=['jacks-or-better','deuces-wild','bonus-poker'];
const scratch=mkdtempSync(join(tmpdir(),'capy-draw-math-'));
try {
  const binary=join(scratch,'enumerate');
  execFileSync('c++',['-O3','-std=c++17',fileURLToPath(new URL('./draw-poker.cpp',import.meta.url)),'-o',binary]);
  const output=execFileSync(binary,ids.flatMap(id=>profiles[id].grossPays.map(String)),{encoding:'utf8'});
  const returns=output.trim().split(/\s+/).map(Number);
  assert.equal(returns.length,ids.length);
  ids.forEach((id,i)=>{
    console.log(id,returns[i]);
    assert.ok(Math.abs(returns[i]-profiles[id].optimalRtp)<1e-10,'Optimal return differs for '+id);
  });
} finally {
  rmSync(scratch,{recursive:true,force:true});
}
