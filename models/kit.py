"""Modelling kit: painted primitives, fused into soft volumes or left crisp, merged into one mesh per part."""
import math
import random

import bpy
from mathutils import Euler, Matrix, Vector

TAU = math.tau


def rgb(code):
    channel = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(channel(int(code[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)


def make(verts, faces, color, smooth=True):
    """color: a hex code, or a function of the vertex position returning one from rgb()."""
    mesh = bpy.data.meshes.new('part')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('part', mesh)
    bpy.context.collection.objects.link(obj)
    if smooth:
        mesh.shade_smooth()
    return paint(obj, color)


KINDS = {'plain': 0, 'fur': 1, 'cloth': 2, 'leather': 3, 'shiny': 4, 'glow': 5}


def paint(obj, color, kind=None):
    """Every part carries three layers for the painted materials: its colour, its kind, and the lie of its fur."""
    mesh = obj.data
    fetch = lambda name, form: mesh.attributes.get(name) or mesh.attributes.new(name, form, 'POINT')
    layer, sort, _ = fetch('Color', 'FLOAT_COLOR'), fetch('Kind', 'FLOAT'), fetch('Strand', 'FLOAT_VECTOR')
    flat = rgb(color) if isinstance(color, str) else None
    for i, vertex in enumerate(mesh.vertices):
        layer.data[i].color = flat or color(vertex.co)
        if kind:
            sort.data[i].value = KINDS[kind]
    mesh.color_attributes.active_color = mesh.color_attributes['Color']
    return obj


def of(obj, kind, comb=None):
    """Sets a part's kind. comb(position) -> (angle around the flow, distance along it) lays its fur."""
    for i, vertex in enumerate(obj.data.vertices):
        obj.data.attributes['Kind'].data[i].value = KINDS[kind]
        if comb:
            around, along = comb(vertex.co)
            obj.data.attributes['Strand'].data[i].vector = (math.cos(around) * 9, math.sin(around) * 9, along * 9)
    return obj


def bake(obj, *modifiers):
    """Applies (type, settings) modifiers in order."""
    for kind, settings in modifiers:
        modifier = obj.modifiers.new(kind, kind)
        for key, value in settings.items():
            setattr(modifier, key, value)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph), depsgraph=depsgraph)
    obj.modifiers.clear()
    obj.data = mesh
    return obj


def join(parts, name=None):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    if name:
        obj.name = obj.data.name = name
    return obj


def move(obj, matrix):
    obj.data.transform(matrix)
    return obj


def ball(at, radii, color, turn=(0, 0, 0), rings=12, segments=20):
    if not isinstance(radii, tuple):
        radii = (radii,) * 3
    place = Matrix.Translation(at) @ Euler(turn).to_matrix().to_4x4()
    verts = [place @ Vector((0, 0, radii[2]))]
    for i in range(1, rings):
        a = math.pi * i / rings
        verts += [place @ Vector((math.sin(a) * math.cos(b) * radii[0], math.sin(a) * math.sin(b) * radii[1], math.cos(a) * radii[2])) for b in (TAU * j / segments for j in range(segments))]
    verts.append(place @ Vector((0, 0, -radii[2])))
    last, faces = len(verts) - 1, []
    for j in range(segments):
        k = (j + 1) % segments
        faces.append((0, 1 + j, 1 + k))
        for i in range(rings - 2):
            a, b = 1 + i * segments, 1 + (i + 1) * segments
            faces.append((a + j, b + j, b + k, a + k))
        base = 1 + (rings - 2) * segments
        faces.append((base + j, last, base + k))
    return make(verts, faces, color)


def tube(path, radii, color, segments=10, flat=1):
    """A swept tube with rounded ends. flat squashes its section; radii is one radius or one per point."""
    points = [Vector(p) for p in path]
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(points)
    ends = lambda p, q, r: [(p + (p - q).normalized() * r * math.sin(a), r * math.cos(a)) for a in (1.5, 1, .5)]
    line = ends(points[0], points[1], radii[0]) + list(zip(points, radii)) + ends(points[-1], points[-2], radii[-1])[::-1]
    verts, faces, side = [], [], None
    for i, (point, radius) in enumerate(line):
        ahead = (line[min(i + 1, len(line) - 1)][0] - line[max(i - 1, 0)][0]).normalized()
        side = (side - ahead * side.dot(ahead)).normalized() if side else ahead.orthogonal().normalized()
        up = ahead.cross(side)
        verts += [point + side * math.cos(a) * radius + up * math.sin(a) * radius * flat for a in (TAU * j / segments for j in range(segments))]
    for i in range(len(line) - 1):
        for j in range(segments):
            k = (j + 1) % segments
            faces.append((i * segments + j, i * segments + k, (i + 1) * segments + k, (i + 1) * segments + j))
    faces += [tuple(range(segments))[::-1], tuple(range((len(line) - 1) * segments, len(line) * segments))]
    return make(verts, faces, color)


def grid(surface, columns, rows, color, thickness=0, closed=False):
    """surface(u, v) -> position, with u and v in 0..1."""
    span = columns if closed else columns + 1
    verts = [Vector(surface(i / columns, j / rows)) for j in range(rows + 1) for i in range(span)]
    faces = [(j * span + i, j * span + (i + 1) % span, (j + 1) * span + (i + 1) % span, (j + 1) * span + i) for j in range(rows) for i in range(columns)]
    obj = make(verts, faces, color)
    return bake(obj, ('SOLIDIFY', {'thickness': thickness, 'offset': 0})) if thickness else obj


def lathe(profile, color, segments=28, center=(0, 0), squash=1):
    """profile: (radius, height) pairs from bottom to top."""
    n = len(profile) - 1
    return grid(lambda u, v: (center[0] + math.cos(u * TAU) * profile[round(v * n)][0], center[1] + math.sin(u * TAU) * profile[round(v * n)][0] * squash, profile[round(v * n)][1]), segments, n, color, closed=True)


def box(at, size, color, bevel=.01, turn=(0, 0, 0), segments=2):
    x, y, z = (s / 2 for s in size)
    place = Matrix.Translation(at) @ Euler(turn).to_matrix().to_4x4()
    verts = [Vector((i, j, k)) for k in (-z, z) for j in (-y, y) for i in (-x, x)]
    obj = make(verts, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], color, False)
    if bevel:
        bake(obj, ('BEVEL', {'width': bevel, 'segments': segments, 'limit_method': 'NONE'}))
        obj.data.shade_smooth()
    obj.data.transform(place)
    return paint(obj, color)


def ring(at, radius, thickness, color, turn=(0, 0, 0), segments=28, sides=10, flat=1):
    place = Matrix.Translation(at) @ Euler(turn).to_matrix().to_4x4()
    return grid(lambda u, v: place @ Vector((math.cos(u * TAU) * (radius + thickness * math.cos(v * TAU)), math.sin(u * TAU) * (radius + thickness * math.cos(v * TAU)), thickness * flat * math.sin(v * TAU))), segments, sides, color, closed=True)


def fuse(parts, voxel, color, faces=None, relax=4):
    """Melts overlapping parts into one skin, as clay would, then thins it to `faces` triangles."""
    obj = join(parts)
    steps = [('REMESH', {'mode': 'VOXEL', 'voxel_size': voxel, 'use_smooth_shade': True}), ('SMOOTH', {'factor': .5, 'iterations': relax})]
    bake(obj, *steps)
    if faces:
        bake(obj, ('DECIMATE', {'ratio': min(1, faces / max(1, sum(len(p.vertices) - 2 for p in obj.data.polygons)))}))
    obj.data.shade_smooth()
    return paint(obj, color)
