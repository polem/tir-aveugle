"""The things around them. The game faces -Z with Y up: in here that is +Y, with Z up."""
import math
import random

from mathutils import noise

from kit import *

STEEL = 'FFFFFF'
forward = Matrix.Rotation(-math.pi / 2, 4, 'X')
game = lambda x, y, z: (x, -z, y)


def box_uv(obj, size):
    """World-scale box projection, for the scanned metal the game lays on these parts."""
    mesh = obj.data
    layer = mesh.uv_layers.new(name='UVMap')
    for face in mesh.polygons:
        axis = max(range(3), key=lambda k: abs(face.normal[k]))
        a, b = [k for k in range(3) if k != axis]
        for loop in face.loop_indices:
            co = mesh.vertices[mesh.loops[loop].vertex_index].co
            layer.data[loop].uv = (co[a] / size, co[b] / size)
    return obj


def crisp(obj, angle=35):
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=math.radians(angle))
    return obj


def turned(profile, at=(0, 0, .03), segments=28):
    return move(lathe(profile, STEEL, segments), Matrix.Translation(at) @ forward)


def weather(obj, amount, scale, seed=0):
    for vertex in obj.data.vertices:
        shift = Vector((seed * 7.3, seed * 3.1, 0))
        vertex.co += vertex.normal * (noise.noise(vertex.co * scale + shift) + .4 * noise.noise(vertex.co * scale * 3 + shift)) * amount
    return obj


def blaster():
    rail = [box((math.cos(a) * .049, .09, .03 + math.sin(a) * .049), (.013, .12, .013), STEEL, .003, (0, -a, 0)) for a in (.6, 2.54, 4.71)]
    steel = [
        turned([(0, -.108), (.03, -.108), (.033, -.112), (.04, -.112), (.045, -.104), (.045, -.09), (.052, -.084), (.056, -.078), (.056, -.066), (.052, -.06), (.052, -.03), (.0495, -.027), (.0495, -.02), (.052, -.017), (.052, .012), (.058, .017), (.058, .03), (.052, .036), (.03, .038)]),
        turned([(.03, .142), (.052, .144), (.058, .15), (.058, .162), (.05, .168)]), *rail,
        turned([(0, -.055), (.012, -.055), (.016, -.05), (.016, -.03), (.013, -.026), (.013, .02), (.016, .024), (.016, .034), (0, .034)], (0, 0, .107), 16), box((0, -.012, .087), (.014, .05, .016), STEEL, .003),
        box((0, .09, -.026), (.032, .27, .034), STEEL, .006), box((.019, .06, -.026), (.008, .09, .018), STEEL, .003), box((-.019, .06, -.026), (.008, .09, .018), STEEL, .003),
        *[ball((.0245, y, -.026), (.003, .005, .005), STEEL, rings=5, segments=8) for y in (.025, .095, .2)], *[ball((-.0245, y, -.026), (.003, .005, .005), STEEL, rings=5, segments=8) for y in (.025, .095, .2)],
    ]
    copper = [
        turned([(.05, .166), (.063, .17), (.065, .176), (.063, .186), (.057, .19), (.057, .212), (.054, .215), (.054, .222), (.057, .225), (.057, .28), (.065, .286), (.066, .292), (.065, .302), (.06, .307), (.06, .352), (.069, .36), (.071, .37), (.07, .392), (.064, .402), (.047, .404), (.042, .372), (0, .368)], segments=36),
        *[box((math.cos(a) * .058, .253, .03 + math.sin(a) * .058), (.01, .045, .016), STEEL, .003, (0, -a, 0)) for a in (.4, 1.57, 2.74, 3.8, 5.6)],
        box((0, .25, .095), (.016, .05, .022), STEEL, .005), turned([(0, .19), (.016, .192), (.019, .2), (.019, .3), (.022, .306), (.022, .33), (.018, .336), (.014, .33), (0, .33)], (0, 0, -.04), 18),
    ]
    dark = [
        fuse([tube([(0, .0, -.02), (0, -.03, -.08), (0, -.05, -.145)], [.024, .023, .026], STEEL, 12, 1.35)], .006, STEEL, 500), *[ring((0, -.018 - i * .009, -.055 - i * .021), .026, .0035, STEEL, (-.35, 0, 0), 16, 6) for i in range(4)],
        tube([(0, .035, -.04), (0, .04, -.075), (0, .012, -.09), (0, -.018, -.082)], .0042, STEEL, 7), tube([(0, .018, -.042), (0, .022, -.066)], .004, STEEL, 7), box((0, -.05, -.152), (.05, .062, .014), STEEL, .005),
        box((.045, -.045, .03), (.02, .03, .03), STEEL, .005), box((-.045, -.045, .03), (.02, .03, .03), STEEL, .005),
    ]
    light = [turned([(0, .034), (.038, .036), (.041, .06), (.042, .09), (.041, .12), (.038, .146), (0, .148)], segments=24), move(ring((0, 0, 0), .0555, .0095, STEEL, sides=8, segments=36), Matrix.Translation((0, .402, .03)) @ forward), move(ring((0, 0, 0), .025, .005, STEEL, segments=24, sides=6), Matrix.Translation((0, -.113, .03)) @ forward), turned([(0, .331), (.012, .331), (.01, .338), (0, .34)], (0, 0, -.04), 14)]
    glove = [
        fuse([tube([game(.02, -.05, .075), game(.022, -.09, .1), game(.026, -.125, .135)], [.034, .042, .04], STEEL), ball(game(.022, -.066, .07), (.034, .036, .042), STEEL), *[tube([game(.032, -.05 - i * .027, .052 + i * .008), game(.031, -.05 - i * .027, .014 + i * .008), game(.004, -.05 - i * .027, -.004 + i * .008)], [.0165, .0165, .0155], STEEL, 10) for i in range(3)],
              tube([game(-.012, -.03, .085), game(-.031, -.022, .055)], [.02, .0165], STEEL), tube([game(.034, -.026, .06), game(.036, -.022, .015)], [.0165, .0155], STEEL)], .006, STEEL, 3600),
        ring(game(.027, -.13, .142), .043, .008, STEEL, (.75, -.1, 0), 24, 8), box(game(.052, -.085, .1), (.014, .05, .04), STEEL, .006, (.5, .1, 0)),
    ]
    fur = [fuse([*[tube([game(.004, -.05 - i * .027, -.004 + i * .008), game(-.022, -.049 - i * .027, .004 + i * .008), game(-.034, -.047 - i * .027, .026 + i * .008)], [.0125, .0118, .0095], STEEL, 10) for i in range(3)], tube([game(-.031, -.022, .055), game(-.038, -.014, .012)], [.0145, .012], STEEL), tube([game(.036, -.022, .015), game(.03, -.028, -.02), game(.012, -.034, -.032)], [.0135, .0125, .0105], STEEL)], .0032, STEEL, 2200, 2)]
    arm = [game(.03, -.145, .16), game(.05, -.19, .27), game(.085, -.27, .5)]
    sleeve = [fuse([tube(arm, [.044, .056, .068], STEEL, 16), *[ring(Vector(arm[0]).lerp(Vector(arm[1]), t), .048 + t * .01, .008, STEEL, (.85 + .15 * math.sin(t * 9), -.2, 0), 24, 8) for t in (.0, .16, .3, .46)]], .009, STEEL, 1600)]
    return [box_uv(crisp(join(steel, 'blaster_steel')), .5), box_uv(crisp(join(copper, 'blaster_copper')), .5), box_uv(crisp(join(dark, 'blaster_dark')), .5), join(light, 'blaster_light'), join(glove, 'hand_glove'), join(fur, 'hand_fur'), join(sleeve, 'hand_sleeve')]


