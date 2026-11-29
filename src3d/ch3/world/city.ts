// Chapter 3: Ferrion, the old industrial city under the ground. Caverns ("zones") joined by tunnels
// ("corridors"), one floor and one ceiling, no sky anywhere. The central plaza is the hub; districts
// open around it, with side ways, shortcuts and five hidden pockets. Corridor ends reach well inside
// the caverns they join. The flooded district's water level can change (the pump).
import * as THREE from 'three';
import type { Ground } from '../../world/ground';
import { caveSurface } from '../../world/caveSurface';

export const HALF = 150;
export const ROCK = 260;

export interface Zone {
  id: string; name: string; sub: string;
  c: THREE.Vector2; rx: number; rz: number;
  y: number; clear: number; rough: number; tint: number; ceilTint: number; hidden?: boolean;
}
export interface Corridor { id: string; a: THREE.Vector2; b: THREE.Vector2; y0: number; y1: number; w: number; clear: number }

const V = (x: number, z: number) => new THREE.Vector2(x, z);

export const ZONES: Zone[] = [
  { id: 'lift', name: '昇降機', sub: 'ここで止まった', c: V(0, 128), rx: 9, rz: 8, y: 0, clear: 90, rough: 0.05, tint: 0x4a4c54, ceilTint: 0x16171c },
  { id: 'entrance', name: 'フェリオン入口', sub: '工業都市フェリオン', c: V(0, 100), rx: 14, rz: 12, y: 0, clear: 22, rough: 0.05, tint: 0x55504c, ceilTint: 0x1c1a1a },
  { id: 'plaza', name: '中央広場', sub: '止まった時計の下', c: V(0, 44), rx: 36, rz: 30, y: 2, clear: 44, rough: 0.04, tint: 0x5c5650, ceilTint: 0x1e1c1c },
  { id: 'flooded', name: '水没区画', sub: '赤く染まった水', c: V(-66, 44), rx: 26, rz: 22, y: -4, clear: 26, rough: 0.15, tint: 0x5a3a30, ceilTint: 0x1c1616 },
  { id: 'valley', name: '鉄くずの谷', sub: 'さびの山', c: V(66, 50), rx: 26, rz: 22, y: 6, clear: 30, rough: 0.7, tint: 0x6a4630, ceilTint: 0x201814 },
  { id: 'works', name: '旧製鉄所', sub: '火の消えた炉', c: V(68, -18), rx: 24, rz: 20, y: 10, clear: 40, rough: 0.05, tint: 0x4e4a48, ceilTint: 0x1a1818 },
  { id: 'lab', name: '地下研究施設', sub: '誰も知らない', c: V(-64, -22), rx: 22, rz: 17, y: -3, clear: 14, rough: 0.02, tint: 0x50565c, ceilTint: 0x1c2024 },
  { id: 'memory', name: '記憶の回廊', sub: '残された声', c: V(0, -26), rx: 10, rz: 20, y: 4, clear: 12, rough: 0.03, tint: 0x56545a, ceilTint: 0x1e1e22 },
  { id: 'arena', name: '防衛区画', sub: '都市を守るもの', c: V(0, -62), rx: 20, rz: 15, y: 4, clear: 26, rough: 0.02, tint: 0x4a4a50, ceilTint: 0x18181c },
  { id: 'hollow', name: '天晶脈大空洞', sub: '根の分かれ道', c: V(0, -108), rx: 34, rz: 26, y: 6, clear: 140, rough: 0.4, tint: 0x3a4250, ceilTint: 0x101218 },
  { id: 'bulkhead', name: '上層隔壁', sub: '上へ続く扉', c: V(70, -122), rx: 11, rz: 10, y: 30, clear: 26, rough: 0.03, tint: 0x5a5c62, ceilTint: 0x1e1e22 },
  // hidden pockets
  { id: 'h_ware', name: '沈んだ倉庫', sub: '隠しエリア', c: V(-98, 62), rx: 8, rz: 7, y: -4, clear: 9, rough: 0.05, tint: 0x4a3a32, ceilTint: 0x181414, hidden: true },
  { id: 'h_nest', name: '鉄くずの王の巣', sub: '隠しエリア', c: V(98, 74), rx: 9, rz: 8, y: 6, clear: 12, rough: 0.5, tint: 0x6a4630, ceilTint: 0x201814, hidden: true },
  { id: 'h_mural', name: 'もう一枚の壁画', sub: '隠しエリア', c: V(-28, -40), rx: 7, rz: 6, y: 4, clear: 8, rough: 0.03, tint: 0x5a5658, ceilTint: 0x1e1e20, hidden: true },
];

