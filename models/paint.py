"""The painted look: strands in the fur, weave and stains in the cloth, grain in the leather, darker creases and lighter edges."""
import bpy


def painted(name='painted'):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    nodes, links = tree.nodes, tree.links
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')

    def node(kind, inputs=None, **settings):
        n = nodes.new(kind)
        for key, value in settings.items():
            setattr(n, key, value)
        for key, value in (inputs or {}).items():
            if isinstance(value, bpy.types.NodeSocket):
                links.new(value, n.inputs[key])
            else:
                n.inputs[key].default_value = value
        return n

    def math(operation, a, b=0.0, c=0.0):
        return node('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=operation).outputs[0]

    def remap(value, low, high, to_low, to_high):
        return node('ShaderNodeMapRange', {'Value': value, 'From Min': low, 'From Max': high, 'To Min': to_low, 'To Max': to_high}).outputs['Result']

    attribute = lambda label: node('ShaderNodeAttribute', attribute_name=label)
    color, kind, strand, position = attribute('Color').outputs['Color'], attribute('Kind').outputs['Fac'], attribute('Strand').outputs['Vector'], node('ShaderNodeTexCoord').outputs['Object']
    noise = lambda vector, scale, detail=3: node('ShaderNodeTexNoise', {'Vector': vector, 'Scale': scale, 'Detail': detail}).outputs[0]
    is_kind = lambda k: math('COMPARE', kind, float(k), .4)
    # One multiplier per kind of surface, chosen by the part's own number.
    fur = math('MULTIPLY', remap(noise(strand, 2.6), .34, .66, .9, 1.1), remap(noise(strand, .8, 2), .35, .65, .95, 1.05))
    cloth = math('MULTIPLY', remap(noise(position, 15), .3, .7, .8, 1.16), remap(noise(position, 260, 1), .3, .7, .88, 1.1))
    leather = math('MULTIPLY', remap(noise(position, 24, 5), .32, .68, .7, 1.24), remap(noise(position, 120, 2), .3, .7, .88, 1.1))
    grain = math('ADD', math('ADD', math('MULTIPLY', is_kind(1), fur), math('MULTIPLY', is_kind(2), cloth)), math('ADD', math('MULTIPLY', is_kind(3), leather), math('ADD', is_kind(0), math('ADD', is_kind(4), is_kind(5)))))
    creases = remap(node('ShaderNodeAmbientOcclusion', {'Distance': .07}, samples=8).outputs['AO'], .1, .95, .3, 1.0)
    edges = remap(node('ShaderNodeNewGeometry').outputs['Pointiness'], .46, .56, .84, 1.3)
    shade = math('MULTIPLY', math('MULTIPLY', grain, creases), edges)
    tint = node('ShaderNodeVectorMath', {0: color, 'Scale': shade}, operation='SCALE').outputs[0]
    tint = node('ShaderNodeHueSaturation', {'Color': tint, 'Saturation': 1.14, 'Value': 1.0}).outputs[0]
    links.new(tint, shader.inputs['Base Color'])
    links.new(color, shader.inputs['Emission Color'])
    links.new(math('MULTIPLY', is_kind(5), 1.6), shader.inputs['Emission Strength'])
    links.new(remap(is_kind(4), 0, 1, .85, .16), shader.inputs['Roughness'])
    bump = node('ShaderNodeBump', {'Strength': .35, 'Distance': .004, 'Height': grain})
    links.new(bump.outputs[0], shader.inputs['Normal'])
    return material, tint
