"""Rebuild the editable 30 fps dope sheets with Blender 4.5's bpy module."""
import json
import sys
import tempfile
from pathlib import Path

import bpy
from sculpt import STYLES, sculpt
from motion import library

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
scene.render.fps=30
scene.render.fps_base=1
roles=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else 'data/cast-repertoire.json').read_text())['roles']
with tempfile.TemporaryDirectory() as directory:
    capy,_=sculpt(STYLES['clover'],0)
    path=Path(directory)/'atelier.glb'
    clips=library(roles,capy,path)
    bpy.ops.import_scene.gltf(filepath=str(path),import_pack_images=False)
    assert len(bpy.data.actions)==len(clips),(len(bpy.data.actions),len(clips))
    assert all(a.frame_range[1]>a.frame_range[0] for a in bpy.data.actions)
    rig=next(o for o in scene.objects if o.type=='ARMATURE')
    rig.name='Capybaras • shared animation rig'
    rig.show_in_front=True
    for track in rig.animation_data.nla_tracks:
        track.mute=True
    for action in bpy.data.actions:
        action.use_fake_user=True
        action['sourceFPS']=30
    for obj in scene.objects:
        obj.select_set(False)
    rig.select_set(True)
    bpy.context.view_layer.objects.active=rig
    scene.frame_set(1)
    scene.frame_end=153
    src=Path('art/rig/cast-actions.blend').resolve()
    bpy.ops.wm.save_as_mainfile(filepath=str(src),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(src))
    assert len(bpy.data.actions)==len(clips)
    print(f'Verified {len(clips)} editable pose actions at {bpy.context.scene.render.fps} fps')
