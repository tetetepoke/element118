// Builds Ferrion: city meshes, roots, buildings, machines, iron things for Fe LINK, people,
// creatures, records and the boss arena. Placement only; what happens is decided in ../main.ts.
import * as THREE from 'three';
import { caveWallLife } from '../../world/caveLife';
import { ColliderWorld } from '../../world/colliders';
import { buildCityMeshes, heightAt, ZONES, SPOTS, CORRIDORS, CHASM, WATER, vnoise } from './city';
import { Critter, buildMiniBot, buildGuardian } from './actors';
import { Magnet } from './magnet';

export type ThingKind = 'node' | 'obstacle' | 'npc' | 'device' | 'scan' | 'record' | 'pad' | 'hook' | 'slot' | 'lamp';
export interface Thing {
  id: string;
  kind: ThingKind;
  mat: string;
  pos: THREE.Vector3;
  r: number;
  obj?: THREE.Object3D;
  give?: string[];
  colliders?: string[];
  broken?: boolean;
  label?: string;
  /** hook: where it leads */
  to?: THREE.Vector3;
}
export interface LightSpot { pos: THREE.Vector3; color: number; power: number; city?: boolean }

const std = (c: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const g = (x: number, z: number) => heightAt(x, z);

export function buildWorld() {
  const root = new THREE.Group();
  const colliders = new ColliderWorld();
  const things: Thing[] = [];
  const lights: LightSpot[] = [];
  const critters: Critter[] = [];
  const updaters: ((t: number, dt: number) => void)[] = [];
  const magnet = new Magnet(root, colliders, g);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const { floor, ceiling } = buildCityMeshes();
  root.add(floor, ceiling);

  const box = (id: string, x: number, z: number, w: number, h: number, d: number, mat: THREE.Material, o: { rot?: number; y?: number; collide?: boolean; tags?: string[] } = {}) => {
    const y = o.y ?? g(x, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.rotation.y = -(o.rot ?? 0);
    root.add(m);
    if (o.collide !== false) colliders.add({ id, kind: 'box', x, z, hx: w / 2, hz: d / 2, rot: o.rot ?? 0, bottom: y - 2, top: y + h, tags: o.tags, model: m });
    return m;
  };
  const cyl = (id: string, x: number, z: number, r: number, h: number, mat: THREE.Material, o: { y?: number; collide?: boolean; seg?: number; top?: number } = {}) => {
    const y = o.y ?? g(x, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(o.top ?? r, r, h, o.seg ?? 12), mat);
    m.position.set(x, y + h / 2, z);
    root.add(m);
    if (o.collide !== false) colliders.add({ id, kind: 'cyl', x, z, r, bottom: y - 2, top: y + h, model: m });
    return m;
  };
  // street lamps: dark until the city's power comes back (city: true)
  const lampHeads: THREE.MeshStandardMaterial[] = [];
  const lamp = (x: number, z: number, opts: { h?: number; color?: number; city?: boolean; broken?: boolean; id?: string } = {}) => {
    const h = opts.h ?? 3.4, color = opts.color ?? 0xffc070;
    cyl(`lp_${x}_${z}`, x, z, 0.08, h, std(0x3a3a3e, { metalness: 0.6 }), { collide: false, seg: 6 });
    const mat = std(0x6a6050, { emissive: color, emissiveIntensity: opts.city ? 0 : 2.2 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), mat);
    b.position.set(x, g(x, z) + h + 0.1, z);
    root.add(b);
    if (opts.city) { lampHeads.push(mat); mat.userData.color = color; }
    lights.push({ pos: b.position.clone(), color, power: opts.city ? 0 : 1.8, city: opts.city });
    if (opts.id) things.push({ id: opts.id, kind: 'lamp', mat: 'iron', pos: new THREE.Vector3(x, g(x, z), z), r: 1.6, obj: b, label: '消えた街灯' });
    return b;
  };
  const record = (id: string, x: number, z: number, label: string, y?: number) => {
    const yy = y ?? g(x, z);
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.85 }));
    m.position.set(x, yy + 1.1, z);
    root.add(m);
    updaters.push((t) => { m.rotation.y = t * 1.5; m.position.y = yy + 1.1 + Math.sin(t * 2 + x) * 0.06; });
    things.push({ id, kind: 'record', mat: 'stone', pos: new THREE.Vector3(x, yy, z), r: 1.7, obj: m, label });
  };
  const node = (id: string, mat: string, give: string, x: number, z: number, color: number, label: string, y?: number) => {
    const grp = new THREE.Group();
    const m = std(color, { metalness: 0.3, roughness: 0.6 });
    for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + rnd() * 0.25, 0), m); k.position.set((rnd() - 0.5) * 1.1, 0.15 + rnd() * 0.5, (rnd() - 0.5) * 1.1); grp.add(k); }
    grp.position.set(x, y ?? g(x, z), z);
    root.add(grp);
    things.push({ id, kind: 'node', mat, pos: grp.position, r: 1.7, give: [give], label });
  };

  // ── the roots: in Ferrion they are pipes of fading light ──
  const rootMat = std(0x26324a, { emissive: 0x0e2e70, emissiveIntensity: 0.22, roughness: 0.35, metalness: 0.15 });
  const veinMat = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const addRoot = (pts: [number, number, number][], r: number, id: string, collide = true) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 14), r, 14, false);
    const p = geo.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = (vnoise(v.x * 0.4, v.y * 0.4 + v.z * 0.4) - 0.5) * r * 0.3; p.setXYZ(i, v.x + k, v.y + k * 0.4, v.z - k); }
    geo.computeVertexNormals();
    root.add(new THREE.Mesh(geo, rootMat));
    for (let k = 0; k < 3; k++) {
      const pts2: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) { const u = i / 40, a = (k / 3) * Math.PI * 2 + u * 6; const c = curve.getPoint(u); pts2.push(c.add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))); }
      root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 60, Math.max(0.06, r * 0.06), 4, false), veinMat));
    }
    for (let i = 0; i <= 2; i++) lights.push({ pos: curve.getPoint(0.2 + i * 0.3), color: 0x4a9aff, power: 0.9 + r * 0.15 });
    if (collide) {
      const len = curve.getLength(), n = Math.max(2, Math.ceil(len / (r * 1.2)));
      for (let i = 0; i <= n; i++) { const q = curve.getPoint(i / n); colliders.add({ id: `root_${id}_${i}`, kind: 'cyl', x: q.x, z: q.z, r: r * 0.95, bottom: q.y - r, top: q.y + r, tags: ['root'] }); }
    }
    things.push({ id: `root_${id}`, kind: 'scan', mat: 'blue_root', pos: curve.getPoint(0.5), r: r + 5, label: '天晶脈' });
    return curve;
  };
  addRoot([[6, -4, 133], [5, 40, 131], [4, 100, 129]], 2.6, 'lift');
  addRoot([[-40, 46, 60], [-10, 40, 48], [30, 44, 40]], 2.2, 'plaza');
  // the great hollow: one trunk-thick root dividing into branches (the world-tree reveal)
  const H = ZONES.find((z) => z.id === 'hollow')!;
  const hy = H.y;
  const trunk = addRoot([[0, hy + 140, -112], [0, hy + 60, -110], [-2, hy + 12, -108], [-4, hy - 6, -106]], 9, 'trunk');
  addRoot([[-2, hy + 30, -110], [-18, hy + 16, -100], [-34, hy + 6, -96], [-50, hy - 4, -92]], 3.4, 'branch_w');
  addRoot([[2, hy + 26, -110], [18, hy + 14, -118], [32, hy + 4, -128], [44, hy - 6, -136]], 3.2, 'branch_e');
  addRoot([[0, hy + 20, -112], [6, hy + 10, -96], [10, hy + 2, -88]], 2.2, 'branch_n', false);
  updaters.push((t) => { rootMat.emissiveIntensity = 0.22 + Math.sin(t * 0.5) * 0.05; veinMat.opacity = 0.4 + Math.sin(t * 1.4) * 0.15; });
  void trunk;

  // ── 1 lift and entrance ──
  const L = SPOTS.lift, ly = g(L.x, L.y);
  const deck = cyl('lift_deck', L.x, L.y, 3, 0.4, std(0x5a5048, { metalness: 0.4 }));
  void deck;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; cyl(`lift_post_${i}`, L.x + Math.cos(a) * 2.8, L.y + Math.sin(a) * 2.8, 0.08, 2.6, std(0x8a6a3a, { metalness: 0.7 }), { collide: false, y: ly + 0.4, seg: 6 }); }
  things.push({ id: 'lift', kind: 'scan', mat: 'machine', pos: new THREE.Vector3(L.x, ly, L.y), r: 3.4, label: '止まった昇降機' });
  const ironM = std(0x6a6e74, { metalness: 0.7, roughness: 0.45 }), rustM = std(0x7a4a30, { roughness: 0.9 }), wallM = std(0x5a5450), roofM = std(0x3a3434), darkM = std(0x2a2a2e);
  // the city gate arch with the welcome sign
  for (const sx of [-6, 6]) box(`arch_${sx}`, sx, 98, 1.2, 8, 1.2, ironM);
  box('arch_top', 0, 98, 13.2, 1.2, 1.2, ironM, { y: g(0, 98) + 8, collide: false });
  const signCv = document.createElement('canvas'); signCv.width = 512; signCv.height = 96;
  const sg = signCv.getContext('2d')!; sg.fillStyle = '#3a2a22'; sg.fillRect(0, 0, 512, 96); sg.fillStyle = '#e8c890'; sg.font = 'bold 40px serif'; sg.textAlign = 'center'; sg.fillText('工業都市フェリオンへようこそ', 256, 62);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(signCv), roughness: 0.8 }));
  sign.position.set(0, g(0, 98) + 6.6, 98.62);
  root.add(sign);
  record('r_sign1', SPOTS.sign.x, SPOTS.sign.y, '入口の看板');
  for (const [x, z] of [[-8, 108], [8, 108], [-5, 86], [5, 80], [-5, 72]]) lamp(x, z, { city: true });
  lights.push({ pos: new THREE.Vector3(0, 3, 118), color: 0x6a8ab8, power: 1.2 });
  things.push({ id: 'rail_rust', kind: 'scan', mat: 'rust', pos: new THREE.Vector3(6, g(6, 104), 104), r: 2.2, label: 'さびた手すり' });
  for (let i = 0; i < 6; i++) box(`rail_${i}`, 7, 102 - i * 1.6, 0.08, 1, 1.5, rustM, { collide: false });
  const drone = new THREE.Group();
  const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), std(0xb0b4bc, { metalness: 0.5 }));
  drone.add(dBody);
  for (let i = 0; i < 4; i++) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.08), darkM); arm.rotation.y = (i * Math.PI) / 2; drone.add(arm); }
  drone.position.set(-4, g(-4, 90) + 0.3, 90);
  drone.rotation.z = 0.6;
  root.add(drone);
  things.push({ id: 'drone', kind: 'scan', mat: 'patrol_drone', pos: drone.position, r: 1.8, label: '落ちた見回りドローン' });

  // ── 2 the central plaza ──
  const P0 = ZONES.find((z) => z.id === 'plaza')!;
  const house = (id: string, x: number, z: number, w: number, d: number, h = 4, rot = 0) => {
    box(id, x, z, w, h, d, wallM, { rot });
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), roofM);
    r.position.set(x, g(x, z) + h + 0.2, z);
    r.rotation.y = -rot;
    root.add(r);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), std(0x1a1a20, { emissive: 0x000000 }));
    const s = Math.sin(rot), c = Math.cos(rot);
    win.position.set(x + s * 0, g(x, z) + 2.2, z + c * (d / 2 + 0.02));
    win.rotation.y = -rot;
    win.userData.window = true;
    root.add(win);
    return win;
  };
  const windows: THREE.Mesh[] = [];
  for (const [i, x, z, w, d, rot] of [[1, -20, 58, 6, 5, 0.2], [2, -4, 66, 4, 4, 0], [3, -22, 30, 5, 6, 0], [4, 22, 38, 5, 6, 0.2], [5, -10, 64, 5, 4, 0], [6, 10, 66, 5, 4, 0]] as const) windows.push(house(`ph${i}`, x, z, w, d, 5, rot));
  // Ferrum's workshop
  const shop = SPOTS.shop;
  box('shop', shop.x + 3, shop.y - 3, 7, 4.5, 5, std(0x6a5a4a));
  const shopRoof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.3, 5.6), std(0x4a3a30));
  shopRoof.position.set(shop.x + 3, g(shop.x, shop.y) + 4.65, shop.y - 3);
  root.add(shopRoof);
  const shopLeak = new THREE.Mesh(new THREE.CircleGeometry(0.6, 10), std(0x2a2a30));
  shopLeak.position.set(shop.x + 4, g(shop.x, shop.y) + 4.82, shop.y - 3);
  shopLeak.rotation.x = -Math.PI / 2;
  root.add(shopLeak);
  box('anvil', shop.x - 1.5, shop.y + 1, 0.8, 0.8, 0.5, ironM);
  things.push({ id: 'workshop', kind: 'device', mat: 'wood', pos: new THREE.Vector3(shop.x + 3, g(shop.x, shop.y), shop.y + 0.2), r: 2.6, label: 'フェルムの工房' });
  lights.push({ pos: new THREE.Vector3(shop.x, g(shop.x, shop.y) + 3, shop.y + 2), color: 0xffa050, power: 1.6 });
  // the clock tower (its top is a hidden spot: stack two iron boxes, or use the hook)
  const C = SPOTS.clock, cy0 = g(C.x, C.y);
  box('clock_tower', C.x, C.y, 3.2, 4.4, 3.2, std(0x6a6260));
  box('clock_top', C.x, C.y, 3.6, 0.3, 3.6, std(0x4a4440), { y: cy0 + 4.4 });
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 4), roofM);
  spire.position.set(C.x, cy0 + 7.6, C.y);
  spire.rotation.y = Math.PI / 4;
  root.add(spire);
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) cyl(`clock_pillar_${dx}_${dz}`, C.x + dx, C.y + dz, 0.12, 1.8, ironM, { y: cy0 + 4.7, collide: false, seg: 6 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(1, 24), std(0xe8e0d0));
  face.position.set(C.x, cy0 + 3, C.y + 1.62);
  root.add(face);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.02), darkM);
  hand.geometry.translate(0, 0.35, 0);
  hand.position.set(C.x, cy0 + 3, C.y + 1.64);
  root.add(hand);
  const automaton = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8), std(0xb08a50, { metalness: 0.6 }));
  automaton.position.set(C.x + 1.9, cy0 + 1.6, C.y + 1.4);
  root.add(automaton);
  things.push({ id: 'clock', kind: 'device', mat: 'clock_automaton', pos: new THREE.Vector3(C.x, cy0, C.y + 2.4), r: 2.4, label: '時計台' });
  record('r_clock', C.x, C.y, '時計台の銘板', cy0 + 4.7);
  things.push({ id: 'hook_clock', kind: 'hook', mat: 'iron', pos: new THREE.Vector3(C.x - 2.2, cy0, C.y), r: 1.4, label: '時計台の金具', to: new THREE.Vector3(C.x - 0.6, cy0 + 4.7, C.y) });
  // fountain with the motto plate
  const F = SPOTS.fountain, fy = g(F.x, F.y);
  const basin = cyl('fountain', F.x, F.y, 2.6, 0.6, std(0x7a7470));
  void basin;
  const fwater = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0x3a6a8a, transparent: true, opacity: 0.0, roughness: 0.1 }));
  fwater.position.set(F.x, fy + 0.5, F.y);
  root.add(fwater);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 2.2, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  jet.position.set(F.x, fy + 1.6, F.y);
  root.add(jet);
  record('r_sign2', F.x + 2.8, F.y + 1, '広場の銘板');
  // power station (the fuel cell goes here)
  const PW = SPOTS.power;
  box('power_house', PW.x + 3, PW.y + 2, 5, 3.2, 4, std(0x4a4e56, { metalness: 0.4 }));
  const pwLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), std(0x402020, { emissive: 0x000000 }));
  pwLamp.position.set(PW.x + 0.4, g(PW.x, PW.y) + 2.6, PW.y + 2);
  root.add(pwLamp);
  things.push({ id: 'power', kind: 'device', mat: 'machine', pos: new THREE.Vector3(PW.x, g(PW.x, PW.y), PW.y), r: 2.4, label: '広場の発電室' });
  // broken mini bot; the ore collector's case; the delivery dock
  const bot = buildMiniBot();
  bot.position.set(SPOTS.minibot.x, g(SPOTS.minibot.x, SPOTS.minibot.y), SPOTS.minibot.y);
  bot.rotation.z = 0.5;
  root.add(bot);
  things.push({ id: 'minibot', kind: 'device', mat: 'mini_bot', pos: bot.position, r: 1.8, label: 'こわれたミニボット' });
  const CO = SPOTS.collector;
  box('case', CO.x, CO.y, 2, 1, 0.8, std(0x5a4a3a));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 0.8), new THREE.MeshStandardMaterial({ color: 0xa0c0d0, transparent: true, opacity: 0.25, roughness: 0.1 }));
  glass.position.set(CO.x, g(CO.x, CO.y) + 1.35, CO.y);
  root.add(glass);
  const caseOres: THREE.Mesh[] = [];
  for (const [i, c] of [[0, 0x8a3a2a], [1, 0x2a2a2e], [2, 0x8a5a2a]] as const) { const o = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), std(c)); o.position.set(CO.x - 0.6 + i * 0.6, g(CO.x, CO.y) + 1.2, CO.y); o.visible = false; root.add(o); caseOres.push(o); }
  things.push({ id: 'collector', kind: 'device', mat: 'wood', pos: new THREE.Vector3(CO.x, g(CO.x, CO.y), CO.y + 0.9), r: 1.9, label: '鉱石収集家の棚' });
  box('dock', SPOTS.dock.x, SPOTS.dock.y, 3, 0.6, 2, std(0x6a5a40));
  things.push({ id: 'dock', kind: 'device', mat: 'wood', pos: new THREE.Vector3(SPOTS.dock.x, g(SPOTS.dock.x, SPOTS.dock.y), SPOTS.dock.y + 1.4), r: 1.9, label: '配送所の受け台' });
  // plaza lamps: five of them stay broken after the power returns (light route side quest)
  for (const [x, z] of [[-14, 60], [14, 60], [-20, 40], [20, 40], [-14, 22], [14, 22], [0, 66], [0, 24]]) lamp(x, z, { city: true });
  for (const [i, x, z] of [[1, -30, 48], [2, 30, 50], [3, -16, 62], [4, 16, 62], [5, 0, 76]] as const) lamp(x, z, { city: true, id: `lamp_${i}` });
  // two iron boxes near the clock tower (stack them to climb it)
  const boxMat = std(0x6a7078, { metalness: 0.75, roughness: 0.4 });
  const ironBox = (id: string, x: number, z: number, label = '鉄の箱', mat = boxMat, magnetic = true, mass = 120) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.2).translate(0, 0.55, 0), mat);
    for (const k of [-0.4, 0.4]) { const band = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 1.24).translate(0, 0.55 + k, 0), darkM); m.add(band); }
    m.position.set(x, g(x, z), z);
    root.add(m);
    return magnet.add({ id, kind: 'box', mesh: m, hx: 0.6, hy: 0.55, hz: 0.6, mass, magnetic, label });
  };
  ironBox('box_plaza1', C.x + 6, C.y - 3);
  ironBox('box_plaza2', C.x + 8, C.y + 2);
  lights.push({ pos: new THREE.Vector3(0, P0.y + 10, 44), color: 0x6a7aa0, power: 1.4 });

  // ── 3 the flooded district ──
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x7a2a1a, transparent: true, opacity: 0.82, roughness: 0.2, metalness: 0.1 });
  // the red water: one surface over the district, its west pocket and the south channel (moved together)
  const water = new THREE.Group();
  for (const [w, d, x, z] of [[56, 48, -66, 44], [16, 14, -96, 60], [10, 36, -66, 12]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), waterMat);
    m.position.set(x, 0, z);
    water.add(m);
  }
  water.position.y = WATER.level;
  root.add(water);
  for (const [i, x, z, w, d] of [[1, -70, 40, 6, 5], [2, -80, 32, 5, 5], [3, -60, 30, 5, 6], [4, -78, 54, 6, 5], [5, -56, 46, 4, 4]] as const) house(`fh${i}`, x, z, w, d, 5.5);
  // pump house on a little island, with a walkway from the plaza side (half fallen)
  const PH = SPOTS.pumpHouse, phY = -0.8;
  box('pump_isl', PH.x, PH.y, 7, phY - g(PH.x, PH.y) + 0.01, 6, std(0x5a5450), { y: g(PH.x, PH.y) });
  box('pump_house', PH.x - 1, PH.y - 1.5, 4, 3, 3, std(0x4a4e56, { metalness: 0.4 }), { y: phY });
  const pumpWheel = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 6, 16), ironM);
  pumpWheel.position.set(PH.x + 1.6, phY + 1.4, PH.y + 0.2);
  root.add(pumpWheel);
  // the walkway from the west road to the island: half fallen (one gap to jump), and steps up out of the water
  {
    // along the road first (its walls are rock), then out over the water; the last plank rests on the island
    const path: [number, number][] = [[-36.5, 44], [-46, 44], [PH.x + 1.2, PH.y - 1.8]];
    let idx = 0;
    for (let sgi = 0; sgi < path.length - 1; sgi++) {
      const [ax, az] = path[sgi], [bx, bz] = path[sgi + 1];
      const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 2), rr = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i < n; i++, idx++) {
        if (sgi === 1 && i === Math.floor(n / 2)) continue; // the fallen piece
        const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        box(`walk_${idx}`, x, z, 1.6, 0.3, len / n + 0.05, std(0x6a5a48), { y: phY - 0.3, rot: -rr });
        cyl(`walk_post_${idx}`, x, z, 0.1, Math.max(0.1, phY - 0.3 - g(x, z)), rustM, { collide: false, seg: 5 });
      }
    }
    // steps out of the water on the island's far side: tops -2.6 … -1.25, then the island at -0.8
    for (let k = 0; k < 4; k++) { const z = PH.y + 3.55 + 1.1 * (3 - k), gy = g(PH.x - 2, z); box(`isl_step_${k}`, PH.x - 2, z, 2.4, -2.6 + k * 0.45 - gy, 1.1, std(0x5a5450), { y: gy }); }
  }
  things.push({ id: 'pump', kind: 'pad', mat: 'machine', pos: new THREE.Vector3(SPOTS.pumpTerm.x, phY, SPOTS.pumpTerm.y), r: 1.8, label: '排水ポンプの端子' });
  things.push({ id: 'red_water', kind: 'scan', mat: 'rust', pos: new THREE.Vector3(-56, -2, 40), r: 6, label: '赤い水' });
  // swim route: floats from the corridor mouth to the island
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), std(0xffa040, { emissive: 0x803000, emissiveIntensity: 0.6 })); b.position.set(-46 - i * 0.8, WATER.level + 0.1, 46 + i * 2.4); b.userData.float = true; root.add(b); }
  record('r_picture', SPOTS.house1.x, SPOTS.house1.y + 3.2, '民家の絵');
  things.push({ id: 'letter_house', kind: 'device', mat: 'wood', pos: new THREE.Vector3(SPOTS.house2.x, 0, SPOTS.house2.y + 3.2), r: 1.8, label: '民家の机' });
  for (let i = 0; i < 4; i++) { const k = new Critter('skater', new THREE.Vector3(-70, 0, 42), 10, i * 1.7); root.add(k.root); critters.push(k); }
  things.push({ id: 'skaters', kind: 'scan', mat: 'water_skater', pos: new THREE.Vector3(-66, -2, 44), r: 5, label: 'アカミズスマシ' });
  lamp(-46, 54, { h: 3 }); lamp(-80, 60, { h: 3, color: 0xff9060 });
  // the sunken warehouse (hidden): zinc ore and a rusted sword
  node('zn_ware', 'sphalerite', 'sphalerite', -100, 64, 0x6a5a3a, '閃亜鉛鉱');
  things.push({ id: 'sword_case', kind: 'device', mat: 'rust', pos: new THREE.Vector3(-96, 0, 58), r: 1.7, label: 'さびた剣' });
  lamp(-98, 66, { h: 2.6, color: 0xff9060 });

  // ── 4 the scrap valley ──
  for (let i = 0; i < 14; i++) {
    const x = 48 + rnd() * 38, z = 34 + rnd() * 34;
    if (g(x, z) > 40) continue; // only inside the open valley
    if (Math.hypot(x - SPOTS.valleyMid.x, z - SPOTS.valleyMid.y) < 6 || Math.hypot(x - SPOTS.ledge.x, z - SPOTS.ledge.y) < 6 || Math.abs(x - 64) < 4) continue;
    const r = 1.2 + rnd() * 1.6;
    const heap = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rustM);
    heap.scale.y = 0.6;
    heap.position.set(x, g(x, z) + r * 0.3, z);
    root.add(heap);
    colliders.add({ id: `heap_${i}`, kind: 'cyl', x, z, r: r * 0.85, bottom: g(x, z) - 2, top: g(x, z) + r * 0.85, model: heap });
  }
  node('hem_v1', 'hematite', 'hematite', 56, 60, 0x8a3a2a, '赤鉄鉱');
  node('hem_v2', 'hematite', 'hematite', 74, 62, 0x8a3a2a, '赤鉄鉱');
  node('lim_v', 'limonite', 'limonite', 82, 50, 0x8a5a2a, '褐鉄鉱');
  node('scrap_v', 'scrap_iron', 'scrap', 52, 42, 0x6a5a4a, '鉄くずの山');
  // the ledge with the gate chain on top, an iron box to climb with, and a copper box that does not move
  const LG = SPOTS.ledge, lgy = g(LG.x, LG.y);
  box('ledge', LG.x, LG.y, 6, 3.3, 4, std(0x5a4a40));
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.08, 6, 12), ironM);
  chain.position.set(SPOTS.lever.x, lgy + 3.3 + 0.5, SPOTS.lever.y);
  root.add(chain);
  magnet.add({ id: 'gate_chain', kind: 'lever', mesh: chain, hx: 0.3, hy: 0.3, hz: 0.3, mass: 60, magnetic: true, label: '門の鎖', on: false });
  ironBox('box_valley', LG.x - 6, LG.y + 5);
  ironBox('copper_box', LG.x - 9, LG.y - 2, '銅の箱', std(0xc07a48, { metalness: 0.8, roughness: 0.3 }), false);
  things.push({ id: 'copper_box_scan', kind: 'scan', mat: 'copper_box', pos: new THREE.Vector3(LG.x - 9, g(LG.x - 9, LG.y - 2), LG.y - 2), r: 1.6, label: '銅の箱' });
  // the gate to the steelworks (opened by the chain)
  const GV = SPOTS.gateValley;
  const gate = box('gate_valley', GV.x, GV.y, 5, 4, 0.4, ironM);
  colliders.list.find((c) => c.id === 'gate_valley')!.dynamic = true;
  // the beetles in the narrow pass, and the sabigui
  for (let i = 0; i < 2; i++) { const k = new Critter('beetle', new THREE.Vector3(64 + i * 2.5, 0, 34), 1.4, i * 2); root.add(k.root); critters.push(k); }
  for (let i = 0; i < 5; i++) { const k = new Critter('sabigui', new THREE.Vector3(60 + (i % 3) * 8, 0, 52 + (i % 2) * 8), 5, i * 1.3); root.add(k.root); critters.push(k); }
  things.push({ id: 'sabigui', kind: 'scan', mat: 'sabigui', pos: new THREE.Vector3(66, g(66, 56), 56), r: 5, label: 'サビグイ' });
  things.push({ id: 'beetles', kind: 'scan', mat: 'iron_beetle', pos: new THREE.Vector3(65, g(65, 34), 34), r: 3, label: 'アイアンビートル' });
  // the falling girders (event) — they become colliders that trap Carbon, until Ferrum lifts them
  const girders: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 0.6), ironM); m.position.set(SPOTS.valleyMid.x, 30, SPOTS.valleyMid.y - 1.5 + i * 1.5); m.visible = false; root.add(m); girders.push(m); }
  things.push({ id: 'parcel', kind: 'node', mat: 'wood', pos: new THREE.Vector3(84, g(84, 40), 40), r: 1.6, give: ['parcel'], label: '配送箱' });
  box('parcel_box', 84, 40, 0.8, 0.6, 0.6, std(0x9a7a4a), { collide: false });
  lamp(56, 36, { h: 3, color: 0xff9060 }); lamp(80, 60, { h: 3, color: 0xff9060 });
  // the nest door (hidden): a heavy iron door; behind it, the king of scrap and his hoard
  const ND = SPOTS.nestDoor;
  const nestDoor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 0.4).translate(0, 1.7, 0), ironM);
  nestDoor.position.set(ND.x, g(ND.x, ND.y), ND.y);
  nestDoor.rotation.y = -Math.atan2(94 - 82, 70 - 56);
  root.add(nestDoor);
  const nestCol = colliders.add({ id: 'nest_door', kind: 'box', x: ND.x, z: ND.y, hx: 1.7, hz: 0.3, rot: Math.atan2(94 - 82, 70 - 56), bottom: g(ND.x, ND.y) - 1, top: g(ND.x, ND.y) + 3.4, dynamic: true });
  magnet.add({ id: 'nest_door', kind: 'door', mesh: nestDoor, hx: 1.7, hy: 1.7, hz: 0.2, mass: 380, magnetic: true, label: '重い鉄の扉', on: false, collider: nestCol });
  const king = new Critter('king', new THREE.Vector3(98, 0, 76), 2, 0.5, 3);
  root.add(king.root);
  critters.push(king);
  things.push({ id: 'king_scan', kind: 'scan', mat: 'sabigui_king', pos: new THREE.Vector3(98, g(98, 76), 76), r: 4, label: '鉄くずの王' });
  things.push({ id: 'hoard', kind: 'device', mat: 'magnetite', pos: new THREE.Vector3(102, g(102, 78), 78), r: 1.8, label: '鉄くずの王の宝の山' });
  node('mag_nest', 'magnetite', 'magnetite', 94, 80, 0x2a2a2e, '磁鉄鉱');
  lamp(96, 70, { h: 2.6, color: 0xff9060 });

  // ── 5 the old steelworks ──
  const FU = SPOTS.furnace, fuy = g(FU.x, FU.y);
  const furnace = cyl('furnace', FU.x, FU.y, 3.2, 12, std(0x4a4440, { metalness: 0.3 }), { top: 2.2 });
  void furnace;
  const mouthM = std(0x2a1a14, { emissive: 0xff5010, emissiveIntensity: 0 });
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 16), mouthM);
  mouth.position.set(FU.x, fuy + 1.4, FU.y + 3.22);
  root.add(mouth);
  const fireLight: LightSpot = { pos: new THREE.Vector3(FU.x, fuy + 2, FU.y + 5), color: 0xff6020, power: 0 };
  lights.push(fireLight);
  things.push({ id: 'furnace', kind: 'device', mat: 'firebrick', pos: new THREE.Vector3(FU.x, fuy, FU.y + 4), r: 2.6, label: '溶鉱炉' });
  const BE = SPOTS.bellows;
  box('bellows', BE.x, BE.y, 2.4, 1.6, 1.8, std(0x5a4a3a));
  things.push({ id: 'bellows', kind: 'device', mat: 'machine', pos: new THREE.Vector3(BE.x - 1.6, g(BE.x, BE.y), BE.y), r: 2, label: '送風機' });
  things.push({ id: 'blower', kind: 'pad', mat: 'machine', pos: new THREE.Vector3(BE.x - 1, g(BE.x, BE.y), BE.y + 2.6), r: 1.6, label: '送風機の端子' });
  const FG = SPOTS.forge;
  box('forge', FG.x, FG.y, 2.2, 1, 1.4, ironM);
  things.push({ id: 'forge', kind: 'device', mat: 'steel', pos: new THREE.Vector3(FG.x, g(FG.x, FG.y), FG.y + 1.3), r: 2, label: '鍛冶台' });
  node('coke', 'coke', 'coke', SPOTS.coke.x, SPOTS.coke.y, 0x2a2a2a, 'コークスの山');
  node('coke2', 'coke', 'coke', 82, -6, 0x2a2a2a, 'コークスの山');
  node('mag_works', 'magnetite', 'magnetite', 86, -24, 0x2a2a2e, '磁鉄鉱');
  node('hem_works', 'hematite', 'hematite', 52, -10, 0x8a3a2a, '赤鉄鉱');
  things.push({ id: 'slag', kind: 'scan', mat: 'slag', pos: new THREE.Vector3(66, g(66, -32), -32), r: 2.4, label: 'スラグの山' });
  things.push({ id: 'castiron', kind: 'scan', mat: 'cast_iron', pos: new THREE.Vector3(58, g(58, -24), -24), r: 2, label: '鋳鉄の型' });
  box('cast_mold', 58, -24, 1.6, 0.8, 1.6, darkM);
  // pipe loft (hidden): climb with the steel hook
  const HK = SPOTS.hookPt, LO = SPOTS.loft, loftY = g(LO.x, LO.y) + 7;
  box('loft', LO.x, LO.y, 6, 0.4, 5, ironM, { y: loftY - 0.4 });
  for (let i = 0; i < 4; i++) cyl(`pipe_${i}`, HK.x - 1.5 + i, HK.y + 2.4, 0.25, 7, std(0x6a5a4a, { metalness: 0.6 }), { collide: false, seg: 8 });
  things.push({ id: 'hook_loft', kind: 'hook', mat: 'iron', pos: new THREE.Vector3(HK.x, g(HK.x, HK.y), HK.y), r: 1.6, label: '高い配管', to: new THREE.Vector3(LO.x, loftY, LO.y) });
  record('r_works', LO.x + 1, LO.y - 1, '製鉄所の日誌', loftY);
  // the shortcut gate to the memory corridor (pulled open with the magnet)
  const SG = new THREE.Vector2(46, -26);
  const sgate = box('gate_short', SG.x, SG.y, 0.4, 4, 4.4, ironM);
  colliders.list.find((c) => c.id === 'gate_short')!.dynamic = true;
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6).translate(0, 0.5, 0), ironM);
  lever.position.set(50, g(50, -22), -22);
  lever.rotation.x = -0.6;
  root.add(lever);
  magnet.add({ id: 'short_lever', kind: 'lever', mesh: lever, hx: 0.2, hy: 0.5, hz: 0.2, mass: 20, magnetic: true, label: '近道の門のレバー', on: false });
  for (const [x, z] of [[56, -6], [80, -30], [70, -4]]) lamp(x, z, { h: 3.6, city: true });

  // ── the west road: the chasm where the bridge fell, and its slot ──
  const PL = CORRIDORS.find((c) => c.id === CHASM.id)!;
  const tm = (CHASM.t0 + CHASM.t1) / 2;
  const sx = PL.a.x + (PL.b.x - PL.a.x) * tm, sz = PL.a.y + (PL.b.y - PL.a.y) * tm;
  const bridgeY = PL.y0 + (PL.y1 - PL.y0) * tm;
  const blen = Math.hypot(PL.b.x - PL.a.x, PL.b.y - PL.a.y) * (CHASM.t1 - CHASM.t0) + 2.4;
  const rot = Math.atan2(PL.b.x - PL.a.x, PL.b.y - PL.a.y);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, blen), std(0x8a929e, { metalness: 0.8, roughness: 0.35 }));
  beam.position.set(sx, bridgeY - 0.15, sz);
  beam.rotation.y = rot;
  beam.visible = false;
  root.add(beam);
  const bridgeCol = colliders.add({ id: 'bridge', kind: 'box', x: sx, z: sz, hx: 0.7, hz: blen / 2, rot: -rot, bottom: bridgeY - 1, top: bridgeY, enabled: false });
  things.push({ id: 'slot', kind: 'slot', mat: 'stone', pos: new THREE.Vector3(PL.a.x + (PL.b.x - PL.a.x) * (CHASM.t0 - 0.06), g(PL.a.x + (PL.b.x - PL.a.x) * (CHASM.t0 - 0.06), PL.a.y + (PL.b.y - PL.a.y) * (CHASM.t0 - 0.06)), PL.a.y + (PL.b.y - PL.a.y) * (CHASM.t0 - 0.06)), r: 2.2, label: 'くずれた橋のあと' });
  // stumps of the old bridge on both sides
  for (const t of [CHASM.t0 - 0.02, CHASM.t1 + 0.02]) { const x = PL.a.x + (PL.b.x - PL.a.x) * t, z = PL.a.y + (PL.b.y - PL.a.y) * t; box(`stump_${t}`, x, z, 0.3, 0.6, 0.3, rustM, { collide: false }); }

  // ── 6/7 the hidden laboratory ──
  const LB = ZONES.find((z) => z.id === 'lab')!;
  const labWall = std(0x6a7078, { metalness: 0.3, roughness: 0.5 });
  for (let i = 0; i < 8; i++) {
    const x = -74 + i * 2.2, z = -14;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 14), new THREE.MeshStandardMaterial({ color: 0x8ac0d8, transparent: true, opacity: 0.4, roughness: 0.1 }));
    can.position.set(x, g(x, z) + 1.1, z);
    root.add(can);
    colliders.add({ id: `can_${i}`, kind: 'cyl', x, z, r: 0.5, bottom: g(x, z) - 1, top: g(x, z) + 2.2 });
  }
  record('r_labels', -66, -16.2, '容器のラベル');
  box('lab_console', -58, -12, 2.4, 1.2, 0.8, labWall);
  record('r_transfer', -58, -13.6, '研究所の記録（移送）');
  const EL = SPOTS.electro;
  const tankH = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0xd0e0ff, transparent: true, opacity: 0.5, roughness: 0.1 }));
  const tankO = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0xa0d0ff, transparent: true, opacity: 0.5, roughness: 0.1 }));
  tankH.position.set(EL.x - 1.2, g(EL.x, EL.y) + 1.2, EL.y);
  tankO.position.set(EL.x + 1.2, g(EL.x, EL.y) + 1.2, EL.y);
  root.add(tankH, tankO);
  const fillH = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 12), std(0xe0f0ff, { emissive: 0x6a8aff, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 }));
  const fillO = fillH.clone();
  fillH.position.copy(tankH.position); fillO.position.copy(tankO.position);
  fillH.scale.y = fillO.scale.y = 0.01;
  root.add(fillH, fillO);
  box('electro_bath', EL.x, EL.y + 1.6, 3.6, 1, 1.4, labWall);
  colliders.add({ id: 'tankH', kind: 'cyl', x: EL.x - 1.2, z: EL.y, r: 0.5, bottom: g(EL.x, EL.y) - 1, top: g(EL.x, EL.y) + 2.4 });
  colliders.add({ id: 'tankO', kind: 'cyl', x: EL.x + 1.2, z: EL.y, r: 0.5, bottom: g(EL.x, EL.y) - 1, top: g(EL.x, EL.y) + 2.4 });
  things.push({ id: 'electro', kind: 'device', mat: 'electrolyte', pos: new THREE.Vector3(EL.x, g(EL.x, EL.y), EL.y - 1.6), r: 2.4, label: '水の電気分解装置' });
  for (const [id, s, lbl] of [['gen', SPOTS.genPad, '独立発電機（歯車がない）'], ['wire', SPOTS.wirePad, '切れた配線'], ['ctrl', SPOTS.ctrlPad, '制御盤（ケイ素の部品）']] as const) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 18), new THREE.MeshStandardMaterial({ color: 0x3a3a40, emissive: 0x2a1004, emissiveIntensity: 1 }));
    pad.position.set(s.x, g(s.x, s.y) + 0.04, s.y);
    pad.name = `pad_${id}`;
    root.add(pad);
    things.push({ id: `pad_${id}`, kind: 'pad', mat: 'machine', pos: new THREE.Vector3(s.x, g(s.x, s.y), s.y), r: 1.6, obj: pad, label: lbl });
  }
  node('graphite', 'graphite', 'graphite_rod', -54, -30, 0x2a2a30, '黒鉛の棒（引き出し）');
  for (const [x, z] of [[-60, -18], [-72, -30], [-50, -26]]) lights.push({ pos: new THREE.Vector3(x, g(x, z) + 3, z), color: 0x9ac8ff, power: 1.2 });
  void LB;

  // ── 8 the memory corridor: archive voices, the door to the defence zone, a cracked wall ──
  for (const [id, z, lbl] of [['r_audio1', -14, '記録保管庫の声（1）'], ['r_audio2', -30, '記録保管庫の声（2）']] as const) {
    box(`arch_box_${z}`, 6.2, z, 1.4, 1.8, 2, std(0x4a4e56));
    record(id, 4.6, z, lbl);
  }
  const doorM = std(0x5a6068, { metalness: 0.7, roughness: 0.4 });
  const arenaDoor = box('arena_door', 0, -46, 6, 6, 0.6, doorM);
  colliders.list.find((c) => c.id === 'arena_door')!.dynamic = true;
  const crack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3, 3.4), std(0x5a5658));
  crack.position.set(SPOTS.crackWall.x, g(SPOTS.crackWall.x, SPOTS.crackWall.y) + 1.5, SPOTS.crackWall.y);
  root.add(crack);
  colliders.add({ id: 'crack_wall', kind: 'box', x: SPOTS.crackWall.x, z: SPOTS.crackWall.y, hx: 0.3, hz: 1.7, rot: 0, bottom: g(SPOTS.crackWall.x, SPOTS.crackWall.y) - 1, top: g(SPOTS.crackWall.x, SPOTS.crackWall.y) + 3, breakable: true });
  things.push({ id: 'crack_wall', kind: 'obstacle', mat: 'rust', pos: crack.position.clone().setY(g(SPOTS.crackWall.x, SPOTS.crackWall.y)), r: 2.2, obj: crack, colliders: ['crack_wall'], label: 'ひびの入った壁' });
  record('r_mural2', -30, -42, 'もう一枚の壁画');
  for (const [x, z] of [[-3, -8], [3, -24], [-3, -38]]) lamp(x, z, { h: 2.6, city: true });

  // ── 9 the defence zone (boss arena) ──
  const AR = SPOTS.arena, ay = g(AR.x, AR.y);
  const guardian = buildGuardian();
  guardian.root.position.set(AR.x, ay, AR.y - 6);
  root.add(guardian.root);
  const bossCol = colliders.add({ id: 'boss', kind: 'cyl', x: AR.x, z: AR.y - 6, r: 2.3, bottom: ay - 1, top: ay + 9, dynamic: true });
  for (const [k, s] of [['A', SPOTS.termA], ['B', SPOTS.termB]] as const) {
    cyl(`term_${k}_post`, s.x, s.y - 1.4, 0.3, 1.6, std(0x8a6a3a, { metalness: 0.7 }), { seg: 8 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.08, 18), new THREE.MeshStandardMaterial({ color: 0x3a3a40, emissive: 0x2a1004, emissiveIntensity: 1 }));
    pad.position.set(s.x, g(s.x, s.y) + 0.04, s.y);
    root.add(pad);
    things.push({ id: `term${k}`, kind: 'pad', mat: 'machine', pos: new THREE.Vector3(s.x, g(s.x, s.y), s.y), r: 1.8, obj: pad, label: `安全回路の端子 ${k}` });
  }
  box('supply', AR.x + 12, AR.y + 6, 1.4, 1, 1, std(0x6a5a40));
  things.push({ id: 'supply', kind: 'device', mat: 'wood', pos: new THREE.Vector3(AR.x + 12, ay, AR.y + 4.8), r: 1.8, label: '補給箱' });
  const barrier = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.6), std(0x7ab8d8, { emissive: 0x2a6a9a, emissiveIntensity: 0.6, metalness: 0.4 }));
  barrier.visible = false;
  root.add(barrier);
  for (const [x, z] of [[-16, -52], [16, -52], [-16, -72], [16, -72]]) lights.push({ pos: new THREE.Vector3(x, ay + 6, z), color: 0xff6040, power: 1.4 });

  // ── 10 the great hollow: mural; 12 the upper bulkhead ──
  const MU = SPOTS.hollowMural;
  const mcv = document.createElement('canvas'); mcv.width = 512; mcv.height = 320;
  const mc = mcv.getContext('2d')!;
  mc.fillStyle = '#4a4440'; mc.fillRect(0, 0, 512, 320);
  mc.strokeStyle = '#c8b080'; mc.lineWidth = 6;
  mc.beginPath(); mc.moveTo(256, 150); mc.lineTo(256, 20); mc.stroke(); // trunk up
  const br = (x: number, y: number, a: number, l: number, d: number, up: boolean) => { if (d > 5) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; mc.lineWidth = 6 - d; mc.beginPath(); mc.moveTo(x, y); mc.lineTo(x2, y2); mc.stroke(); br(x2, y2, a - 0.5, l * 0.7, d + 1, up); br(x2, y2, a + 0.5, l * 0.7, d + 1, up); };
  br(256, 40, -Math.PI / 2, 30, 1, true);
  mc.strokeStyle = '#8ac8ff';
  br(256, 150, Math.PI / 2, 50, 0, false);
  mc.fillStyle = '#d8c8a0'; mc.font = '22px serif'; mc.textAlign = 'center'; mc.fillText('その木は天に伸び、根は世界の底に届いた', 256, 306);
  mc.strokeStyle = '#7a6a58'; mc.lineWidth = 2; mc.beginPath(); mc.moveTo(0, 150); mc.lineTo(512, 150); mc.stroke(); // the ground line
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(9, 5.6), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(mcv), roughness: 0.9 }));
  mural.position.set(MU.x, g(MU.x, MU.y) + 3, MU.y);
  mural.rotation.y = 0.5;
  root.add(mural);
  colliders.add({ id: 'mural_wall', kind: 'box', x: MU.x - 0.3, z: MU.y - 0.4, hx: 4.6, hz: 0.4, rot: -0.5, bottom: g(MU.x, MU.y) - 1, top: g(MU.x, MU.y) + 6 });
  record('r_mural', MU.x + 1.6, MU.y + 2.4, '大空洞の壁画');
  things.push({ id: 'mural_scan', kind: 'scan', mat: 'world_mural', pos: new THREE.Vector3(MU.x, g(MU.x, MU.y), MU.y + 2), r: 4, label: '大きな壁画' });
  const BD = SPOTS.bulkDoor, bdy = g(BD.x, BD.y);
  const bulkL = box('bulk_l', BD.x - 2.6, BD.y, 5, 10, 1, doorM, { y: bdy });
  const bulkR = box('bulk_r', BD.x + 2.6, BD.y, 5, 10, 1, doorM, { y: bdy });
  for (const id of ['bulk_l', 'bulk_r']) colliders.list.find((c) => c.id === id)!.dynamic = true;
  record('r_bulkhead', BD.x - 5, BD.y + 3, '上層隔壁の刻印');
  lights.push({ pos: new THREE.Vector3(BD.x, bdy + 6, BD.y + 4), color: 0x8a9ab8, power: 1.4 });
  for (const [x, z] of [[-20, -98], [20, -100], [0, -126], [40, -118]]) lights.push({ pos: new THREE.Vector3(x, hy + 4, z), color: 0x4a8aff, power: 1.6 });

  // corridor mouths
  for (const c of CORRIDORS) { const x = (c.a.x + c.b.x) / 2, z = (c.a.y + c.b.y) / 2; lights.push({ pos: new THREE.Vector3(x, g(x, z) + 3, z), color: 0xffa860, power: 1.1 }); }
  const updateWallLife = caveWallLife(root, ZONES.filter((zone) => ['flooded', 'valley', 'hollow'].includes(zone.id)), g);

  return {
    root, colliders, things, lights, critters, magnet, updateWallLife,
    parts: { water, waterMat, lampHeads, windows, mouthM, fireLight, fillH, fillO, beam, bridgeCol, gate, sgate, arenaDoor, guardian, bossCol, barrier, bulkL, bulkR, girders, hand, jet, fwater, pwLamp, bot, caseOres, shopLeak, pumpWheel, king },
    update(t: number, dt: number) { for (const u of updaters) u(t, dt); },
  };
}
export type World = ReturnType<typeof buildWorld>;
