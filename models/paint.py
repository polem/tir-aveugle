"""How props.blend shows the parts: their colours, with darker creases and lighter edges."""
import bpy


def painted():
    material = bpy.data.materials.new('painted')
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    color, creases, edges = nodes.new('ShaderNodeAttribute'), nodes.new('ShaderNodeAmbientOcclusion'), nodes.new('ShaderNodeNewGeometry')
    color.attribute_name, creases.inputs['Distance'].default_value = 'Color', .07
    shade = None
    for value, low, high, dark, light in ((creases.outputs['AO'], .1, .95, .3, 1), (edges.outputs['Pointiness'], .46, .56, .84, 1.3)):
        ramp = nodes.new('ShaderNodeMapRange')
        for name, setting in (('From Min', low), ('From Max', high), ('To Min', dark), ('To Max', light)):
            ramp.inputs[name].default_value = setting
        links.new(value, ramp.inputs['Value'])
        scale = nodes.new('ShaderNodeVectorMath')
        scale.operation = 'SCALE'
        links.new(shade or color.outputs['Color'], scale.inputs[0])
        links.new(ramp.outputs['Result'], scale.inputs['Scale'])
        shade = scale.outputs[0]
    links.new(shade, shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = .85
    return material
