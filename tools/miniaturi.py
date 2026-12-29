"""Pozele mici ale clădirilor faimoase, randate în Blender (pip install bpy) din modelele din tools/repere.py.

  python tools/miniaturi.py <modele.pkl> <folder> [cheie ...] [--probe]
  python tools/miniaturi.py <modele.pkl> <folder> --foaie     (pune pozele într-una singură: public/sprite/mini.webp și src/mini.json)
"""
import sys, os, math, pickle, bpy, numpy as np, mapbox_earcut as ec, shapely
from mathutils import Vector
from PIL import Image
args = [a for a in sys.argv[1:] if not a.startswith('--')]; PROBE = '--probe' in sys.argv
MODELE, OUT = pickle.load(open(args[0], 'rb')), args[1]
if '--foaie' in sys.argv:
    import json
    from PIL import ImageFilter
    C, COL = 192, 7; ch = [k for k in MODELE if os.path.exists(f'{OUT}/{k}.png')]; F = Image.new('RGBA', (C*COL, C*-(-len(ch)//COL)))
    for n, k in enumerate(ch):
        a = np.asarray(Image.open(f'{OUT}/{k}.png').convert('RGBA')).astype(float); S = a.shape[0]; plin = a[..., 3] > 232; plin &= a[..., :3].max(2) > 46; y, x = np.where(plin); x0, x1, y1 = x.min(), x.max(), y.max(); y0 = y.min()
        L = max(x1-x0, y1-y0)*1.1; cx, jos = (x0+x1)/2, y1+L*.05; sx, sy = cx-L/2, jos-L                                     # obiectul stă pe marginea de jos
        yy, xx = np.mgrid[:S, :S]; m = np.minimum(np.minimum(xx-sx, sx+L-xx), sy+L-yy)/(L*.16); umbra = ~plin; a[..., 3] = np.where(umbra, a[..., 3]*np.clip(m, 0, 1)**.8, a[..., 3])   # umbra se stinge înainte de margine
        im = Image.fromarray(a.astype('u1'), 'RGBA').crop((round(sx), round(sy), round(sx+L), round(sy+L))).resize((C, C), Image.LANCZOS); F.paste(im, (n % COL*C, n//COL*C))
    F.save('public/sprite/mini.webp', quality=88, alpha_quality=90, method=6); json.dump(dict(c=C, col=COL, chei=ch), open('src/mini.json', 'w')); print(len(ch), F.size, os.path.getsize('public/sprite/mini.webp')); sys.exit()
def lin(h): return tuple((x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in (int(h[i:i+2], 16)/255 for i in (1, 3, 5)))+(1,)
def material(nume, rough=.8, spec=.25):
    m = bpy.data.materials.new(nume); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    a = n.new('ShaderNodeVertexColor'); a.layer_name = 'c'; m.node_tree.links.new(a.outputs[0], b.inputs['Base Color']); return m
def obiect(V, F, K, m, neted=False):
    me = bpy.data.meshes.new('o'); V, F = np.vstack(V).astype('f4'), np.vstack(F).astype('i4'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i4')); me.polygons.foreach_set('loop_total', np.full(len(F), 3, 'i4')); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.vstack(K).astype('f4').ravel())
    me.update(calc_edges=True); me.materials.append(m); o = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(o)
    if neted: me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    return o
def prisme(P):
    V, F, K, n = [], [], [], 0; W = [[], [], [], 0]; xs = np.vstack([np.asarray(p[0].bounds).reshape(2, 2) for p in P if p[4] != 'culcat']); mare = np.ptp(xs, 0).max(); pas = max(3.2, mare/24)
    for i_, (g, z0, z1, c, fel) in enumerate(P):
        z1 += i_ % 9*.011*min(1, mare/60); i0 = len(V); g = shapely.geometry.polygon.orient(g); c = lin(c); rs = [np.asarray(r.coords)[:-1, :2] for r in (g.exterior, *g.interiors)]; v = np.vstack(rs); f = ec.triangulate_float64(v, np.cumsum([len(r) for r in rs]).astype('u4')).reshape(-1, 3).astype('i4')
        for z in (z1,): V.append(np.c_[v, np.full(len(v), z)]); K.append(np.tile(c, (len(v), 1))); F.append(f+n); n += len(v)
        for r in rs:
            k = len(r); q = np.roll(r, -1, 0); w = np.empty((4*k, 3)); w[0::4] = np.c_[r, np.full(k, z0)]; w[1::4] = np.c_[q, np.full(k, z0)]; w[2::4] = np.c_[q, np.full(k, z1)]; w[3::4] = np.c_[r, np.full(k, z1)]
            i = np.arange(k)*4; V.append(w); F.append(np.vstack([np.c_[i, i+1, i+2], np.c_[i, i+2, i+3]])+n); K.append(np.tile(c, (4*k, 1))); n += 4*k
            if fel == 'culcat': continue
            if fel != 'zid' or z1-z0 < 4.6 or g.area < 28: continue
            et = max(3.6, pas*1.05, (z1-z0)/9); ne = max(1, int((z1-z0-.8)/et)); et = (z1-z0-.6)/ne  # ferestre
            for a, b in zip(r, q):
                d = b-a; L = np.hypot(*d)
                if L < pas*.9: continue
                d = d/L; nn = np.array([d[1], -d[0]]); m = max(1, int(L/pas)); s = L/m
                for e in range(ne):
                    for j in range(m):
                        x = a+d*(s*(j+.5)-pas*.21)+nn*.05; y = x+d*pas*.42; h = z0+.5+et*(e+.24); H = h+et*.56
                        W[0].append([(*x, h), (*y, h), (*y, H), (*x, H)]); W[1].append([(W[3], W[3]+1, W[3]+2), (W[3], W[3]+2, W[3]+3)]); W[2].append([lin('#51616F')]*4); W[3] += 4
        if fel == 'culcat':                       # conturul stă în picioare: (x, z), gros pe y
            q = shapely.geometry.polygon.orient(g); v = np.asarray(q.exterior.coords)[:-1]; f = ec.triangulate_float64(v, np.array([len(v)], 'u4')).reshape(-1, 3).astype('i4'); V.append(np.c_[v, np.full(len(v), z0)]); K.append(np.tile(c, (len(v), 1))); F.append(f+n); n += len(v)
            for i in range(i0, len(V)): V[i] = V[i][:, [0, 2, 1]]
    obiect(V, F, K, material('zid'))
    if W[3]: obiect(W[0], W[1], W[2], material('geam', .25, .6))
    return xs.min(0), xs.max(0), max(p[0].bounds[3] if p[4] == 'culcat' else p[2] for p in P)
def scena(P, fata, cale, px, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); lo, hi, H = prisme(P); c = (lo+hi)/2; R = float(np.hypot(*(hi-lo)))/2; s = bpy.context.scene
    a = math.radians(fata-26)                    # camera stă puțin într-o parte față de fața clădirii
    def spre(d): return Vector(d).to_track_quat('Z', 'Y').to_euler()
    el = math.radians(33); d = np.array([math.sin(a)*math.cos(el), math.cos(a)*math.cos(el), math.sin(el)]); D = max(R, H)*14; t = np.array([*c, H*.42])
    k = bpy.data.cameras.new('c'); k.lens = 180; k.clip_end = 1e5; k.sensor_width = 36; o = bpy.data.objects.new('c', k); s.collection.objects.link(o); o.location = t+d*D; o.rotation_euler = spre(d); s.camera = o
    r = np.array([-math.cos(a), math.sin(a), 0]); u = np.cross(d, r)*-1; u = u if u[2] > 0 else -u; Q = np.array([(x, z, y) if f == 'culcat' else (x, y, z) for g, z0, z1, _, f in P for x, y in np.asarray(g.exterior.coords)[:, :2] for z in (z0, z1)])-t; k.lens = 36*D/(2.16*max(np.abs(Q@r).max(), np.abs(Q@u).max()))
    b = a+math.radians(68); e = math.radians(44); l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.4; l.angle = math.radians(5); l.color = (1, .93, .82); o = bpy.data.objects.new('s', l); s.collection.objects.link(o); o.rotation_euler = spre((math.sin(b)*math.cos(e), math.cos(b)*math.cos(e), math.sin(e)))
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = lin('#DCE6F7'); w.node_tree.nodes['Background'].inputs[1].default_value = .72
    if not PROBE:                                 # umbra moale de sub clădire
        z = R*4; o = obiect([np.array([(c[0]-z, c[1]-z, 0), (c[0]+z, c[1]-z, 0), (c[0]+z, c[1]+z, 0), (c[0]-z, c[1]+z, 0)])], [np.array([(0, 1, 2), (0, 2, 3)])], [np.array([(.5, .5, .5, 1)]*4)], material('jos')); o.is_shadow_catcher = True
    s.render.engine = 'CYCLES'; y = s.cycles; y.device = 'CPU'; y.samples = spp; y.use_denoising = True; y.max_bounces = 3; y.use_adaptive_sampling = True; y.adaptive_threshold = .05; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('FIRE', 2)); s.render.resolution_x = s.render.resolution_y = px; s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.view_settings.exposure = .08; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = cale; bpy.ops.render.render(write_still=True)
chei = args[2:] or list(MODELE)
for k in chei:
    P, fata = MODELE[k]
    if PROBE:
        for i in range(4): scena(P, i*90+20, f'{OUT}/{k}-{i}.png', 190, 6)
        continue
    scena(P, fata, f'{OUT}/{k}.png', int(os.environ.get('PX', 420)), int(os.environ.get('SPP', 36)))
