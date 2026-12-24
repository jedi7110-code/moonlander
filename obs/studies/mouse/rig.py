"""Blender: hang the source on its bones once (heat weights) and keep the result for shape.py. args: OUT.npz"""
import os
import sys
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape

to = lambda v: (v[0] / 10, -v[2] / 10, v[1] / 10)                              # centimetre-ish units: heat needs no tiny numbers


def main(out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, t, uv, eye = shape.source()
    me = bpy.data.meshes.new('mouse')
    me.from_pydata([to(v) for v in p], [], t.tolist())
    me.update()
    o = bpy.data.objects.new('mouse', me)
    bpy.context.collection.objects.link(o)
    a = bpy.data.armatures.new('rig')
    r = bpy.data.objects.new('rig', a)
    bpy.context.collection.objects.link(r)
    bpy.context.view_layer.objects.active = r
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, e in shape.bones():
        b = a.edit_bones.new(n)
        b.head, b.tail = to(h), to(e)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.select_set(True)
    r.select_set(True)
    bpy.context.view_layer.objects.active = r
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in o.vertex_groups]
    w = np.zeros((len(p), len(names)), np.float32)
    for v in o.data.vertices:
        for g in v.groups:
            w[v.index, g.group] = g.weight
    print('>> bare points', int((w.sum(1) < .01).sum()), 'of which eyes', int((eye != 0).sum()))
    w[eye != 0] = 0
    w[eye != 0, names.index('head')] = 1
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    np.savez_compressed(out, w=w, names=np.array(names))


main(sys.argv[sys.argv.index('--') + 1])
