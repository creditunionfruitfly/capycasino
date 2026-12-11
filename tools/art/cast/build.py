"""Run from the repo root. Each style resolves to one draw at each detail level."""
import json
import sys
from pathlib import Path
from gltf import OUTPUT
from motion import library, bird_asset
from sculpt import STYLES, sculpt

ROLE = {'pit boss':'pit-boss','security':'guard','time-out guard':'timeout-guard','cocktail server':'server',
        'staff office':'clerk','VIP whale':'whale','loan shark':'big-cheese','guest':'crowd'}
OUTPUT.mkdir(parents=True,exist_ok=True)
data=json.loads(Path('data/cast.json').read_text())['cast']
roles={member['id']:ROLE.get(member['role'],member['role']) for member in data}
roles.update({'citrus-bartender':'server','vip-cashier':'cashier'})
catalog={}
for who,style in STYLES.items():
    paths=[]
    triangles=[]
    for lod in range(3):
        glb,count=sculpt(style,lod)
        for side in ('l','r'):
            grip=len(glb.nodes)
            glb.nodes[glb.names.index('palm_'+side)].setdefault('children',[]).append(grip)
            glb.nodes.append({'name':'grip_'+side,'translation':[0,-.045,.052]})
        path=f'capy_{who}_lod{lod}.glb'
        glb.write(path)
        paths.append(path)
        triangles.append(count)
    catalog[who]={'role':roles.get(who,'dealer'),'lods':paths,'scale':style[-1],'triangles':triangles}
# The crew shares uniform cuts. Each identity has a fixed combination of fit and coat.
uniforms=[key for key in STYLES if key.startswith('crew-')]
for shift in ('staff','relief'):
    for i in range(24):
        who=f'{shift}-{i+1:02}'
        style=uniforms[(i+(4 if shift=='relief' else 0))%len(uniforms)]
        scale=.945+i//6*.019+(i%6)*.004+(0.009 if shift=='relief' else 0)
        catalog[who]={**catalog[style],'scale':round(scale,3)}
for key in uniforms:
    del catalog[key]
source=Path(sys.argv[1] if len(sys.argv)>1 else 'data/cast-repertoire.json')
repertoire=json.loads(source.read_text())['roles']
clips=library(repertoire)
bird_asset()
manifest={'version':1,'motion':'motion.glb','bird':'bird.glb','appearances':catalog,'clips':clips}
(OUTPUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(f'{len(catalog)} presets, {len(STYLES)} sculptures, {len(clips)} capy and 3 bird clips.')
for lod in range(3):
    counts=[p['triangles'][lod] for p in catalog.values()]
    print(f'LOD{lod}: {min(counts)}–{max(counts)} triangles')