def drone():
    """A riveted sphere .34 in radius, its eye on -Y."""
    hull, radius = [ball((0, 0, 0), .318, STEEL, rings=16, segments=28)], .34

    def plate(a0, a1, b0, b1):
        def surface(u, v):
            a, b = a0 + (a1 - a0) * u, b0 + (b1 - b0) * v
            edge = min(u, 1 - u, v, 1 - v)
            r = radius - (.012 if edge < .01 else 0)
            return (math.cos(b) * math.sin(a) * r, -math.cos(b) * math.cos(a) * r, math.sin(b) * r)
        columns = max(3, round((a1 - a0) * 6))
        # A first and last step hugging the border turn its rim down into the seam.
        steps = lambda n: [0, .035] + [i / n for i in range(1, n)] + [.965, 1]
        us, vs = steps(columns), steps(3)
        return grid(lambda u, v: surface(us[round(u * (len(us) - 1))], vs[round(v * (len(vs) - 1))]), len(us) - 1, len(vs) - 1, STEEL)
    gap = .022
    for low, high, count in ((.05, .56, 8), (.56, 1.12, 6), (1.12, 1.5, 4)):
        for sign in (-1, 1):
            for i in range(count):
                a0, a1 = TAU * (i + .5) / count + gap, TAU * (i + 1.5) / count - gap
                b0, b1 = low + gap * .6, high - gap * .6
                piece = plate(a0, a1, b0, b1)
                if sign < 0:
                    move(piece, Matrix.Scale(-1, 4, (0, 0, 1)))
                    piece.data.flip_normals()
                hull.append(piece)
                if low < 1:
                    for a, b in ((a0 + .07, b0 + .06), (a1 - .07, b0 + .06)):
                        hull.append(ball((math.cos(b) * math.sin(a) * radius, -math.cos(b) * math.cos(a) * radius, sign * math.sin(b) * radius), .0085, STEEL, rings=3, segments=5))
    hull += [lathe([(.05, .325), (.055, .345), (.045, .36), (.0, .362)], STEEL, 16), lathe([(0, -.362), (.045, -.36), (.055, -.345), (.05, -.325)], STEEL, 16)]
    nozzle = [(.052, 0), (.06, .012), (.052, .03), (.044, .05), (.05, .075), (.056, .082), (.044, .084), (.034, .05), (0, .05)]
    for x, y, z in ((1, 0, .75), (-1, 0, .75), (1, -.5, -.75), (-1, -.5, -.75), (1, .5, -.75), (-1, .5, -.75)):
        out = Vector((x, y, z)).normalized()
        hull.append(move(lathe(nozzle, STEEL, 14), Matrix.Translation(out * .318) @ out.to_track_quat('Z', 'Y').to_matrix().to_4x4()))
    face = Matrix.Rotation(math.pi / 2, 4, 'X')
    hull.append(move(lathe([(.185, .27), (.19, .318), (.182, .334), (.17, .34), (.162, .352), (.15, .354), (.142, .346), (.138, .33), (.112, .326), (.106, .334), (.1, .33), (0, .326)], STEEL, 36), face))
    hull += [ball((math.sin(a) * .172, -.342, math.cos(a) * .172), .0085, STEEL, rings=3, segments=5) for a in (TAU * i / 8 for i in range(8))]
    core = [lathe([(.3195 + .0085 * math.cos(b), .0085 * math.sin(b) * 1.6) for b in (TAU * i / 8 for i in range(9))], STEEL, 40), move(lathe([(.138, .33), (.132, .338), (.12, .338), (.112, .328)], STEEL, 36), face), move(lathe([(.096, .33), (.088, .341), (.056, .341), (.05, .33)], STEEL, 32), face)]
    pupil = move(lathe([(.042, .328), (.036, .34), (.018, .347), (0, .349)], STEEL, 24), face)
    pupil.name = pupil.data.name = 'drone_pupil'
    return [box_uv(crisp(join(hull, 'drone_hull'), 40), 1.1), join(core, 'drone_core'), pupil]


