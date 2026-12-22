"""Models every prop, then writes props.blend (to edit) and public/models/props.glb (for the game).

blender -b --factory-startup --python models/build.py
"""
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import paint
import props

bpy.ops.wm.read_factory_settings(use_empty=True)
material, _ = paint.painted()
models = [*props.blaster(), *props.everything()]
for obj in models:
    obj.data.materials.clear()
    obj.data.materials.append(material)
    print('MODEL', obj.name, sum(len(p.vertices) - 2 for p in obj.data.polygons), 'triangles')
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'props.blend'), compress=True)

for obj in models:
    # The game lays its own materials.
    obj.data.materials.clear()
    layer = obj.data.color_attributes['Color']
    # Parts the game textures itself are left white: no point in shipping that.
    if all(min(c.color) > .99 for c in layer.data):
        obj.data.color_attributes.remove(layer)
folder = HERE.parent / 'public' / 'models'
folder.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(folder / 'props.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_meshopt_compression_enable=True)