export const CORRIDORS: Corridor[] = [
  { id: 'lift_ent', a: V(0, 124), b: V(0, 106), y0: 0, y1: 0, w: 4.5, clear: 9 },
  { id: 'ent_plaza', a: V(0, 94), b: V(0, 64), y0: 0, y1: 2, w: 5, clear: 10 },
  { id: 'plaza_flood', a: V(-26, 44), b: V(-48, 44), y0: 2, y1: -4, w: 5, clear: 10 },
  { id: 'plaza_valley', a: V(26, 46), b: V(48, 48), y0: 2, y1: 6, w: 5, clear: 10 },
  { id: 'valley_works', a: V(64, 36), b: V(66, -4), y0: 6, y1: 10, w: 4.5, clear: 9 },
  { id: 'plaza_memory', a: V(0, 22), b: V(0, -10), y0: 2, y1: 4, w: 4, clear: 8 },
  { id: 'plaza_lab', a: V(-16, 28), b: V(-54, -14), y0: 2, y1: -3, w: 4, clear: 9 },
  { id: 'flood_lab', a: V(-66, 28), b: V(-65, -12), y0: -4, y1: -3, w: 4, clear: 7 },
  { id: 'works_memory', a: V(56, -24), b: V(6, -30), y0: 10, y1: 4, w: 4, clear: 8 },
  { id: 'memory_arena', a: V(0, -40), b: V(0, -52), y0: 4, y1: 4, w: 5, clear: 10 },
  { id: 'arena_hollow', a: V(0, -72), b: V(0, -88), y0: 4, y1: 6, w: 5, clear: 12 },
  { id: 'hollow_bulk', a: V(24, -110), b: V(62, -121), y0: 6, y1: 30, w: 5, clear: 12 },
  { id: 'flood_ware', a: V(-82, 50), b: V(-94, 60), y0: -4, y1: -4, w: 3.5, clear: 7 },
  { id: 'valley_nest', a: V(82, 56), b: V(94, 70), y0: 6, y1: 6, w: 3.5, clear: 8 },
  { id: 'memory_mural', a: V(-6, -36), b: V(-24, -40), y0: 4, y1: 4, w: 3, clear: 6 },
];

/** the gap in the west road where the old bridge fell (corridor plaza_lab, as a fraction along it) */
export const CHASM = { id: 'plaza_lab', t0: 0.42, t1: 0.6, depth: 16 };

/** named spots (gameplay and tests) */
export const SPOTS = {
  start: V(0, 127),
  lift: V(0, 130),
  sign: V(-5, 96),
  plaza: V(0, 52),
  shop: V(14, 30),
  ferrum: V(12, 33),
  clock: V(-14, 50),
  fountain: V(0, 46),
  power: V(22, 58),
  minibot: V(-6, 34),
  collector: V(-14, 30),
  dock: V(18, 62),
  pumpHouse: V(-58, 52),
  pumpTerm: V(-56, 54.5),
  house1: V(-70, 40),
  house2: V(-80, 32),
  valleyMid: V(66, 50),
  ledge: V(78, 40),
  lever: V(78, 37),
  gateValley: V(64, 30),
  furnace: V(74, -24),
  forge: V(60, -14),
  bellows: V(80, -16),
  coke: V(56, -26),
  hookPt: V(78, -27),
  loft: V(78, -31),
  slot: V(-35, 6),
  labDoor: V(-52, -18),
  electro: V(-72, -28),
  genPad: V(-62, -32),
  wirePad: V(-70, -34),
  ctrlPad: V(-76, -24),
  archive: V(0, -20),
  arena: V(0, -62),
  termA: V(-14, -62),
  termB: V(14, -62),
  hollowMural: V(-18, -116),
  bulkDoor: V(70, -127),
  crackWall: V(-12, -37),
  nestDoor: V(88, 63),
};

/** flooded district water: a level that the pump lowers */
export const WATER = { level: -1.6, drained: -6.5, full: -1.6 };
export function setWaterLevel(y: number) { WATER.level = y; }

