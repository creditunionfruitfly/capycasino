"""Small GLB writer for the original cast sculptures, skinning and keyframes."""
import json
import math
import struct
from pathlib import Path

OUTPUT = Path('public/assets/art/cast')
RIG = json.loads(Path('art/rig/skeleton.json').read_text())
PALETTE = json.loads(Path('art/palette.json').read_text())['swatches']
FORMATS = {5121: 'B', 5123: 'H', 5126: 'f'}
TYPES = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


def bounds(rows):
    return {'min': list(map(min, zip(*rows))), 'max': list(map(max, zip(*rows)))}


def linear_color(name):
    values = bytes.fromhex(PALETTE[name][1:])
    return tuple(round(255 * (((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 3294.6)) for v in values) + (255,)


class Glb:
    def __init__(self, bones):
        self.data = bytearray()
        self.names = [b[0] for b in bones]
        self.nodes = []
        self.origins = {}
        self.doc = {'asset': {'version': '2.0', 'generator': 'Capy Casino cast atelier'}, 'scene': 0,
                    'scenes': [{'nodes': [0]}], 'nodes': self.nodes, 'bufferViews': [], 'accessors': []}
        for name, parent, offset in bones:
            node = {'name': name, 'translation': offset}
            self.nodes.append(node)
            origin = self.origins.get(parent, (0, 0, 0))
            self.origins[name] = tuple(a + b for a, b in zip(origin, offset))
            if parent is not None:
                self.nodes[self.names.index(parent)].setdefault('children', []).append(len(self.nodes) - 1)

    def view(self, rows, dtype, target=None):
        while len(self.data) % 4:
            self.data.append(0)
        start = len(self.data)
        pack = struct.Struct('<' + FORMATS[dtype] * len(rows[0])).pack
        for row in rows:
            self.data.extend(pack(*row))
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(self.data) - start}
        if target:
            view['target'] = target
        views = self.doc['bufferViews']
        views.append(view)
        return len(views) - 1

    def accessor(self, rows, dtype=5126, target=None, **extras):
        items = self.doc['accessors']
        items.append({'bufferView': self.view(rows, dtype, target), 'componentType': dtype,
                      'type': TYPES[len(rows[0])], 'count': len(rows), **extras})
        return len(items) - 1

    def add_mesh(self, mesh, morphs=()):
        inverse = [(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1) for x, y, z in self.origins.values()]
        self.doc['skins'] = [{'inverseBindMatrices': self.accessor(inverse), 'joints': list(range(len(inverse))), 'skeleton': 0}]
        positions, normals, colors, joints, weights = zip(*mesh.vertices)
        attr = {'POSITION': self.accessor(positions, target=34962, **bounds(positions)),
                'NORMAL': self.accessor(normals, target=34962),
                'COLOR_0': self.accessor(colors, 5121, 34962, normalized=True),
                'JOINTS_0': self.accessor(joints, 5121, 34962),
                'WEIGHTS_0': self.accessor(weights, 5121, 34962, normalized=True)}
        primitive = {'attributes': attr, 'material': 0}
        self.doc['materials'] = [{'name': 'Palette', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}]
        item = {'name': 'Cast', 'primitives': [primitive]}
        if morphs:
            item.update(weights=[0] * len(morphs), extras={'targetNames': list(morphs)})
            primitive['targets'] = []
            for name in morphs:
                deltas = mesh.deltas[name]
                if not deltas:
                    raise ValueError(f'Empty morph {name}')
                indices, values = zip(*deltas)
                sparse = {'count': len(deltas), 'indices': {'bufferView': self.view([(i,) for i in indices], 5123), 'componentType': 5123},
                          'values': {'bufferView': self.view(values, 5126)}}
                primitive['targets'].append({'POSITION': len(self.doc['accessors'])})
                self.doc['accessors'].append({'componentType': 5126, 'type': 'VEC3', 'count': len(positions), 'sparse': sparse,
                                              **bounds([*values, (0, 0, 0)])})
        self.doc['meshes'] = [item]
        self.doc['scenes'][0]['nodes'].append(len(self.nodes))
        self.nodes.append({'name': 'Cast', 'mesh': 0, 'skin': 0})

    def write(self, name):
        self.doc['buffers'] = [{'byteLength': len(self.data)}]
        header = json.dumps(self.doc, separators=(',', ':'), allow_nan=False).encode()
        header += b' ' * (-len(header) % 4)
        self.data.extend(b'\0' * (-len(self.data) % 4))
        output = OUTPUT / name
        output.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header) + len(self.data), len(header), b'JSON')
                           + header + struct.pack('<I4s', len(self.data), b'BIN\0') + self.data)
        Path(str(output) + '.prov.yaml').write_text(
            "source: Original cast sculpture and choreography from art/rig/skeleton.json and art/palette.json\n"
            "tool: tools/art/cast/build.py\ndate: '2026-12-11'\nlicense: original\nauthor_role: artist\n")


class Sculpture:
    def __init__(self, glb):
        self.glb = glb
        self.vertices = []
        self.deltas = {name: [] for name in RIG['faceBlendshapes']}

    def tri(self, points, bone, color, morph=None):
        p, q, r = points
        u, v = [b-a for a, b in zip(p, q)], [b-a for a, b in zip(p, r)]
        n = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
        length = math.hypot(*n)
        if length < 1e-10:
            return
        normal = tuple(a/length for a in n)
        for point in points:
            for name, delta in (morph(point) if morph else {}).items():
                if any(delta):
                    self.deltas[name].append((len(self.vertices), delta))
            joint = bone(point) if callable(bone) else bone
            if isinstance(joint, str):
                joint = [(joint, 255)]
            joint = [(name, w) for name, w in joint if w]
            joints = [self.glb.names.index(name) for name, _ in joint]
            weights = [w for _, w in joint]
            self.vertices.append((point, normal, linear_color(color), tuple((joints + [0]*4)[:4]), tuple((weights + [0]*4)[:4])))

    def rings(self, bone, color, rings, morph=None):
        for a, b in zip(rings, rings[1:]):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                self.tri([a[i], b[i], b[j]], bone, color, morph)
                self.tri([a[i], b[j], a[j]], bone, color, morph)

    def loft(self, bone, color, sections, sides, morph=None):
        """Horizontal ellipses ordered from sole to crown."""
        self.rings(bone, color, [[(x + rx*math.cos(i*math.tau/sides), y, z + rz*math.sin(i*math.tau/sides))
                                 for i in range(sides)] for x, y, z, rx, rz in sections], morph)

    def oval(self, bone, color, center, size, sides=8, bands=4, morph=None):
        x, y, z = center
        w, h, d = size
        sections = []
        for j in range(bands+1):
            angle = math.pi*j/bands - math.pi/2
            sections.append((x, y+h*math.sin(angle), z, w*math.cos(angle), d*math.cos(angle)))
        self.loft(bone, color, sections, sides, morph)

    def box(self, bone, color, center, size, angle=0, morph=None):
        x, y, z = center
        w, h, d = size
        def corner(a, b, c):
            return (x + a*w*math.cos(angle)-b*h*math.sin(angle), y + a*w*math.sin(angle)+b*h*math.cos(angle), z+c*d)
        points = [corner(*v) for v in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        for a,b,c,d in [(0,3,2,1),(4,5,6,7),(0,4,7,3),(1,2,6,5),(3,7,6,2),(0,1,5,4)]:
            self.tri([points[a], points[b], points[c]], bone, color, morph)
            self.tri([points[a], points[c], points[d]], bone, color, morph)
