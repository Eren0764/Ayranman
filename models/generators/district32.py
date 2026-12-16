"""AEGIS street kit. Blender 4.5: -b --factory-startup --threads 2 --python-exit-code 1 --python district32.py
Game axes are X, height, Z in metres. Only the two fixture collections go into the game.
"""
from pathlib import Path
import math
import json
import bpy
import bmesh
from mathutils import Vector

out = Path(__file__).resolve().parents[1] / "blender/v32/district"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
palette = {
    "Gunmetal": 0x243441, "Ink": 0x11202D, "Edge": 0x546776, "Porcelain": 0xDDE1D6,
    "Copper": 0xF47D33, "Oak": 0xC47843, "Teak": 0xA35831, "Stone": 0x98948D,
    "Cobalt": 0x174675, "Azure": 0x285F90, "Scarlet": 0xC43B2B, "Red oxide": 0x8B281F,
    "Nickel": 0xBCC5C7, "Brass": 0xE2B367, "Gasket": 0x121B23, "Slate": 0x30485D,
}
materials = {}
for name, code in palette.items():
    material = materials[name] = bpy.data.materials.new(name)
    rgb = [(code >> shift & 255) / 255 for shift in (16, 8, 0)]
    material.diffuse_color = tuple(((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in rgb) + (1,)
    material.metallic = .55 if name in ("Nickel", "Brass", "Edge") else .05
    material.roughness = .33 if name in ("Nickel", "Brass", "Scarlet", "Cobalt") else .62


def collection(name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


def section(name, points, centre, span, color, axis='z', bevel=0):
    """Extrude a profile along one street axis. Keep the profiles editable in Blender."""
    def map_point(p, q, d):
        if axis == 'y':
            return (p, -q, d)
        if axis == 'x':
            return (d, -p, q)
        return (p, -d, q)
    n = len(points)
    verts = [map_point(x, y, d) for d in (-span / 2, span / 2) for x, y in points]
    faces = [list(range(n)), list(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    model = bpy.data.objects.new(name, mesh)
    model.location = (centre[0], -centre[2], centre[1])
    target.objects.link(model)
    mesh.materials.append(materials[color])
    if bevel:
        edge = model.modifiers.new("Rolled edges", 'BEVEL')
        edge.width, edge.segments = bevel, 1
    return model


def box(name, x, y, z, width, height, depth, color, bevel=0):
    w, h = width / 2, height / 2
    return section(name, [(-w, -h), (w, -h), (w, h), (-w, h)], (x, y, z), depth, color, bevel=bevel)


def export(group):
    # Store only one copy of coincident coordinates, but split the normal at each
    # hard edge. Triangle indices remain editable by the in-game fracture system.
    coords, paints = {}, {}
    graph = bpy.context.evaluated_depsgraph_get()
    for model in group.objects:
        obj = model.evaluated_get(graph)
        mesh = obj.data
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            tint = palette[mesh.materials[tri.material_index].name]
            corners, indices = paints.setdefault(tint, ({}, []))
            for vi in tri.vertices:
                x, y, z = obj.matrix_world @ mesh.vertices[vi].co
                key = tuple(round(v * 1000) for v in (x, z, -y))
                ref = coords.setdefault(key, len(coords))
                normal = tuple(round(v * 10000) for v in tri.normal)
                indices.append(corners.setdefault((ref, normal), len(corners)))
    parts = [[color, [k[0] for k in vertices], indices] for color, (vertices, indices) in paints.items()]
    print(group.name, len(group.objects), "parts,", sum(len(g[2]) for g in parts) // 3, "triangles")
    return [[v for p in coords for v in p], parts]


# Metro M6 shelter. The street is on the left (-X). The route plates, lighting
# strips and transparent windbreak keep their existing shared in-game materials.
target = shelter = collection("M6 / platform")
section("Chamfered plinth", [(-1.23, -3.18), (-1.06, -3.35), (1.2, -3.35),
        (1.2, 3.35), (-1.06, 3.35), (-1.23, 3.18)], (0, .095, 0), .18, "Stone", 'y')
section("Wing canopy", [(-1.24, 3.12), (-1.24, 3.21), (-1.08, 3.21),
        (-.75, 3.13), (.92, 3.13), (1.22, 3.19), (1.22, 2.96),
        (.88, 2.93), (-.8, 2.93)], (0, 0, 0), 6.82, "Gunmetal")
section("Enamel eave", [(-1.25, 3.13), (-1.25, 3.26), (-1.10, 3.26),
        (-.80, 3.16), (-.80, 3.09), (-1.06, 3.13)], (0, 0, 0), 6.84, "Copper")
box("Gutter", 1.168, 3.194, 0, .136, .075, 6.82, "Edge")
for i in range(3):
    box("Roof cassette", .05, 3.145, 2.15 * (i - 1), 1.57, .034, 2.07, "Slate")
box("Lower glazing rail", .90, .315, 0, .10, .145, 6.15, "Gunmetal")
for side in (-1, 1):
    section("Map case", [(-.94, .245), (-.94, 2.75), (-.77, 2.96), (.94, 2.96),
            (.94, .245), (.86, .17), (-.86, .17)], (0, 0, side * 3.07), .14, "Gunmetal")
    box("Enamel spine", -.948, 1.542, side * 3.07, .034, 2.32, .155, "Copper")
    box("Case foot", 0, .265, side * 3.07, 1.85, .162, .204, "Edge")
    box("Glazing post", .898, 1.55, side * 1.11, .13, 2.82, .117, "Gunmetal")
    section("Cast armrest", [(.08, .18), (.23, .18), (.33, .71), (.66, .71),
            (.66, .18), (.77, .18), (.77, 1.21), (.67, 1.21), (.60, .82),
            (.04, .82), (-.02, .92), (-.03, .76), (.18, .73)],
            (0, 0, side * 1.83), .092, "Gunmetal")
    box("Arm cap", .294, .936, side * 1.83, .67, .061, .115, "Edge")
    box("Arm support", .11, .858, side * 1.83, .083, .166, .081, "Gunmetal")
for i in range(4):
    box("Seat slat", .105 + .153 * i, .749, 0, .140, .077, 4.7, "Oak" if i % 2 == 0 else "Teak")
for i in range(3):
    box("Back slat", .599 + .021 * i, .943 + .127 * i, 0, .071, .109, 4.7,
        "Oak" if i % 2 == 0 else "Teak").rotation_euler.y = .16
box("Seat stringer", .171, .677, 0, .153, .08, 4.58, "Gunmetal")

# Newspaper vending machine and pillar mailbox. The game places the two
# signs using the same transform as the paired cabinets (+Z is the front).
target = corner = collection("Daily / post")
mail, news = -.342, .342
for x, body, trim in [(mail, "Cobalt", "Azure"), (news, "Scarlet", "Red oxide")]:
    box("Cast shoe", x, .063, 0, .56, .123, .479, "Gunmetal", .021)
    box("Pedestal", x, .292, 0, .435, .38, .371, body)
    box("Kick rail", x, .426, 0, .51, .084, .45, trim)
    box("Cabinet", x, .832 if x == mail else .87, 0, .612, .786 if x == mail else .861, .508, body, .027)
    box("Door seam", x, .861, .254, .55, .773, .018, "Gasket")
    box("Access door", x, .866, .263, .531, .748, .021, body, .008)
    for y in (.607, .98):
        box("Knuckle", x - .264, y, .271, .032, .127, .05, "Nickel")
    box("Rear service panel", x, .818, -.256, .474, .609, .018, trim)
    for y in (.985, 1.042, 1.099):
        box("Louvre", x, y, -.274, .379, .017, .024, "Ink")
# Curved mail chute with a projecting flap, label rail, foot, lock and handle.
arch = [(-.264, 1.222)] + [(.264 * math.cos(angle * math.pi / 12),
        1.222 + .264 * math.sin(angle * math.pi / 12)) for angle in range(11, -1, -1)]
section("Mailbox vault", arch, (mail, 0, 0), .618, "Cobalt", 'x')
box("Slot frame", mail, 1.124, .268, .527, .203, .045, "Azure")
box("Deep slot", mail, 1.112, .294, .458, .124, .016, "Gasket")
box("Intake lip", mail, 1.049, .317, .46, .021, .055, "Nickel")
section("Rain shield", [(.251, 1.244), (.251, 1.266), (.343, 1.213), (.343, 1.18)],
        (mail, 0, 0), .546, "Azure", 'x')
box("Key plate", mail, .621, .283, .089, .096, .022, "Nickel")
box("Key slot", mail, .621, .295, .012, .048, .004, "Gasket")
# Folded visor and a deep graphite bezel around the newspaper display.
section("Daily hood", [(-.267, 1.267), (-.268, 1.355), (.095, 1.355), (.346, 1.307),
        (.346, 1.272), (.26, 1.26)], (news, 0, 0), .642, "Scarlet", 'x')
box("Display bezel", news, .974, .274, .555, .612, .029, "Gasket")
box("Handle recess", news, .587, .274, .493, .129, .028, "Red oxide")
for sign in (-1, 1):
    box("Pull bracket", news + sign * .161, .594, .301, .037, .058, .078, "Gunmetal")
box("Pull", news, .594, .338, .362, .043, .048, "Nickel", .009)
box("Coin plate", news + .221, .588, .295, .05, .095, .023, "Brass")
box("Coin slot", news + .221, .592, .309, .009, .049, .01, "Ink")

data = {"metro": export(shelter), "corner": export(corner)}
(Path(__file__).resolve().parents[1] / 'generated' / "district32-data.js").write_text(
    "// Generated by district32.py in Blender. Coordinates in millimetres.\nexport default " +
    json.dumps(data, separators=(',', ':')) + "\n", encoding="utf-8")

# A studio display in the editable master. Decals and glass are layered by
# the game, so leave their mounting positions accessible for inspection here.
for o in corner.objects:
    o.location.x -= 2.45
    o.location.y -= 2.6
    o.rotation_euler.z -= math.pi / 2
    # Match the rotation of the pair around its shared pivot.
    dx, dy = o.location.x + 2.45, o.location.y + 2.6
    o.location.x, o.location.y = dy - 2.45, -dx - 2.6
target = collection("Studio")
box("Street", 0, -.048, 0, 50, .09, 50, "Stone")
bpy.ops.object.camera_add(location=(-10.8, -8.6, 5.3))
cam = scene.camera = bpy.context.object
cam.rotation_euler = (Vector((-.5, -.27, 1.53)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 8.46
bpy.ops.object.light_add(type='AREA', location=(-5, -4.5, 9.5))
key = bpy.context.object
key.data.energy, key.data.shape, key.data.size = 1350, 'DISK', 5.4
key.rotation_euler = (Vector((0, 0, 1)) - key.location).to_track_quat('-Z', 'Y').to_euler()
scene.world = bpy.data.worlds.new("Cloud")
scene.world.color = (.4, .45, .55)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.device = 'CPU'
scene.render.resolution_x, scene.render.resolution_y = 1032, 720
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(out / 'district32.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'district32.blend'))
bpy.ops.render.render(write_still=True)