// ── noise ──
function hash(x: number, z: number) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, z: number, oct = 3) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
export const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function segT(x: number, z: number, a: THREE.Vector2, b: THREE.Vector2) {
  const vx = b.x - a.x, vz = b.y - a.y, len2 = vx * vx + vz * vz;
  const raw = ((x - a.x) * vx + (z - a.y) * vz) / len2;
  const t = Math.max(0, Math.min(1, raw)), len = Math.sqrt(len2);
  const beyond = raw < 0 ? -raw * len : raw > 1 ? (raw - 1) * len : 0;
  return { t, d: Math.hypot(x - (a.x + vx * t), z - (a.y + vz * t)), beyond };
}

export function zoneAt(x: number, z: number): { zone: Zone | null; w: number } {
  let best: Zone | null = null, bw = 0;
  const wob = (fbm(x * 0.07, z * 0.07) - 0.5) * 0.14;
  for (const zn of ZONES) {
    const ed = Math.hypot((x - zn.c.x) / zn.rx, (z - zn.c.y) / zn.rz) + wob;
    const w = 1 - smoothstep(0.82, 1.0, ed);
    if (w > bw) { bw = w; best = zn; }
  }
  return { zone: best, w: bw };
}

const _s = { floor: 0, ceil: 0, open: 0 };
function sample(x: number, z: number) {
  const { zone, w: zw } = zoneAt(x, z);
  let open = 0, ceil = 0, W = zw;
  if (zone) {
    open = zone.y + (fbm(x * 0.09, z * 0.09) - 0.5) * 2 * zone.rough;
    ceil = zone.y + zone.clear - fbm(x * 0.05 + 7, z * 0.05) * zone.clear * 0.35;
    // scrap heaps in the valley (walkable mounds; the big ones are colliders in build.ts)
    if (zone.id === 'valley') open += 1.8 * smoothstep(0.55, 0.85, vnoise(x * 0.09, z * 0.09));
    // the hollow floor rises toward the giant root's branches
    if (zone.id === 'hollow') open += 2.5 * smoothstep(0.6, 1, Math.hypot((x - zone.c.x) / zone.rx, (z - zone.c.y) / zone.rz));
  }
  let sw = 0, sy = 0, cwMax = 0, cCeil = -Infinity;
  for (const c of CORRIDORS) {
    const s = segT(x, z, c.a, c.b);
    const cw = (1 - smoothstep(c.w * 0.62, c.w, s.d)) * (1 - smoothstep(0, 2.5, s.beyond));
    if (cw <= 0) continue;
    let cy = c.y0 + (c.y1 - c.y0) * s.t + (vnoise(x * 0.3, z * 0.3) - 0.5) * 0.2;
    if (c.id === CHASM.id && s.t > CHASM.t0 && s.t < CHASM.t1) cy -= CHASM.depth * smoothstep(0, 0.02, Math.min(s.t - CHASM.t0, CHASM.t1 - s.t));
    const k = cw ** 4;
    sw += k; sy += cy * k;
    cwMax = Math.max(cwMax, cw);
    cCeil = Math.max(cCeil, cy + c.clear - vnoise(x * 0.2, z * 0.2) * 1.2);
  }
  if (cwMax > 0) {
    const cy = sy / sw;
    open = W > 0 ? open + (cy - open) * cwMax : cy;
    ceil = Math.max(W > 0.01 && zone ? ceil : -Infinity, cCeil);
    W = Math.max(W, cwMax);
  }
  _s.open = W;
  _s.floor = ROCK + (open - ROCK) * W;
  _s.ceil = W > 0 ? Math.max(ceil, _s.floor + 0.2) : ROCK;
  return _s;
}