def totem():
    """The drawing of src/render/totems.ts, 260 by 620, carved 3.4 m tall. The front is -Y."""
    scale, depth = 3.4 / 620, .72
    at = lambda x, y, lift=0: ((x - 130) * scale, -depth / 2 + lift, (620 - y) * scale)
    outlines = [[(64, 10), (112, 74), (148, 74), (196, 10), (222, 120), (214, 292), (46, 292), (38, 120)], [(56, 302), (204, 302), (226, 312), (222, 436), (208, 446), (52, 446), (38, 436), (34, 312)], [(24, 456), (236, 456), (244, 640), (16, 640)]]
    blocks = []
    for k, outline in enumerate(outlines):
        n, shrink = len(outline), (.0, .03, .0)[k]
        verts = [Vector(at(x, y)) + Vector((0, shrink, 0)) for x, y in outline] + [Vector(at(x, y)) + Vector((0, depth - shrink, 0)) for x, y in outline]
        faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1], *[(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]]
        block = make(verts, faces, STEEL, False)
        bake(block, ('TRIANGULATE', {}), ('REMESH', {'mode': 'VOXEL', 'voxel_size': .035}), ('SMOOTH', {'factor': .5, 'iterations': 3}))
        blocks.append(weather(block, .028, 3.2, k))
    core = box((0, 0, 1.6), (.8, .5, 2.8), STEEL, 0)
    bake(core, ('REMESH', {'mode': 'VOXEL', 'voxel_size': .06}))
    strokes = []
    circle = lambda cx, cy, r, a0, a1, n: [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
    for s in (-1, 1):
        strokes += [[(130 + s * 18, 98), (130 + s * 62, 40), (130 + s * 74, 110)], circle(130 + s * 42, 196, 24, .15, math.pi - .15, 10), circle(130 + s * 42, 196, 40, math.pi * 1.1, math.pi * 1.9, 12)]
    strokes += [[(130, 208), (114, 244), (130, 262), (146, 244), (130, 208)], circle(130, 372, 14, 0, TAU, 14), circle(130, 372, 34, 0, TAU, 24), circle(130, 372, 54, 0, TAU, 32),
                [(44, 520), (84, 520), (98, 494), (114, 552), (130, 470), (148, 566), (164, 500), (176, 520), (216, 520)]]
    carve = lambda radius, lift: join([tube([at(x, y, lift) for x, y in stroke], radius, STEEL, 8) for stroke in strokes])
    stone = join([*blocks, core])
    cutter = carve(.042, .005)
    bake(cutter, ('REMESH', {'mode': 'VOXEL', 'voxel_size': .016}), ('DECIMATE', {'ratio': .35}))
    bake(stone, ('BOOLEAN', {'operation': 'DIFFERENCE', 'object': cutter, 'solver': 'EXACT', 'use_self': True}))
    bpy.data.objects.remove(cutter)
    bake(stone, ('DECIMATE', {'ratio': min(1, 9000 / sum(len(p.vertices) - 2 for p in stone.data.polygons))}))
    crisp(paint(stone, STEEL), 40)
    stone.name = stone.data.name = 'totem_stone'
    glow = carve(.02, .035)
    glow.name = glow.data.name = 'totem_light'
    return [stone, glow]


def torii():
    red, black = 'C23A1E', '1E1A1E'
    parts = []
    for s in (-1, 1):
        lean = lambda z, s=s: s * (1.9 - .055 * z)
        parts += [tube([(lean(z), 0, z) for z in (.1, 1.5, 3, 4.6)], [.23, .22, .205, .19], red, 18), tube([(lean(z), 0, z) for z in (.05, .55)], [.275, .262], black, 18), tube([(lean(z), 0, z) for z in (4.36, 4.46)], .235, black, 18)]
    lift = lambda x: .034 * abs(x) ** 2.1
    beam = lambda half, z, tall, deep, shade, curve: grid(lambda u, v: ((2 * u - 1) * half * (1 + .02 * math.cos(v * TAU)), deep * (1 if math.cos(v * TAU + .785) > 0 else -1) * .5, z + (lift((2 * u - 1) * half) if curve else 0) + tall * (.5 if math.sin(v * TAU + .785) > 0 else -.5)), 18 if curve else 1, 4, shade, closed=False)
    parts += [beam(2.95, 4.72, .24, .42, red, True), beam(3.2, 4.93, .17, .58, black, True), beam(2.45, 3.72, .3, .24, red, False), box((0, 0, 4.22), (.42, .16, .66), black, .02), box((0, -.09, 4.22), (.3, .02, .54), 'E0A848', .01), *[box((s * 1.98, 0, 3.72), (.1, .36, .16), black, .02) for s in (-1, 1)]]
    # Close the ends of the beams.
    gate = join(parts, 'torii')
    bake(gate, ('WELD', {'merge_threshold': .0005}))
    import bmesh
    mesh = bmesh.new()
    mesh.from_mesh(gate.data)
    bmesh.ops.holes_fill(mesh, edges=[e for e in mesh.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    mesh.to_mesh(gate.data)
    mesh.free()
    return [crisp(gate, 40)]


def lantern():
    slab = lambda profile, seed: weather(bake(lathe(profile, STEEL, 6), ('WELD', {'merge_threshold': .001}), ('BEVEL', {'width': .018, 'segments': 2, 'angle_limit': .6})), .006, 9, seed)
    roof = grid(lambda u, v: (math.cos(u * TAU) * (.06 + .56 * v ** 1.25) * (1 + .1 * v * math.cos(u * TAU * 6)), math.sin(u * TAU) * (.06 + .56 * v ** 1.25) * (1 + .1 * v * math.cos(u * TAU * 6)), 1.96 - .34 * v ** .7 + .07 * v ** 3 * max(0, math.cos(u * TAU * 6))), 36, 8, STEEL, .05, True)
    posts = [box((math.cos(a) * .25, math.sin(a) * .25, 1.38), (.06, .06, .42), STEEL, .012, (0, 0, a)) for a in (TAU * i / 6 for i in range(6))]
    stone = [slab([(0, 0), (.42, 0), (.42, .1), (.34, .2), (0, .2)], 1), weather(lathe([(.17, .18), (.14, .3), (.13, .62), (.17, .68), (.17, .73), (.13, .79), (.14, .98), (.18, 1.04)], STEEL, 16), .008, 8, 2), slab([(0, 1.0), (.2, 1.02), (.37, 1.12), (.37, 1.2), (0, 1.2)], 3), *posts, slab([(0, 1.56), (.33, 1.56), (.33, 1.62), (0, 1.62)], 4), roof, lathe([(.07, 1.92), (.1, 1.98), (.06, 2.03), (.09, 2.1), (.05, 2.18), (0, 2.24)], STEEL, 14)]
    light = lathe([(0, 1.2), (.215, 1.2), (.215, 1.56), (0, 1.56)], STEEL, 6)
    light.name = light.data.name = 'lantern_light'
    return [crisp(join(stone, 'lantern_stone')), light]


def arches():
    result = []
    for name, missing, seed in (('arch', (), 1), ('arch_broken', (4, 5, 6, 7), 2)):
        dice, blocks = random.Random(seed), []
        rough = lambda at, size, turn: blocks.append(move(weather(bake(box((0, 0, 0), size, STEEL, .07, segments=1), ('SUBSURF', {'levels': 1, 'subdivision_type': 'SIMPLE'})), .05, 2.3, len(blocks) + seed * 40), Matrix.Translation(at) @ Euler(turn).to_matrix().to_4x4()))
        for s in (-1, 1):
            rough((s * 2.6, 0, .1), (1.6, 1.6, .5), (0, 0, 0))
            for k in range(4):
                rough((s * 2.6 + dice.uniform(-.03, .03), dice.uniform(-.04, .04), .72 + k * .72), (dice.uniform(1.05, 1.18), dice.uniform(1.1, 1.25), .74), (0, 0, dice.uniform(-.07, .07)))
        for k in range(13):
            if k not in missing:
                a = math.pi * k / 12
                rough((math.cos(a) * 2.6, 0, 3.4 + math.sin(a) * 2.6), (1.0, dice.uniform(1.0, 1.16), .72 if k != 6 else .9), (0, -a, 0))
        whole = join(blocks, name)
        bake(whole, ('DECIMATE', {'ratio': min(1, 3600 / sum(len(p.vertices) - 2 for p in whole.data.polygons))}))
        result.append(crisp(whole, 50))
    return result


def pagoda():
    red, wood, tile, plaster = '9C3420', '4A2418', '2E2C38', 'D8C0A0'
    parts, lights = [], []
    parts += [box((0, 0, .1), (7, 7, .9), '6C6468', .06), box((0, -3.9, 0), (2, 1.2, .5), '6C6468', .04)]
    for i in range(5):
        z, wide = .5 + i * 3.1, 1 - i * .13
        half = 2.4 * wide
        parts.append(box((0, 0, z + 1), (half * 1.86, half * 1.86, 2), plaster, 0))
        for turn in range(4):
            place = Matrix.Rotation(turn * math.pi / 2, 4, 'Z')
            parts += [move(box((x * half, -half, z + 1), (.24, .24, 2.1), red, 0), place) for x in (-1, -.34, .34)]
            parts += [move(box((0, -half, z + h), (half * 2, .16, .16), red, 0), place) for h in (.12, 1.92)]
            parts += [move(box((x * half * .68, -half * .965, z + 1), (.05, .06, 1.3), wood, 0), place) for x in (-1.16, -1, -.84, -.16, 0, .16, .84, 1, 1.16)]
            lights += [move(box((x * half * .68, -half * .94, z + 1), (half * .42, .04, 1.2), STEEL, 0), place) for x in (-1, 0, 1)]
            parts.append(move(box((0, -half * 1.18, z + .02), (half * 2.5, .08, .1), red, 0), place))
        # Four slopes, hollow and turned up at the corners.
        eave = 4.1 * wide

        def slope(u, v, z=z, eave=eave, half=half):
            side, along = int(u * 4) % 4, (u * 4) % 1
            reach = half * .62 + (eave - half * .62) * v
            corner = abs(2 * along - 1) ** 3
            p = Vector(((2 * along - 1) * reach * (1 + .05 * corner * v), -reach * (1 + .05 * corner * v), z + 3.15 - 1.15 * v ** .62 + .42 * corner * v ** 3))
            return Matrix.Rotation(side * math.pi / 2, 4, 'Z') @ p
        parts.append(grid(slope, 32, 5, lambda p: rgb(tile), .16, True))
    parts.append(lathe([(.5, 15.9), (.36, 16.2), (.12, 16.4), *[(r, 16.6 + k * .32 + d) for k in range(7) for r, d in ((.08, 0), (.3 - k * .02, .06), (.3 - k * .02, .12), (.08, .18))], (.1, 19.1), (.22, 19.4), (.1, 19.7), (0, 20)], 'C89038', 12))
    return [crisp(join(parts, 'pagoda')), join(lights, 'pagoda_light')]


def everything():
    return [*drone(), *totem(), *torii(), *lantern(), *arches(), *pagoda()]