/** floor mesh resolution; collision uses the same triangles so feet sit on the drawn floor */
export const FLOOR_SEG = typeof window !== 'undefined' && window.innerWidth < 900 ? 200 : 240;
const FCELL = (HALF * 2) / FLOOR_SEG;
const fgrid = new Float32Array((FLOOR_SEG + 1) * (FLOOR_SEG + 1)).fill(NaN);
const fv = (i: number, j: number) => {
  i = Math.max(0, Math.min(FLOOR_SEG, i)); j = Math.max(0, Math.min(FLOOR_SEG, j));
  const k = j * (FLOOR_SEG + 1) + i;
  let h = fgrid[k];
  if (h !== h) h = fgrid[k] = sample(-HALF + i * FCELL, -HALF + j * FCELL).floor;
  return h;
};
export function heightAt(x: number, z: number) {
  const gx = (x + HALF) / FCELL, gz = (z + HALF) / FCELL;
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
  const ha = fv(i, j), hb = fv(i, j + 1), hd = fv(i + 1, j);
  if (u + v <= 1) return ha + (hd - ha) * u + (hb - ha) * v;
  const hc = fv(i + 1, j + 1);
  return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}
export function ceilAt(x: number, z: number) { return sample(x, z).ceil; }
export function waterAt(x: number, z: number): number | null {
  if (WATER.level <= WATER.drained + 0.05) return null;
  if (x > -40 || z < -10) return null;
  const { zone } = zoneAt(x, z);
  const inFlood = zone && (zone.id === 'flooded' || zone.id === 'h_ware');
  // the south channel ends at a water gate before the lab (z > -6); the west pocket beyond x < -84
  const inTunnel = (Math.abs(x + 66) < 5 && z < 30 && z > -6) || (x < -84 && z > 48);
  return inFlood || inTunnel ? WATER.level : null;
}

export const cityGround: Ground = { heightAt, waterAt, ceilingAt: ceilAt, half: HALF, spawn: { x: SPOTS.start.x, z: SPOTS.start.y } };

export function buildCityMeshes(seg = FLOOR_SEG) {
  const size = HALF * 2;
  const floorG = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const cseg = Math.round(seg * 0.6);
  const ceilG = new THREE.PlaneGeometry(size, size, cseg, cseg).rotateX(Math.PI / 2);
  const fp = floorG.attributes.position as THREE.BufferAttribute, cp = ceilG.attributes.position as THREE.BufferAttribute;
  const fc = new Float32Array(fp.count * 3), cc = new Float32Array(cp.count * 3);
  const c = new THREE.Color(), rock = new THREE.Color(0x3a3430), rockB = new THREE.Color(0x4c4540), dark = new THREE.Color(0x15130f), zc = new THREE.Color();
  const rustC = new THREE.Color(0x8a3a20), paveC = new THREE.Color(0x6a6460);
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    const s = sample(x, z);
    fp.setY(i, s.floor);
    const { zone } = zoneAt(x, z);
    zc.set(zone ? zone.tint : 0x3a3430);
    c.copy(rock).lerp(rockB, vnoise(x * 0.05, s.floor * 0.35));
    if (s.open > 0.6) c.lerp(zc, smoothstep(0.6, 0.95, s.open)).multiplyScalar(0.85 + 0.3 * vnoise(x * 0.4, z * 0.4));
    if (s.floor > 120) c.lerp(dark, 0.7);
    // Ferrion: paved plaza and works, rust streaks everywhere iron has been
    if ((zone?.id === 'plaza' || zone?.id === 'works' || zone?.id === 'arena' || zone?.id === 'memory') && s.open > 0.9) c.lerp(paveC, ((Math.floor(x * 0.5) + Math.floor(z * 0.5)) & 1) ? 0.45 : 0.3);
    if ((zone?.id === 'valley' || zone?.id === 'flooded') && vnoise(x * 0.4 + 3, z * 0.4) > 0.55) c.lerp(rustC, 0.5);
    fc.set([c.r, c.g, c.b], i * 3);
  }
  for (let i = 0; i < cp.count; i++) {
    const cx = cp.getX(i), cz = cp.getZ(i);
    const cs = sample(cx, cz);
    cp.setY(i, cs.ceil);
    const z2 = zoneAt(cx, cz).zone;
    c.set(z2 ? z2.ceilTint : 0x1a1714).multiplyScalar(0.7 + 0.5 * vnoise(cx * 0.3, cz * 0.3));
    cc.set([c.r, c.g, c.b], i * 3);
  }
  floorG.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  ceilG.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  floorG.computeVertexNormals();
  ceilG.computeVertexNormals();
  const floor = new THREE.Mesh(floorG, caveSurface());
  const ceiling = new THREE.Mesh(ceilG, caveSurface(true));
  floor.name = 'floor';
  ceiling.name = 'ceiling';
  return { floor, ceiling };
}
