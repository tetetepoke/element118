// ELEMENT 118 — Chapter 3 「光を失った街」
// Starts right after chapter 2: the lift that climbed the root stops at Ferrion, an old industrial city
// left dark when the roots' light weakened. Story and puzzles follow docs/CHAPTER3.md.
// Shared systems (movement, collision, camera, input, character visuals, BOND effect) are used as they
// are; everything chapter-3 specific lives under src3d/ch3/. Saves only under element118.ch3.*.
import * as THREE from 'three';
import { caveDust } from '../world/caveLife';
import { registerChapter3Data, FORGE, RECORDS, ZN } from './data';
import { registerWildlifeMaterials } from '../gameplay/wildlifeData';
import { registerChapter2Data } from '../ch2/data';
import { readClearedSave, applyCarryOver } from '../core/carryOver';
// chapter 2's elements/materials/items (copper, tin, charcoal…) are part of chapter 3's world too
registerChapter2Data();
registerChapter3Data();
registerWildlifeMaterials();
import { setGround } from '../world/ground';
import { cityGround, ceilAt, heightAt, waterAt, zoneAt, setWaterLevel, SPOTS, ZONES, WATER, type Zone } from './world/city';
setGround(cityGround);
import { buildWorld, type Thing } from './world/build';
import { input, endFrame, initKeyboardMouse, initTouch, bindButton, bindAction, pollInput, onDeviceChange, onGamepad, getLastDevice, padLabel, applySettings, settings as inputSettings } from '../core/input';
import type { ActionName } from '../core/inputConfig';
import { ThirdPersonCamera, CAMERA_TUNING } from '../core/camera';
import { CHAPTER_CAMERA, CHAPTER_CARBON_SCALE, CHAPTER_MOVE_SPEED } from '../core/chapterPresentation';
Object.assign(CAMERA_TUNING, CHAPTER_CAMERA);
import { PlayerController, TUNING as MOVE } from '../player/controller';
import { ProceduralCarbon, ProceduralSilica } from '../player/visual';
import { CollisionDebug } from '../world/collisionDebug';
import { BondFx } from '../fx/bondFx';
import { ui, wait, showScan, showBag, handleInventoryInput, showCodex, setAutoAdvance, autoAdvance, showGot, dismissGot, gotIsOpen } from '../ch1/ui';
import { viewerStats } from '../ch1/itemViewer';
import { sfx, startAudio } from '../ch1/audio';
import { ITEMS, MATERIALS, ELEMENTS, type ElementSymbol } from '../ch1/game/materials';
import { newKnowledge, noteScan, level, type KnowledgeState } from '../ch1/game/knowledge';
import { craftFromInventory, restoreTool, toolWear, type SavedTool, partsNeeded, toolMesh, type Tool, type ToolDesign } from '../ch1/game/craft';
import { canBreak, canHarvest, HANDS, STAT_JA, type Power } from '../ch1/game/interact';
import { ProceduralCupra, buildCuOverlay } from '../ch2/world/actors';
import { ProceduralFerrum, buildFeOverlay } from './world/actors';
import type { MagObj } from './world/magnet';
import { Boss } from './boss';

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
if (params.has('auto')) setAutoAdvance(true);

// ── renderer (no sky in this chapter: lamps, furnaces, roots and machines give the light) ──
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance' }); } catch { $('fail').style.display = 'flex'; throw new Error('WebGL not available'); }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const FOG = { color: 0x0a0b10, near: 12, far: 95 };
scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far);
scene.background = new THREE.Color(FOG.color);
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 700);
const hemi = new THREE.HemisphereLight(0x6a7896, 0x2a2016, 0.95);
scene.add(hemi);
const ATMOS: Record<string, { fog: number; near: number; far: number; sky: number; ground: number; hemi: number }> = {
  default: { fog: FOG.color, near: FOG.near, far: FOG.far, sky: 0x6a7896, ground: 0x2a2016, hemi: 0.95 },
  plaza: { fog: 0x14121a, near: 12, far: 100, sky: 0x8a8aa8, ground: 0x3a3028, hemi: 1.1 },
  flooded: { fog: 0x1a0e0c, near: 8, far: 70, sky: 0x9a6a5a, ground: 0x3a1a14, hemi: 1.0 },
  valley: { fog: 0x1e140e, near: 9, far: 80, sky: 0xa07a5a, ground: 0x4a2a18, hemi: 1.1 },
  works: { fog: 0x161214, near: 10, far: 90, sky: 0x8a7a7a, ground: 0x3a2a24, hemi: 1.05 },
  lab: { fog: 0x0e1418, near: 8, far: 60, sky: 0x8aa8c8, ground: 0x202a30, hemi: 1.1 },
  hollow: { fog: 0x080a14, near: 16, far: 170, sky: 0x5a7ac8, ground: 0x1a1a24, hemi: 1.0 },
};
let fogLocked = false;
const atmosFog = new THREE.Color(), atmosSky = new THREE.Color(), atmosGround = new THREE.Color();

const world = buildWorld();
scene.add(world.root);
const dust = caveDust(isTouch);
scene.add(dust.mesh);
const cullList: { o: THREE.Object3D; c: THREE.Vector3; r: number; thin?: boolean }[] = [];
{
  const box = new THREE.Box3(), sph = new THREE.Sphere();
  world.root.updateMatrixWorld(true);
  for (const o of world.root.children) {
    if (o.name === 'floor' || o.name === 'ceiling' || o.name === 'wall_crawler') continue;
    if (o === world.parts.guardian.root || o === world.parts.water) continue;
    box.setFromObject(o);
    if (box.isEmpty()) continue;
    box.getBoundingSphere(sph);
    if (sph.radius > 70) continue;
    const sz = box.getSize(new THREE.Vector3());
    cullList.push({ o, c: sph.center.clone(), r: sph.radius, thin: (Math.max(sz.x, sz.z) < 0.6 && sz.y > 1.5) || Math.max(sz.x, sz.y, sz.z) < 0.8 });
  }
}
let cullT = 0;
function cullFar(dt: number) {
  cullT -= dt;
  if (cullT > 0) return;
  cullT = 0.2;
  const far = (scene.fog as THREE.Fog).far, cp = camera.position;
  thinNear.length = 0;
  for (const k of cullList) {
    if (k.o.userData.keep) continue;
    // only undo our own culling: things hidden by the story (collected records, fixed leaks…) stay hidden
    const ud = k.o.userData, want = !ud.gone && k.c.distanceTo(cp) - k.r < far;
    if (!want && k.o.visible) { k.o.visible = false; ud.culled = true; }
    else if (want && ud.culled) { k.o.visible = true; ud.culled = false; }
    if (ud.nearHid || (k.o.visible && k.thin && Math.hypot(k.c.x - cp.x, k.c.z - cp.z) < 8)) thinNear.push(k);
  }
}
// thin props (lamp posts, rails…) right next to the camera fill the screen as a black wedge: hide them
// while they sit between the camera and Carbon
const thinNear: typeof cullList = [];
function hideThinNearCamera() {
  const cp = camera.position, pp = P();
  const toP = Math.hypot(pp.x - cp.x, pp.z - cp.z);
  for (const k of thinNear) {
    const d = Math.hypot(k.c.x - cp.x, k.c.z - cp.z);
    const ud = k.o.userData, hide = d < (k.r < 0.5 ? 1.2 : 2.2) && d < toP;
    if (hide && k.o.visible) { k.o.visible = false; ud.nearHid = true; }
    else if (!hide && ud.nearHid) { k.o.visible = !ud.gone && !ud.culled; ud.nearHid = false; }
  }
}
// magnet-moved things move: never cull them by their first position
for (const o of world.magnet.objs) o.mesh.userData.keep = true;
for (const m of world.parts.girders) m.userData.keep = true;
world.parts.beam.userData.keep = true;
world.parts.barrier.userData.keep = true;
const POOL = isTouch ? 5 : 7;
const pool: THREE.PointLight[] = [];
for (let i = 0; i < POOL; i++) { const l = new THREE.PointLight(0xffffff, 0, 34, 1.3); scene.add(l); pool.push(l); }
const crystalLight = new THREE.PointLight(0x5ab8ff, 6, 7, 1.6);
scene.add(crystalLight);

// ── characters ──
const S3 = CHAPTER_CARBON_SCALE;
const carbon = new ProceduralCarbon({ smooth: true, scale: S3 });
scene.add(carbon.root);
const cuOverlay = buildCuOverlay();
const feOverlay = buildFeOverlay();
cuOverlay.scale.setScalar(S3); feOverlay.scale.setScalar(S3);
carbon.root.add(cuOverlay, feOverlay);
const player = new PlayerController(carbon, world.colliders);
player.speedMul = CHAPTER_MOVE_SPEED;
const silica = new ProceduralSilica({ smooth: true, scale: S3 });
const cupra = new ProceduralCupra(S3);
const ferrum = new ProceduralFerrum(S3);
scene.add(silica.root, cupra.root, ferrum.root);
ferrum.root.position.set(SPOTS.ferrum.x, heightAt(SPOTS.ferrum.x, SPOTS.ferrum.y), SPOTS.ferrum.y);
const fx = new BondFx();
scene.add(fx.root);
world.parts.guardian.plates.forEach((pl, i) => world.magnet.add({ id: `plate_${i}`, kind: 'plate', mesh: pl, hx: 0.6, hy: 0.8, hz: 0.1, mass: 90, magnetic: true, label: '脚の装甲板' }));
const boss = new Boss(world.parts.guardian, world.parts.bossCol, new THREE.Vector3(SPOTS.arena.x, 0, SPOTS.arena.y), world.parts.barrier);
scene.add(boss.fx);
const cam = new ThirdPersonCamera(camera, world.colliders);
cam.extraSolid = (x, y, z) => y > ceilAt(x, z) - 0.35 || y < heightAt(x, z);
const colDebug = new CollisionDebug(scene, world.colliders);
const DEV_KEY = 'element118.ch3.dev';
try { colDebug.visible = JSON.parse(localStorage.getItem(DEV_KEY) ?? '{}').collision === true; } catch { /* off */ }
const blob = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d')!; const grd = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = grd; c.fillRect(0, 0, 64, 64);
  const s = 1.2 * S3;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  scene.add(m); return m;
})();
// where a carried iron thing would land (green = ok, red = no)
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x60ff90, wireframe: true, transparent: true, opacity: 0.7 }));
ghost.visible = false;
scene.add(ghost);
// light that Carbon carries with the steel lantern
const lanternLight = new THREE.PointLight(0xffc880, 0, 12, 1.4);
scene.add(lanternLight);
// Carbon's hand light (ライト button): lights up the surroundings from the start of the chapter
const handLight = new THREE.PointLight(0xfff0d8, 0, 18, 1.2);
scene.add(handLight);

// ── state (saved) ──
type Who = 'silica' | 'cupra' | 'ferrum';
type Mode = 'none' | 'merged' | 'follow' | 'wait';
type Form = 'normal' | 'sic' | 'cu' | 'fe';
interface Save {
  v: 1;
  flags: Record<string, boolean>;
  inv: Record<string, number>;
  tools: SavedTool[];
  light?: boolean;
  equipped: number | null;
  k: KnowledgeState;
  form: Form;
  partners: Record<Who, Mode>;
  waitAt: Partial<Record<Who, [number, number]>>;
  pads: Record<string, 'wire' | 'gear' | undefined>;
  broken: string[];
  notes: string[];
  records: string[];
  sub: Record<string, boolean>;
  mag: Record<string, [number, number, number] | boolean>;
  bossPhase: number;
  choice?: 'repair' | 'break';
  pos?: [number, number, number];
  seen: string[];
  seenEl: string[];
}
const SAVE_KEY = 'element118.ch3.save';
/** chapter 3 begins right after chapter 2: SCAN / HARVEST / CREATE / BOND / BREAK known, Silica and Cupra along */
function fresh(): Save {
  const k = newKnowledge();
  Object.assign(k, { scan: true, harvest: true, create: true, bond: true, breakSkill: true });
  k.el = { C: 2, O: 2, Si: 2, Cu: 2, Fe: 1, H: 1 };
  (k.el as Record<string, number>).Sn = 1;
  k.scanned = ['stone', 'water', 'wood', 'quartz', 'native_copper'];
  return {
    v: 1, flags: {}, inv: { stick: 2, fiber: 2, copper_wire: 1, charcoal: 1 }, tools: [], equipped: null, k, form: 'normal',
    partners: { silica: 'follow', cupra: 'follow', ferrum: 'none' }, waitAt: {}, pads: {}, broken: [],
    notes: ['天晶脈：天の光を運ぶ脈。「天」とは何か', 'キュプラも上から落ちてきた。仮面の文字は何？', '根は、どこから始まっているのか'],
    records: [], sub: {}, mag: {}, bossPhase: 0, seen: ['stick', 'fiber', 'copper_wire', 'charcoal'], seenEl: ['C', 'O', 'Si', 'Cu'],
  };
}
let S: Save = fresh();
let tools: Tool[] = [];
function loadSave(): Save | null {
  try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; const s = JSON.parse(raw) as Save; return s && s.v === 1 ? s : null; } catch { return null; }
}
let lastSavedAt = 0; // for the settings panel's save section
function persist() {
  syncShieldVisual();
  try {
    S.pos = [player.pos.x, player.pos.y, player.pos.z];
    S.tools = tools.map((t) => ({ design: t.design, uses: t.uses, capacity: t.stats.durability }));
    S.equipped = equipped ? tools.indexOf(equipped) : null;
    for (const o of world.magnet.objs) {
      if (o.kind === 'box' || o.kind === 'beam') { if (o !== world.magnet.held) S.mag[o.id] = [o.home.x, o.home.y, o.home.z]; }
      else S.mag[o.id] = !!o.on;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(S));
    lastSavedAt = Date.now();
  } catch { /* storage blocked: the game still runs */ }
}
const flag = (f: string) => !!S.flags[f];
function setFlag(f: string) { if (S.flags[f]) return; S.flags[f] = true; updateMission(); persist(); }
function note(n: string) { if (!S.notes.includes(n)) S.notes.push(n); }
async function gotItem(id: string, n = 1) {
  if (S.seen.includes(id)) { ui.toast(`＋ ${ITEMS[id].nameJa} ×${n}`); return; }
  S.seen.push(id); persist();
  await showGot({ subject: { kind: 'item', id }, tag: 'NEW', title: ITEMS[id].nameJa, count: n });
}
async function understood(sym: ElementSymbol, text?: string) {
  if (S.seenEl.includes(sym)) return;
  S.seenEl.push(sym); persist();
  const e = ELEMENTS[sym];
  sfx.chime(true);
  await showGot({ subject: { kind: 'element', symbol: sym }, tag: 'UNDERSTOOD', title: sym, line2: String(e.z), line3: `${e.en}<br>${e.nameJa}`, note: text });
}

// The existing shield works when carried. Mirror possession on the rig without changing that rule.
let shieldVisual: THREE.Mesh | undefined;
function syncShieldVisual() {
  if (!has('steel_shield')) {
    if (shieldVisual) shieldVisual.visible = false;
    return;
  }
  if (!shieldVisual) {
    const outline = new THREE.Shape();
    outline.moveTo(-0.21, 0.29);
    outline.lineTo(0.21, 0.29);
    outline.lineTo(0.19, -0.08);
    outline.lineTo(0, -0.33);
    outline.lineTo(-0.19, -0.08);
    outline.closePath();
    shieldVisual = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.035, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }),
      new THREE.MeshStandardMaterial({ color: ITEMS.steel_shield.color, metalness: 0.68, roughness: 0.43 }));
    shieldVisual.name = 'inventory-steel-shield';
    shieldVisual.position.set(0.15, -0.14, 0.1);
    shieldVisual.rotation.y = -0.28;
    carbon.equipmentAnchor('shield').add(shieldVisual);
  }
  shieldVisual.visible = true;
}

// ── tools ──
let equipped: Tool | null = null;
let handMesh: THREE.Object3D | null = null;
function equip(t: Tool | null) {
  equipped = t;
  if (handMesh) carbon.rightHand.remove(handMesh);
  handMesh = null;
  if (t) { handMesh = toolMesh(t.design); carbon.rightHand.add(handMesh); }
  const tag = $('toolTag');
  tag.style.display = t ? 'inline-block' : 'none';
  if (t) tag.textContent = `${t.name}（${t.uses}）`;
}
const addItem = (id: string, n = 1) => { S.inv[id] = (S.inv[id] ?? 0) + n; };
const has = (id: string, n = 1) => (S.inv[id] ?? 0) >= n;
const take = (id: string, n = 1) => { S.inv[id] = (S.inv[id] ?? 0) - n; };
function power(): Power {
  let p: Power = { ...HANDS };
  if (equipped) p = { cut: equipped.stats.cut, impact: equipped.stats.impact, pierce: equipped.stats.pierce, source: equipped.name };
  if (S.form === 'sic' && 9 > p.impact) p = { ...p, impact: 9, source: 'SiC FORM（HARD BREAK）' };
  return p;
}
function useTool(hardness: number) {
  if (!equipped || power().source.startsWith('SiC')) return;
  equipped.uses -= toolWear(equipped, hardness);
  if (equipped.uses <= 0) {
    const t = equipped;
    ui.toast(`${t.name}がこわれた。部品はもどってきた。`);
    for (const id of Object.keys(partsNeeded(t.design))) if (!ITEMS[id]?.binding) addItem(id);
    tools.splice(tools.indexOf(t), 1);
    equip(null);
  } else equip(equipped);
}

// ── missions ──
function updateMission() {
  const f = flag;
  if (!f('start')) return;
  if (!f('ferrum_met')) return ui.mission('止まった時間', f('plaza') ? '明かりのついた工房（広場の東）' : '昇降機をおりて、街の奥へ');
  if (!f('drained')) return ui.mission('赤く染まった水', '水没区画（広場の西）の排水ポンプを動かす');
  if (!f('felink')) return ui.mission('鉄くずの谷', 'フェルムは谷（広場の東）へ部品をさがしに行った');
  if (!f('valley_gate')) return ui.mission('Fe LINK', '高い足場の上の「門の鎖」を、磁力で引く（鉄の箱を足場に）');
  if (!f('fire')) {
    const need = [!f('bellows') ? '送風機（フェルムに直してもらう）' : '', !f('blower') ? '送風機の端子に電気' : '', !has('coke') ? 'コークス' : ''].filter(Boolean).join('　／　');
    return ui.mission('炉に火を灯せ', need || '溶鉱炉に火を入れる');
  }
  if (!has('steel_gear') && !f('lab_gear')) return ui.mission('鋼をつくる', '鍛冶台：鉄 → 鋼 → 鋼の歯車');
  if (!f('electro')) return ui.mission(f('lab') ? '二つに分かれる水' : '誰も知らない研究所', f('lab') ? '発電機に歯車・配線・制御盤、黒鉛電極で装置を動かす' : '西の道のくずれた橋（橋材）か、水没区画の南の水路から');
  if (!f('memory')) return ui.mission('帰ってこない人々', '記録の回廊（広場の南）');
  if (!f('boss_done')) return ui.mission('都市を守り続けたもの', '防衛区画へ');
  if (!f('hollow')) return ui.mission('その先へ', '防衛区画の南、天晶脈大空洞');
  if (!f('lights')) return ui.mission('光が戻る日', '広場の発電室に、水素と酸素のタンクを');
  if (!f('ending')) return ui.mission('上から聞こえる声', '大空洞の東の坂の上、上層隔壁へ');
  ui.mission('第3章クリア', '自由に探索できる');
}

// ── interaction targets ──
const tmp = new THREE.Vector3();
function nearest(filter: (t: Thing) => boolean, extra = 0.6) {
  let best: Thing | null = null, bd = Infinity;
  for (const t of world.things) {
    if (t.broken || !filter(t)) continue;
    const d = Math.hypot(t.pos.x - player.pos.x, t.pos.z - player.pos.z);
    if (d > t.r + extra || Math.abs(t.pos.y - player.pos.y) > 4 + t.r * 0.5) continue;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
const isActionable = (t: Thing) => t.kind !== 'scan' && !(t.kind === 'record' && S.records.includes(t.id));
function actionLabel(t: Thing): string {
  switch (t.kind) {
    case 'npc': return '話す';
    case 'node': return `取る（${t.label}）`;
    case 'record': return `読む（${t.label}）`;
    case 'hook': return has('steel_hook') ? `フックで登る（${t.label}）` : `しらべる（${t.label}）`;
    case 'slot': return has('steel_beam') ? '橋材をかける' : 'しらべる（くずれた橋）';
    case 'lamp': return `直す（${t.label}）`;
    case 'pad': return padOn(t.id) ? `つながっている（${t.label}）` : `つなぐ（${t.label}）`;
    case 'obstacle': { const c = canBreak(t.mat, power()); return c.ok ? `こわす（${t.label}）` : `しらべる（${t.label}）`; }
    default: return t.id === 'forge' ? '鍛冶台をつかう' : `しらべる（${t.label}）`;
  }
}

// ── cutscene camera ──
let cine: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
let cutscene = false;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function setCine(px: number, py: number, pz: number, lx: number, ly: number, lz: number, snap = false) {
  cine = { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz) };
  if (snap) { camPos.copy(cine.pos); camLook.copy(cine.look); }
}
async function scene_(fn: () => Promise<void>) {
  cutscene = true; player.locked = true;
  try { await fn(); } finally { cutscene = false; player.locked = false; cine = null; }
}
const P = () => player.pos;
const vis = (w: Who) => (w === 'silica' ? silica : w === 'cupra' ? cupra : ferrum);
const at = (v: { x: number; y: number }) => new THREE.Vector3(v.x, heightAt(v.x, v.y), v.y);

// ── choice / record panel ──
let choiceOpen = false;
function choose(title: string, opts: { label: string; sub?: string; ok: boolean; run: () => void | Promise<void> }[], body = '') {
  choiceOpen = true;
  $('choicePanel').innerHTML = `<button class="small close" id="chX">とじる</button><h2>${title}</h2>${body ? `<div class="rec">${body}</div>` : ''}` +
    opts.map((o, i) => `<button class="opt" data-i="${i}" ${o.ok ? '' : 'disabled'}>${o.label}${o.sub ? `<div class="need">${o.sub}</div>` : ''}</button>`).join('');
  const close = () => { ui.close('choiceWrap'); choiceOpen = false; };
  $('chX').onclick = close;
  document.querySelectorAll<HTMLButtonElement>('#choicePanel button.opt').forEach((b) => (b.onclick = () => { close(); void opts[Number(b.dataset.i)].run(); }));
  ui.open('choiceWrap');
}
function readRecord(id: string) {
  const r = RECORDS[id];
  if (!S.records.includes(id)) { S.records.push(id); note(`記録：${r.title}`); sfx.chime(true); ui.toast(`記録 ${S.records.length} / 15　${r.title}`); }
  if (id === 'r_mural2' && !S.sub.mural) { S.sub.mural = true; void subDone('もう一枚の壁画'); }
  const t = world.things.find((k) => k.id === id);
  if (t?.obj) t.obj.visible = false;
  choose(r.title, [{ label: 'とじる', ok: true, run: () => {} }], r.text);
  persist();
}

// ══════════ story ══════════
async function prologue() {
  await scene_(async () => {
    ui.fade(true, 10);
    sfx.ambience(true);
    player.teleport(SPOTS.start.x, SPOTS.start.y);
    silica.root.position.copy(P()).add(new THREE.Vector3(1.2, 0, 0.8));
    cupra.root.position.copy(P()).add(new THREE.Vector3(-1.2, 0, 0.8));
    setCine(0, 6, 136, 0, 1, 120, true);
    await wait(400);
    sfx.clank(0.5); sfx.rumble(1.4); shake = 0.4;
    await ui.caption('ガタン……！', 1300);
    await ui.fade(false, 1500);
    await ui.say('キュプラ', '……止まっちゃった。');
    await ui.say('シリカ', 'ここ、街……？');
    setCine(-5, 4, 112, 0, 4, 96);
    await wait(1800);
    sfx.drip();
    await ui.say('カーボン', '暗い。……水の落ちる音しかしない。');
    await ui.say('キュプラ', '街灯がこわれてる。ううん……電気が来てないんだ。');
    await ui.say('シリカ', 'さびのにおいがする。');
    setFlag('start');
  });
  ui.toast('SCAN で、まわりの物をしらべてみよう');
}

async function meetFerrum() {
  await scene_(async () => {
    setFlag('plaza');
    const f = ferrum.root.position;
    setCine(f.x + 4, f.y + 2.4, f.z + 5, f.x, f.y + 0.8, f.z, true);
    ferrumWork = true;
    sfx.clank(1); await wait(500); sfx.clank(1.2); await wait(500);
    await ui.say('？？？', '……だれだ。');
    ferrumWork = false;
    ferrum.root.rotation.y = Math.atan2(P().x - f.x, P().z - f.z);
    await ui.say('カーボン', 'カーボン。こっちは、シリカとキュプラ。昇降機で来たんだ。');
    await ui.say('フェルム', '……フェルム。この街の、修理屋だ。');
    await ui.say('シリカ', 'ほかの人は？');
    await ui.say('フェルム', 'みんな、上へ行った。根の光が弱くなって、街が動かなくなったから。');
    await ui.say('カーボン', 'ひとりで、ずっと直してるの？');
    await ui.say('フェルム', '帰ってくる。だから、直しておかないと。');
    await ui.say('キュプラ', 'でも……この街、電気がぜんぜん足りてないよ。線をさわれば、わかる。');
    await ui.say('フェルム', '……じゃあ、直せるのか？');
    await ui.say('カーボン', 'やってみる。');
    await ui.say('フェルム', '西の水没区画に、排水ポンプがある。水が引けば、沈んだ配電盤が使えるようになる。');
    await ui.say('フェルム', 'おれは谷で部品をさがす。……むりはするな。');
    note('フェルム：「帰ってくる。だから、直しておかないと」');
  });
  setFlag('ferrum_met');
  ferrumGone = true;
}
let ferrumWork = false, ferrumGone = false;

async function pumpOn() {
  await scene_(async () => {
    setFlag('drained');
    const ph = SPOTS.pumpHouse;
    setCine(ph.x + 10, 4, ph.y + 10, ph.x - 8, -2, ph.y - 8, true);
    sfx.rumble(2.5);
    await wait(1500);
    await ui.say('カーボン', '動いた……！　水が、引いていく。');
    drainT = 0;
    await wait(2500);
    await ui.say('シリカ', '水が赤かったのは、鉄がさびて、とけ出していたから？');
    await ui.say('カーボン', '鉄は、水と酸素にふれると、さびる。……この街は、ずっと水につかってたんだ。');
    await ui.say('', '本物の科学：鉄のさびは、鉄が水と酸素にふれてゆっくり反応してできる。一つの物質ではなく、いくつかの物質がまざったもの。');
    await ui.say('キュプラ', 'フェルムは、谷へ行くって言ってた。追いかけよう。');
    note('鉄のさびには、水と酸素が関係している');
  });
  if (S.partners.cupra === 'wait') { S.partners.cupra = 'follow'; delete S.waitAt.cupra; }
  persist();
}
let drainT = -1;

async function valleyTrap() {
  await scene_(async () => {
    const m = SPOTS.valleyMid, y = heightAt(m.x, m.y);
    player.teleport(m.x, m.y);
    ferrum.root.visible = true;
    ferrumGone = false;
    ferrum.root.position.set(m.x + 6, heightAt(m.x + 6, m.y + 4), m.y + 4);
    setCine(m.x + 7, y + 4, m.y + 7, m.x, y + 0.6, m.y, true);
    await ui.say('フェルム', '……来たのか。');
    sfx.rumble(2); shake = 0.6;
    await ui.caption('ゴゴゴ……', 900);
    // girders fall around Carbon
    girderFall = 0;
    for (const g of world.parts.girders) g.visible = true;
    await wait(1200);
    sfx.crunch(); shake = 0.5;
    await ui.say('シリカ', 'カーボン！');
    await ui.say('カーボン', '……出られない。鉄骨が重なってる。');
    await ui.say('フェルム', '動くな。');
    ferrum.root.rotation.y = Math.atan2(m.x - ferrum.root.position.x, m.y - ferrum.root.position.z);
    ferrum.playAction('bond');
    sfx.chime(true);
    girderLift = 0;
    await wait(2200);
    await ui.say('カーボン', '浮いた……！');
    await ui.say('フェルム', '鉄は、おれの言うことを聞く。……磁石みたいなものだ。');
    await ui.say('キュプラ', 'フェルムも、元素なんだ。……仮面に Fe って書いてある。');
    await ui.say('フェルム', '気がついたら、この街にいた。工房のじいさんが拾ってくれた。');
    await ui.say('カーボン', 'ぼくたちも、みんな上から落ちてきたんだ。');
    await ui.say('フェルム', '……そうか。');
    await ui.say('フェルム', 'おまえ、つながれるんだろ。試してみろ。');
    S.partners.ferrum = 'follow';
    ferrum.root.position.copy(P()).add(new THREE.Vector3(1.2, 0, 1));
    await doBond('ferrum', true);
    S.k.el.Fe = 2;
    await understood('Fe', 'フェルムとつながって、わかった。');
    ui.toast('BOND：Fe ＋ C → Fe LINK（鉄の物を引き寄せる・動かす）', true, 4000);
    await ui.say('', 'Fe LINK はゲームの能力（フィクション）。本物の鉄は磁石につくが、銅やアルミニウムはつかない。');
    await ui.say('フェルム（声）', '鉄の箱は運べる。置ける場所は、平らで、ほかの物がない所だけだ。');
  });
  setFlag('felink');
  persist();
}
let girderFall = -1, girderLift = -1;

async function fireUp() {
  await scene_(async () => {
    take('coke');
    const f = SPOTS.furnace, y = heightAt(f.x, f.y);
    setCine(f.x + 8, y + 4, f.y + 12, f.x, y + 3, f.y, true);
    sfx.rumble(2.6); shake = 0.3;
    fireT = 0;
    await wait(2000);
    await ui.say('フェルム', '……火が入った。何年ぶりだ。');
    await ui.say('カーボン', 'コークスは、ほとんど C。ぼくと同じだ。');
    await ui.say('シリカ', '送風機の風が、火を強くしてる。');
    await ui.say('', '本物の科学：物が燃えるには酸素が必要。酸素は燃えるのを助ける気体で、酸素そのものは燃料ではない。');
    await ui.say('フェルム', '鉄だけじゃ、やわらかすぎる。炭素を少し入れて、鋼にする。……鍛冶台を使え。');
  });
  setFlag('fire');
}

async function labArrive() {
  await scene_(async () => {
    setFlag('lab');
    const c = ZONES.find((z) => z.id === 'lab')!.c;
    setCine(c.x + 8, heightAt(c.x, c.y) + 4, c.y + 10, c.x - 6, heightAt(c.x, c.y) + 1, c.y + 10, true);
    await wait(1500);
    await ui.say('キュプラ', '……ここ、なに？　街の地図にのってない。');
    await ui.say('フェルム', '知らない。こんな場所があったなんて。');
    await ui.say('シリカ', 'ガラスの入れ物が、たくさん。');
    await ui.say('カーボン', 'ラベルに……記号と、数字。');
  });
}

async function runElectro() {
  await scene_(async () => {
    take('graphite_rod');
    const e = SPOTS.electro, y = heightAt(e.x, e.y);
    setCine(e.x + 1, y + 2.4, e.y - 5, e.x, y + 1.2, e.y, true);
    sfx.rumble(1.2);
    electroT = 0;
    await wait(1500);
    await ui.say('カーボン', '黒鉛の電極……これも炭素だ。電気を通す。');
    await ui.say('キュプラ', '電気が水の中を通ってる。泡が出てきた！');
    await wait(1800);
    await ui.say('シリカ', '片方のタンクに、もう片方の倍くらい、たまってる。');
    await ui.say('フェルム', '多い方が水素、少ない方が酸素だ。じいさんの本に書いてあった。');
    await ui.say('', '本物の化学：水の電気分解　2H₂O → 2H₂ + O₂（電気を流して、設備の中で起こる）。できる水素と酸素の体積の比は 2：1。');
    await ui.say('', '水素と酸素がまざった状態で火がつくと爆発的に反応するので、この装置は別々のタンクに集めている。家でまねをしないこと。');
    await ui.say('カーボン', '水は、H と O でできてたんだ。');
  });
  addItem('h2_tank'); addItem('o2_tank');
  await gotItem('h2_tank'); await gotItem('o2_tank');
  S.k.el.H = 2;
  await understood('H', '水を電気で分けて、出てきた軽い気体。');
  if (S.partners.silica === 'wait') S.partners.silica = 'follow';
  if (S.partners.cupra === 'wait') S.partners.cupra = 'follow';
  S.waitAt = {};
  setFlag('electro');
  ui.toast('研究所の制御が戻った：記録の回廊の扉がひらいた', true);
  persist();
}
let electroT = -1;

async function memoryScene() {
  await scene_(async () => {
    setFlag('memory');
    for (const id of ['r_audio1', 'r_audio2']) if (!S.records.includes(id)) { S.records.push(id); const t = world.things.find((k) => k.id === id); if (t?.obj) t.obj.visible = false; }
    setCine(4, heightAt(0, -22) + 2.4, -14, 0, heightAt(0, -22) + 1.2, -28, true);
    await ui.say('（声）', '天晶脈の光量低下が止まらない。');
    await ui.say('（声）', '住民を、上層へ避難させる。');
    await ui.say('（声）', '……工房の子は、まだ見つからないのか。');
    await wait(600);
    await ui.say('フェルム', '……おれのことだ。あの日、谷に部品を取りに行ってた。');
    await ui.say('フェルム', 'もどったら、だれもいなかった。だから、ずっと直してたんだ。帰ってきたとき、困らないように。');
    await ui.say('キュプラ', 'だったら、会いに行けばいいじゃない。');
    await ui.say('フェルム', '……え？');
    await ui.say('キュプラ', 'みんな上にいるんでしょ。わたしたちも、上へ行くの。いっしょに行こう。');
    await ui.say('フェルム', '……考えておく。');
    note('フェリオンの人々は、上層へ避難した');
    arenaOpenT = 0;
    sfx.rumble(1.5);
    ui.toast('防衛区画への扉がひらいた', true);
  });
}
let arenaOpenT = -1;

// ── the boss ──
let bossPhaseT = -1;
let hurtT = 0;
function hurt(dmg: number, from: THREE.Vector3) {
  hurtT = 0.4;
  sfx.clank(0.7);
  shake = 0.3;
  const away = new THREE.Vector3(P().x - from.x, 0, P().z - from.z).normalize();
  player.pos.addScaledVector(away, 0.8);
  ui.toast(dmg < 1 ? '盾で受けた！' : 'ぐっ……！');
  renderHearts();
}
function renderHearts() {
  const h = $('hearts');
  if (boss.phase < 1 || boss.phase > 2) { h.style.display = 'none'; return; }
  h.style.display = 'block';
  let s = '';
  for (let i = 0; i < boss.maxHp; i++) s += boss.hp >= i + 1 ? '●' : boss.hp > i ? '◐' : '○';
  h.innerHTML = `FER-01　${s}`;
}
async function bossStart() {
  await scene_(async () => {
    setFlag('boss_seen');
    const a = SPOTS.arena, y = heightAt(a.x, a.y);
    player.teleport(a.x, a.y + 10);
    setCine(a.x + 10, y + 5, a.y + 14, a.x, y + 5, a.y - 6, true);
    await wait(800);
    sfx.rumble(3); shake = 0.5;
    boss.kneel(false);
    await ui.caption('ズン……', 900);
    await ui.say('FER-01', '侵入者を確認。都市防衛機構、起動。');
    await ui.say('フェルム', 'アイアンガーディアン……！　街を守る機械だ。おれたちを、敵だと思ってる。');
    await ui.say('フェルム', '踏みつけのあと、足の装甲が開く。Fe LINK ならはがせる。……衝撃の輪は、跳んでよけろ！');
    for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) if (S.partners[w] === 'follow') vis(w).root.position.copy(P()).add(new THREE.Vector3(w === 'silica' ? 2 : w === 'cupra' ? -2 : 0, 0, 2));
  });
  boss.start(1);
  S.bossPhase = 1;
  renderHearts();
}
async function bossPhase2() {
  await scene_(async () => {
    const a = SPOTS.arena;
    setCine(a.x + 8, heightAt(a.x, a.y) + 4, a.y + 10, boss.pos.x, boss.pos.y + 4, boss.pos.z, true);
    sfx.rumble(2);
    await ui.say('FER-01', '装甲損傷。出力を、中心核へ。');
    await ui.say('キュプラ', '中の回路が光ってる……近づいたらしびれる！');
    await ui.say('キュプラ', '両わきの端子で、安全回路に切りかえよう。Cu LINK で端子に立つか、わたしが立つ！');
  });
  boss.start(2);
  S.bossPhase = 2;
  renderHearts();
}
async function bossPhase3() {
  await scene_(async () => {
    boss.start(3);
    S.bossPhase = 3;
    renderHearts();
    const b = boss.pos;
    setCine(b.x + 6, b.y + 3, b.z + 8, b.x, b.y + 3, b.z, true);
    sfx.rumble(1.5);
    await wait(1000);
    await ui.say('FER-01', '住民を……保護……');
    await ui.say('FER-01', '都市を……維持……');
    await ui.say('フェルム', '……ずっと、ひとりで街を守ってたのか。おれと同じだ。');
    await ui.say('シリカ', 'カーボン、どうする？');
  });
  persist();
}
function bossChoice() {
  const canRepair = has('repair_kit') || (has('steel_gear') && has('copper_wire') && has('steel'));
  choose('FER-01', [
    { label: 'BREAK：戦闘機能を止める', sub: '動力を切り、部品を回収する。もう動かない。', ok: true, run: () => void bossEnd('break') },
    { label: 'REPAIR：修理する', sub: canRepair ? '誤った判断の回路を直し、街の復旧を手伝ってもらう。' : '修理キット（歯車・銅線・鋼）が必要。補給箱や鍛冶台で用意できる。', ok: canRepair, run: () => void bossEnd('repair') },
  ], 'ひざをついた防衛機構。中心核の光が、弱く点滅している。');
}
async function bossEnd(c: 'repair' | 'break') {
  await scene_(async () => {
    S.choice = c;
    if (c === 'repair') { if (has('repair_kit')) take('repair_kit'); else { take('steel_gear'); take('copper_wire'); take('steel'); } }
    const b = boss.pos;
    setCine(b.x + 6, b.y + 3, b.z + 8, b.x, b.y + 3, b.z, true);
    if (c === 'break') {
      sfx.crunch(); shake = 0.4;
      (world.parts.guardian.core.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
      (world.parts.guardian.visor.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
      await ui.say('カーボン', '……ごめん。止めるね。');
      await ui.say('FER-01', '機能……停止……');
      await ui.say('フェルム', '部品は、無駄にしない。街のために使う。');
      addItem('steel', 3); await gotItem('steel', 3);
    } else {
      sfx.chime(true);
      (world.parts.guardian.visor.material as THREE.MeshStandardMaterial).color.setHex(0x40ff90);
      (world.parts.guardian.visor.material as THREE.MeshStandardMaterial).emissive.setHex(0x20c060);
      await ui.say('フェルム', '歯車を替えて、配線をつなぎ直す……よし。');
      await ui.say('FER-01', '識別、再設定。……あなたたちは、住民ではない。でも、敵でもない。');
      await ui.say('FER-01', '都市の復旧を、手伝います。');
      await ui.say('フェルム', '……よかった。');
    }
    if (!S.records.includes('r_fer')) { S.records.push('r_fer'); ui.toast(`記録 ${S.records.length} / 15　FER-01 の記録`); }
    hollowOpenT = 0;
    ui.toast('天晶脈大空洞への道がひらいた', true);
  });
  boss.phase = 4;
  S.bossPhase = 4;
  for (const w of ['silica', 'cupra'] as Who[]) if (S.partners[w] === 'wait') { S.partners[w] = 'follow'; delete S.waitAt[w]; }
  renderHearts();
  setFlag('boss_done');
  persist();
}
let hollowOpenT = -1;
async function bossRetry() {
  await scene_(async () => {
    await ui.fade(true, 600);
    if (S.form !== 'normal') await doBreak(true);
    const a = SPOTS.arena;
    player.teleport(a.x, a.y + 11);
    for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) if (S.partners[w] !== 'none') { S.partners[w] = 'follow'; vis(w).root.position.copy(P()).add(new THREE.Vector3(w === 'silica' ? 2 : w === 'cupra' ? -2 : 0, 0, 1.5)); }
    S.waitAt = {};
    boss.start(boss.phase === 2 ? 2 : 1);
    if (boss.phase === 1) for (const p of world.parts.guardian.plates) p.visible = true;
    for (const o of world.magnet.objs) if (o.kind === 'plate') o.on = false;
    boss.pos.set(a.x, heightAt(a.x, a.y), a.y - 6);
    renderHearts();
    await ui.fade(false, 600);
    ui.toast('もう一度。仲間と力を合わせよう。');
  });
}

async function hollowReveal() {
  await scene_(async () => {
    setFlag('hollow');
    const H = ZONES.find((z) => z.id === 'hollow')!;
    setCine(H.c.x + 22, H.y + 8, H.c.y + 22, 0, H.y + 30, -110, true);
    fogLocked = true;
    scene.fog = new THREE.Fog(0x080a14, 30, 220);
    await wait(2200);
    await ui.say('シリカ', '……根が、こんなに太い。');
    setCine(H.c.x + 4, H.y + 4, H.c.y + 30, 0, H.y + 60, -112);
    await wait(2400);
    await ui.say('キュプラ', '上から一本。それが、いくつにも分かれて……');
    const mu = SPOTS.hollowMural;
    setCine(mu.x + 6, heightAt(mu.x, mu.y) + 3, mu.y + 8, mu.x, heightAt(mu.x, mu.y) + 3, mu.y);
    await wait(2000);
    await ui.say('フェルム', '壁に絵がある。字も。');
    await ui.say('カーボン', '「その木は天に伸び、根は世界の底に届いた」……');
    await ui.say('カーボン', '木だ。天晶脈は……とても、とても大きな木の、根なんだ。');
    await ui.say('シリカ', 'わたしたちが見てきた青い根は、ぜんぶ、この木の……？');
    await ui.say('フェルム', 'この街も、根といっしょに生きてたのか。');
    await ui.say('キュプラ', 'じゃあ「天」には、この木の上の方があるんだね。');
    note('天晶脈は、巨大な「世界樹」の根の一部だった');
    if (!S.records.includes('r_mural')) { S.records.push('r_mural'); const t = world.things.find((k) => k.id === 'r_mural'); if (t?.obj) t.obj.visible = false; }
    fogLocked = false;
    scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far);
    await ui.say('フェルム', '……街に、光をもどしたい。研究所でつくった水素と酸素で、発電室を動かせるはずだ。');
  });
  ui.toast('天晶脈は、世界樹の根だった', true, 4000);
  persist();
}

async function lightsOn() {
  await scene_(async () => {
    take('h2_tank'); take('o2_tank');
    const pw = SPOTS.power;
    setCine(pw.x - 4, heightAt(pw.x, pw.y) + 3, pw.y + 8, pw.x, heightAt(pw.x, pw.y) + 1, pw.y);
    await ui.say('フェルム', '水素と酸素を、別々に送りこむ。燃料電池だ。');
    await ui.say('', '本物の科学：燃料電池は、水素と酸素を反応させて電気を取り出す（2H₂ + O₂ → 2H₂O）。出てくるのは水。');
    await ui.say('キュプラ', '電気は、わたしが街じゅうに運ぶ！');
    sfx.rumble(2);
    lightsT = 0;
    setCine(0, 22, 90, 0, 2, 40, true);
    await wait(3000);
    await ui.say('シリカ', '……街灯が。');
    await ui.say('カーボン', '光が、もどった。');
    if (S.choice === 'repair') await ui.say('FER-01', '照明、復旧を確認。都市機能、一部回復。');
    await ui.say('フェルム', 'これで、いつ帰ってきても大丈夫だな。');
    await ui.say('フェルム', '……でも、待ってるだけじゃ、だめなんだな。');
    await ui.say('フェルム', 'おれも行く。上へ。みんなに、会いに行く。');
    await ui.say('キュプラ', 'やった！');
    await ui.say('', 'フェルムが、正式に仲間になった。（天晶脈の光が弱いことは、まだ解決していない）');
  });
  setFlag('lights');
  persist();
}
let lightsT = -1;

async function ending() {
  await scene_(async () => {
    setFlag('ending');
    if (S.form !== 'normal') await doBreak(true);
    const bd = SPOTS.bulkDoor, y = heightAt(bd.x, bd.y);
    player.teleport(bd.x, bd.y + 7);
    for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) { S.partners[w] = 'follow'; vis(w).root.visible = true; vis(w).root.position.copy(P()).add(new THREE.Vector3(w === 'silica' ? 1.4 : w === 'cupra' ? -1.4 : 0, 0, 1.4)); }
    setCine(bd.x + 5, y + 3, bd.y + 14, bd.x, y + 4, bd.y, true);
    sfx.rumble(3); shake = 0.3;
    bulkOpenT = 0;
    await wait(2600);
    whiteT = 0;
    await ui.say('シリカ', '白い光……！');
    await ui.say('フェルム', '照明だ。上の居住区の……人がつくった光だ。');
    await ui.say('キュプラ', '風がふいてる。');
    await wait(800);
    await ui.say('（通信）', '……ザザ……そこに、誰かいるのか。');
    await ui.say('カーボン', 'ぼくは、カーボン。');
    await ui.say('（通信）', 'カーボン？　C……原子番号6……？');
    await ui.say('（通信）', 'そこを動くな。今、迎えに――');
    sfx.clank(0.4);
    await ui.fade(true, 300);
    await wait(1200);
    showEnd();
    persist();
  });
}
let bulkOpenT = -1, whiteT = -1;
function showEnd() {
  const e = $('end');
  const d = Object.values(S.k.el).filter((v) => (v ?? 0) >= 2).length;
  const subs = Object.values(S.sub).filter(Boolean).length;
  e.innerHTML = `<div class="c">CHAPTER 3　COMPLETE</div><div class="t">第3章　光を失った街</div>
    <div class="d">DISCOVERED　${d} / 118　・　記録 ${S.records.length} / 15　・　サブクエスト ${subs} / 10</div>
    <div class="q">${S.choice === 'repair' ? 'アイアンガーディアンは、今も街を見守っている。' : 'アイアンガーディアンの部品は、街の明かりになった。'}<br>通信の声は、だれだったのか。<br>移送記録の「第七区画」とは。<br>世界樹は、どこまで伸びているのか。</div>
    <div class="d">次章：第4章「空を知らない者たち」</div><div><button class="bigbtn" id="bCont3">このまま探索する</button></div>`;
  e.style.display = 'flex';
  $('bCont3').onclick = async () => {
    e.style.display = 'none';
    whiteT = -1;
    whiteMat.opacity = 0;
    player.teleport(SPOTS.plaza.x, SPOTS.plaza.y);
    await ui.fade(false, 900);
  };
}
const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
const whitePlane = new THREE.Mesh(new THREE.PlaneGeometry(10, 12), whiteMat);
whitePlane.position.set(SPOTS.bulkDoor.x, heightAt(SPOTS.bulkDoor.x, SPOTS.bulkDoor.y) + 5, SPOTS.bulkDoor.y - 1);
scene.add(whitePlane);
const wind = (() => {
  const n = 120, pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8f0ff, size: 0.06, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(m);
  return { m, pos, n };
})();

// ══════════ BOND / BREAK with three partners ══════════
const FORM_OF: Record<Who, Form> = { silica: 'sic', cupra: 'cu', ferrum: 'fe' };
const FORM_LABEL: Record<Form, string> = { normal: '', sic: 'SiC FORM', cu: 'Cu LINK', fe: 'Fe LINK' };
function setFormProgress(w: Who, p: number) {
  if (w === 'silica') carbon.setFormProgress('sic', p);
  else { const o = w === 'cupra' ? cuOverlay : feOverlay; o.visible = p > 0.02; o.scale.setScalar(S3 * (0.3 + 0.7 * p)); }
}
function doBond(w: Who, first = false): Promise<void> {
  return new Promise((res) => {
    player.locked = true;
    const v = vis(w);
    carbon.playAction('bond');
    v.playAction('bond');
    sfx.chime(true);
    fx.playBond({
      from: () => v.root.position,
      to: () => carbon.anchor(new THREE.Vector3()),
      setProgress: (p) => setFormProgress(w, p),
      silica: v.root,
      onCommit: () => { S.form = FORM_OF[w]; S.partners[w] = 'merged'; persist(); },
      onDone: () => {
        v.root.visible = false;
        if (w === 'silica') carbon.setForm('sic'); else { const o = w === 'cupra' ? cuOverlay : feOverlay; o.visible = true; o.scale.setScalar(S3); }
        $('form').textContent = FORM_LABEL[S.form];
        $('form').style.display = 'inline-block';
        if (!cutscene) player.locked = false;
        if (!first) ui.toast(`BOND　${FORM_LABEL[S.form]}`);
        res();
      },
    });
  });
}
function doBreak(quiet = false): Promise<void> {
  return new Promise((res) => {
    const w: Who = S.form === 'sic' ? 'silica' : S.form === 'cu' ? 'cupra' : 'ferrum';
    if (S.form === 'fe' && world.magnet.held) dropHeld(true);
    const v = vis(w);
    player.locked = true;
    const side = new THREE.Vector3(Math.cos(player.facing), 0, -Math.sin(player.facing)).multiplyScalar(1.4);
    const spot = P().clone().add(side);
    spot.y = world.colliders.topAt(spot.x, spot.z);
    v.root.position.copy(spot);
    v.root.visible = false;
    if (!quiet) sfx.chime(false);
    fx.playBreak({
      from: () => carbon.anchor(new THREE.Vector3()).setY(P().y + 0.2),
      to: () => new THREE.Vector3(spot.x, spot.y + 0.8 * S3, spot.z),
      setProgress: (p) => setFormProgress(w, p),
      silica: v.root,
      onCommit: () => { S.form = 'normal'; S.partners[w] = 'follow'; persist(); },
      onDone: () => {
        if (w === 'silica') carbon.setForm('normal'); else (w === 'cupra' ? cuOverlay : feOverlay).visible = false;
        v.root.visible = true;
        $('form').style.display = 'none';
        if (!cutscene) player.locked = false;
        if (!quiet) ui.toast(`BREAK　C ＋ ${w === 'silica' ? 'Si' : w === 'cupra' ? 'Cu' : 'Fe'}`);
        res();
      },
    });
  });
}
function onForm() {
  if (cutscene || fx.active || ui.busy() || choiceOpen) return;
  if (S.form !== 'normal') { void doBreak(); return; }
  const cands = (['silica', 'cupra', 'ferrum'] as Who[]).filter((w) => (S.partners[w] === 'follow' || S.partners[w] === 'wait') && vis(w).root.position.distanceTo(P()) < 3.4);
  if (!cands.length) { ui.toast('仲間のそばで BOND できる'); return; }
  if (cands.length === 1) { void doBond(cands[0]); return; }
  const name: Record<Who, string> = { silica: 'シリカ → SiC FORM（かたい・HARD BREAK）', cupra: 'キュプラ → Cu LINK（電気の通り道）', ferrum: 'フェルム → Fe LINK（鉄を引き寄せる）' };
  choose('だれとつながる？', cands.map((w) => ({ label: name[w], ok: true, run: () => void doBond(w) })));
}

// ══════════ pads (things that need a conductor / a part / a partner) ══════════
function partnerAt(w: Who, t: Thing) {
  const a = S.waitAt[w];
  return S.partners[w] === 'wait' && !!a && Math.hypot(a[0] - t.pos.x, a[1] - t.pos.z) < 1.3;
}
function standingOn(t: Thing, form: Form) { return S.form === form && Math.hypot(P().x - t.pos.x, P().z - t.pos.z) < 1.3; }
function padOn(id: string): boolean {
  const t = world.things.find((k) => k.id === id);
  if (!t) return false;
  if (id === 'pad_gen') return S.pads[id] === 'gear';
  if (id === 'pad_ctrl') return partnerAt('silica', t) || standingOn(t, 'sic');
  if (id === 'termA') return boss.termA;
  if (id === 'termB') return boss.termB;
  return S.pads[id] === 'wire' || partnerAt('cupra', t) || standingOn(t, 'cu');
}
function usePad(t: Thing) {
  if (padOn(t.id)) { ui.toast('ここは、もうつながっている。'); return; }
  const opts: { label: string; sub?: string; ok: boolean; run: () => void }[] = [];
  if (t.id === 'pad_gen') {
    opts.push({ label: '鋼の歯車をはめる', sub: `鋼の歯車 ×1（持っている：${S.inv.steel_gear ?? 0}）`, ok: has('steel_gear'), run: () => { take('steel_gear'); S.pads[t.id] = 'gear'; S.flags.lab_gear = true; sfx.clank(1.2); ui.toast('発電機が回りはじめた。'); persist(); } });
  } else if (t.id === 'pad_ctrl') {
    if (S.partners.silica === 'follow') opts.push({ label: 'シリカ、制御盤の前に立って', sub: 'ケイ素の制御部品は、シリカが整えられる', ok: true, run: () => { S.partners.silica = 'wait'; S.waitAt.silica = [t.pos.x, t.pos.z]; ui.toast('シリカ「ここは、まかせて」'); persist(); } });
    opts.push({ label: 'SiC FORM のまま、制御盤の前に立つ', sub: 'カーボン自身が整える', ok: S.form === 'sic', run: () => ui.toast('制御盤の前に立っていれば、整う。') });
  } else if (t.id === 'termA' || t.id === 'termB') {
    if (S.partners.cupra === 'follow') opts.push({ label: 'キュプラ、この端子に立って', sub: 'キュプラが電気の通り道になる', ok: true, run: () => { S.partners.cupra = 'wait'; S.waitAt.cupra = [t.pos.x, t.pos.z]; ui.toast('キュプラ「切りかえる！」'); } });
    opts.push({ label: 'Cu LINK のまま、端子の上に立つ', sub: 'カーボン自身が切りかえる', ok: S.form === 'cu', run: () => ui.toast('端子の上に立っていれば、切りかわる。') });
  } else {
    opts.push({ label: '銅線でつなぐ', sub: `銅線 ×1（持っている：${S.inv.copper_wire ?? 0}）`, ok: has('copper_wire'), run: () => { take('copper_wire'); S.pads[t.id] = 'wire'; sfx.pick(); ui.toast('銅線で、つないだ。'); persist(); } });
    if (S.partners.cupra === 'follow') opts.push({ label: 'キュプラ、ここに立って', sub: 'キュプラが電気の通り道になる', ok: true, run: () => { S.partners.cupra = 'wait'; S.waitAt.cupra = [t.pos.x, t.pos.z]; ui.toast('キュプラ「流れを通すね」'); persist(); } });
    opts.push({ label: 'Cu LINK のまま、ここに立つ', sub: 'カーボン自身が通り道になる', ok: S.form === 'cu', run: () => ui.toast('端子の上に立っていれば、流れが通る。') });
  }
  choose(t.label ?? '', opts);
}

// ══════════ Fe LINK: the magnet ══════════
function magnetTarget(): MagObj | null {
  if (S.form !== 'fe') return null;
  const o = world.magnet.target(P(), player.facing);
  if (!o) return null;
  if (o.kind === 'plate' && boss.phase !== 1) return null;
  return o;
}
function dropHeld(force = false) {
  const m = world.magnet;
  if (!m.held) return;
  const spot = m.placement(P(), player.facing, MOVE.radius);
  if (!spot && !force) { ui.toast('そこには置けない（平らで、何もない場所に）'); return; }
  const ok = m.drop(spot);
  sfx.clank(ok ? 1 : 0.6);
  if (!ok) ui.toast('置ける場所がなかった。もとの場所にもどした。');
  persist();
}
function magnetAction(o: MagObj) {
  const m = world.magnet;
  if (o.id === 'gate_chain' && P().y < o.mesh.position.y - 1.6) { ui.toast('下からだと、鎖まで磁力がとどかない。足場の上へ。'); return; }
  if (o.kind === 'plate') {
    if (boss.vulnerable <= 0) { ui.toast('装甲がかたく閉じている。踏みつけのあと、開いたときに！'); return; }
    const r = m.grab(o);
    ui.toast(r.msg);
    o.mesh.visible = false;
    sfx.crunch();
    const left = boss.platesLeft();
    ui.toast(left ? `装甲 残り ${left}` : '装甲をすべてはがした！', true);
    if (!left) void bossPhase2();
    return;
  }
  const r = m.grab(o);
  ui.toast(r.msg);
  if (!r.ok) return;
  carbon.playAction('bond');
  sfx.chime(true);
  if (o.id === 'gate_chain' && o.on) { gateOpenT = 0; setFlag('valley_gate'); sfx.rumble(1.5); ui.toast('製鉄所への門がひらいた！', true); }
  if (o.id === 'short_lever' && o.on) { shortOpenT = 0; S.flags.shortcut = true; sfx.rumble(1); ui.toast('記録の回廊への近道がひらいた'); }
  if (o.id === 'nest_door' && o.on) { nestOpenT = 0; S.flags.nest = true; sfx.rumble(1.2); }
  persist();
}
function beetlePull(): boolean {
  if (S.form !== 'fe') return false;
  for (const c of world.critters) {
    if (c.kind !== 'beetle' || c.gone || c.fleeing > 0) continue;
    if (c.root.position.distanceTo(P()) > 5) continue;
    const plate = c.root.getObjectByName('plate');
    if (plate) plate.visible = false;
    c.fleeing = 8;
    c.home.set(c.home.x + 18, 0, c.home.z + 14);
    ui.toast('MAGNET　アイアンビートルの鉄板をはがした！　逃げていく……');
    sfx.clank(1.1);
    S.flags[`beetle_${world.critters.indexOf(c)}`] = true;
    return true;
  }
  return false;
}
let gateOpenT = -1, shortOpenT = -1, nestOpenT = -1;

// ══════════ actions ══════════
async function onAction() {
  if (cutscene || fx.active || ui.busy() || choiceOpen) return;
  // Fe LINK first: carrying → set down; a magnet target in front → pull
  if (S.form === 'fe') {
    if (world.magnet.held) { dropHeld(); return; }
    const near = nearest(isActionable);
    const nd = near ? Math.hypot(near.pos.x - P().x, near.pos.z - P().z) : Infinity;
    const mt = magnetTarget();
    if (mt && !(near && nd < 1.3)) { magnetAction(mt); return; }
    if (!near && beetlePull()) return;
  }
  // boss: the barrier and the core
  if (boss.phase === 2 && boss.barrierUp && world.parts.barrier.visible && Math.hypot(world.parts.barrier.position.x - P().x, world.parts.barrier.position.z - P().z) < 3 && Math.abs(world.parts.barrier.position.y - P().y) < 4.5) {
    if (S.form !== 'sic') { ui.toast('かたい障壁だ。SiC FORM の HARD BREAK なら……！'); return; }
    carbon.playAction('hard_break');
    await wait(260);
    sfx.crunch(); shake = 0.4;
    world.parts.barrier.visible = false;
    boss.barrierUp = false;
    void bossPhase3();
    return;
  }
  if (boss.phase === 3 && boss.pos.distanceTo(P()) < 6) { bossChoice(); return; }
  const t = nearest(isActionable);
  // a waiting partner close by: "come along"
  for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) {
    if (S.partners[w] === 'wait' && vis(w).root.position.distanceTo(P()) < 2 && (!t || t.kind !== 'pad')) {
      S.partners[w] = 'follow';
      delete S.waitAt[w];
      ui.toast(w === 'silica' ? 'シリカ「ついていくね」' : w === 'cupra' ? 'キュプラ「いっしょに行く」' : 'フェルム「……ああ」');
      return;
    }
  }
  if (!t) return;
  carbon.root.rotation.y = player.facing = Math.atan2(t.pos.x - P().x, t.pos.z - P().z);
  if (t.kind === 'record') return readRecord(t.id);
  if (t.kind === 'pad') return usePad(t);
  if (t.kind === 'lamp') return fixLamp(t);
  if (t.kind === 'hook') {
    if (!has('steel_hook')) { await ui.say('カーボン', '高い……。何か引っかけられれば、登れそうだ。'); return; }
    sfx.pick(); carbon.playAction('hard_break');
    await wait(300);
    player.teleport(t.to!.x, t.to!.z, t.to!.y);
    ui.toast('フックを引っかけて、よじ登った');
    return;
  }
  if (t.kind === 'slot') {
    if (S.flags.bridge) return;
    if (!has('steel_beam')) { await ui.say('カーボン', '橋が落ちてる。長くて、重さに強い材料があれば……'); return; }
    take('steel_beam');
    S.flags.bridge = true;
    applyBridge();
    sfx.clank(1); shake = 0.2;
    ui.toast('鋼の橋材をかけた。西の道がつながった！', true);
    persist();
    return;
  }
  if (t.kind === 'node') {
    const c = canHarvest(S.k, t.mat, power());
    if (!c.ok) { ui.toast(c.why); return; }
    const give = t.give![0];
    if (give === 'parcel') { if (S.sub.parcel || has('parcel')) { ui.toast('もう持っている。'); return; } t.broken = true; S.broken.push(t.id); }
    if (give === 'graphite_rod' && has('graphite_rod')) { ui.toast('もう持っている。'); return; }
    addItem(give);
    carbon.playAction('hard_break');
    sfx.pick();
    void gotItem(give);
    if (t.mat === 'sphalerite' && level(S.k, ZN) < 1) S.k.el[ZN] = 1;
    updateMission(); persist();
    return;
  }
  if (t.kind === 'obstacle') {
    const p = power();
    const c = canBreak(t.mat, p);
    if (!c.ok) { ui.toast(`${p.source}では無理だ。（${c.stat ? STAT_JA[c.stat] : '力'} ${c.value.toFixed(1)} ／ 必要 ${c.need}）`); return; }
    carbon.playAction('hard_break');
    await wait(260);
    sfx.crunch(); shake = 0.25;
    breakThing(t);
    useTool(MATERIALS[t.mat].hardness);
    if (t.id === 'crack_wall') ui.toast('壁の向こうに、空間がある……！', true);
    persist();
    return;
  }
  if (t.kind === 'npc') return;
  return useDevice(t);
}
async function useDevice(t: Thing) {
  switch (t.id) {
    case 'workshop': return workshopTalk();
    case 'forge': return useForge();
    case 'furnace': {
      if (flag('fire')) { ui.toast('炉は、赤く燃えている。'); return; }
      if (!flag('felink')) { await ui.say('カーボン', '大きな炉。火は消えて、冷たい。'); return; }
      const miss = [!flag('bellows') ? '送風機がこわれている' : '', !padOn('blower') ? '送風機に電気が来ていない' : '', !has('coke') ? 'コークス（燃料）がない' : ''].filter(Boolean);
      if (miss.length) { ui.toast(miss.join('／')); return; }
      return fireUp();
    }
    case 'bellows': {
      if (flag('bellows')) { ui.toast('送風機は直っている。'); return; }
      if (S.partners.ferrum !== 'follow' && S.partners.ferrum !== 'merged') { await ui.say('カーボン', '羽根車が外れてる。……フェルムなら直せそうだ。'); return; }
      await scene_(async () => {
        if (S.form === 'fe') await doBreak(true);
        const b = SPOTS.bellows;
        setCine(b.x - 4, heightAt(b.x, b.y) + 2.4, b.y + 4, b.x, heightAt(b.x, b.y) + 0.8, b.y, true);
        ferrum.root.position.set(b.x - 1.6, heightAt(b.x - 1.6, b.y + 1), b.y + 1);
        ferrum.playAction('hard_break');
        sfx.clank(1); await wait(400); sfx.clank(1.3); await wait(400);
        await ui.say('フェルム', '羽根車を付け直した。あとは電気だ。');
      });
      setFlag('bellows');
      return;
    }
    case 'electro': {
      if (flag('electro')) { ui.toast('タンクは、からになっている。'); return; }
      const miss = [!padOn('pad_gen') ? '発電機（歯車）' : '', !padOn('pad_wire') ? '配線' : '', !padOn('pad_ctrl') ? '制御盤（ケイ素）' : '', !has('graphite_rod') ? '電極（黒鉛の棒）' : ''].filter(Boolean);
      if (miss.length) { ui.toast(`足りない：${miss.join('／')}`); return; }
      return runElectro();
    }
    case 'power': {
      if (flag('lights')) { ui.toast('発電室は、静かに動いている。'); return; }
      if (!flag('hollow')) { await ui.say('カーボン', '大きな発電室。燃料が、ない。'); return; }
      if (!has('h2_tank') || !has('o2_tank')) { ui.toast('水素タンクと酸素タンクがいる。'); return; }
      return lightsOn();
    }
    case 'clock': {
      if (S.sub.clock) { ui.toast('時計台は、時をきざんでいる。'); return; }
      if (!has('steel_gear')) { await ui.say('カーボン', '時計が止まってる。歯車が一つ、欠けてる。'); return; }
      take('steel_gear'); S.sub.clock = true; sfx.clank(1.2);
      await ui.say('カーボン', '歯車をはめた……動いた！');
      await subDone('壊れた時計'); return;
    }
    case 'minibot': {
      if (S.sub.bot) { ui.toast('ミニボットは、広場をそうじしている。'); return; }
      if (!has('steel_wrench')) { await ui.say('カーボン', '小さな機械。ボルトがゆるんで、動けないみたいだ。'); return; }
      S.sub.bot = true; sfx.clank(1.4);
      world.parts.bot.rotation.z = 0;
      await ui.say('ミニボット', 'ピ……ピポ。そうじ、再開。');
      addItem('scrap', 2); await gotItem('scrap', 2);
      await subDone('小さな修理屋'); return;
    }
    case 'collector': {
      if (S.sub.ores) { readRecord('r_collector'); return; }
      const need = ['hematite', 'magnetite', 'limonite'];
      const missing = need.filter((k) => !has(k));
      if (missing.length) { await ui.say('カーボン', `からっぽの棚に、札が三つ。「赤い鉄」「黒い鉄」「茶色い鉄」。（足りない：${missing.map((k) => ITEMS[k].nameJa).join('・')}）`); return; }
      for (const k of need) take(k);
      S.sub.ores = true;
      world.parts.caseOres.forEach((o) => (o.visible = true));
      addItem('steel'); await gotItem('steel');
      readRecord('r_collector');
      await subDone('鉱石収集家'); return;
    }
    case 'dock': {
      if (S.sub.parcel) { ui.toast('荷物は届けた。'); return; }
      if (!has('parcel')) { await ui.say('カーボン', '配送所の受け台。届くはずだった荷物は、どこだろう。'); return; }
      take('parcel'); S.sub.parcel = true;
      await ui.say('カーボン', '中身は……銅線の束。宛名は「フェルム工房」。');
      addItem('copper_wire', 2); await gotItem('copper_wire', 2);
      await subDone('届かなかった荷物'); return;
    }
    case 'letter_house': {
      if (!flag('drained')) { ui.toast('水の底。今は入れない。'); return; }
      if (S.sub.letter || has('letter')) { ui.toast('机の上は、からっぽだ。'); return; }
      addItem('letter'); await gotItem('letter');
      await ui.say('カーボン', '封筒……宛名は「フェルム」。'); return;
    }
    case 'sword_case': {
      if (has('rusty_sword') || has('restored_sword') || S.sub.sword) { ui.toast('もう何もない。'); return; }
      addItem('rusty_sword'); await gotItem('rusty_sword'); return;
    }
    case 'hoard': {
      if (S.sub.king) { ui.toast('宝の山は、もうからっぽだ。'); return; }
      const k = world.parts.king;
      if (!k.lure && k.root.position.distanceTo(t.pos) < 5 && S.form !== 'sic') {
        if (has('scrap')) {
          choose('鉄くずの王', [{ label: '鉄くずを遠くへ投げて、ひきつける', sub: '鉄くず ×1', ok: true, run: () => { take('scrap'); k.lure = new THREE.Vector3(90, 0, 66); k.fleeing = 3; setTimeout(() => (k.lure = null), 40000); ui.toast('鉄くずの王が、鉄くずを追いかけていった！'); } }]);
          return;
        }
        ui.toast('鉄くずの王が、宝をまもっている。（かたい体なら押しのけられる？　鉄くずでひきつける？）');
        return;
      }
      S.sub.king = true;
      addItem('magnetite', 2); addItem('sphalerite', 1); addItem('scrap', 2);
      await gotItem('magnetite', 2); await gotItem('sphalerite', 1);
      if (level(S.k, ZN) < 1) S.k.el[ZN] = 1;
      await subDone('鉄くずの王'); return;
    }
    case 'supply': {
      const give: Record<string, number> = {};
      for (const k of ['steel_gear', 'copper_wire', 'steel']) if (!has(k)) give[k] = 1;
      if (!has('coke')) give.coke = 1;
      if (!Object.keys(give).length) { ui.toast('補給箱には、もう必要な物はない。'); return; }
      for (const [k, n] of Object.entries(give)) { addItem(k, n); ui.toast(`＋ ${ITEMS[k].nameJa}`); }
      persist(); return;
    }
  }
  showScan(S.k, t.mat, t.label);
}
async function workshopTalk() {
  if (!flag('ferrum_met')) return;
  if (has('letter') && !S.sub.letter) {
    await scene_(async () => {
      take('letter'); S.sub.letter = true;
      if (!S.records.includes('r_letter')) S.records.push('r_letter');
      await ui.say('カーボン', 'フェルム、これ。水没区画の家にあった。');
      await ui.say('フェルム', '……じいさんの字だ。');
      await ui.say('フェルム', '「先に上へ行きます。工房のかぎは、いつもの棚に。フェルム、ちゃんとごはんを食べること。」');
      await ui.say('フェルム', '……食べてるよ。');
    });
    await subDone('最後の手紙'); return;
  }
  if (has('restored_sword') && !S.sub.sword) {
    S.sub.sword = true;
    await ui.say('フェルム', 'その剣……工房に飾ってあったやつだ。さびを落としたのか。きれいだな。');
    await ui.say('フェルム', '鋼は、手をかければ、何度でもよみがえる。');
    await subDone('さびた剣'); return;
  }
  if (flag('lights') && !S.sub.home) {
    if (!has('galv_plate')) { await ui.say('フェルム', '工房の屋根に穴があいてる。帰ってきたとき雨もり……じゃない、水もりがしたら困る。さびない板があればな。'); return; }
    take('galv_plate'); S.sub.home = true;
    await ui.say('カーボン', '亜鉛めっきの板。亜鉛が先にさびて、鉄を守ってくれる。');
    await ui.say('フェルム', '……これで、帰ってくる場所は大丈夫だ。');
    await subDone('帰ってくる場所'); return;
  }
  await ui.say('カーボン', 'フェルムの工房。工具がきれいに並んでいる。');
}
async function fixLamp(t: Thing) {
  if (S.flags[t.id]) { ui.toast('この街灯は、もう直っている。'); return; }
  if (!flag('lights')) { await ui.say('カーボン', '線が切れた街灯。電気が戻ってから直そう。'); return; }
  if (!has('copper_wire') && S.form !== 'cu') { ui.toast('銅線か、Cu LINK があれば直せる。'); return; }
  if (S.form !== 'cu') take('copper_wire');
  S.flags[t.id] = true;
  sfx.chime(true);
  const mat = (t.obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
  mat.emissiveIntensity = 2.4;
  const n = ['lamp_1', 'lamp_2', 'lamp_3', 'lamp_4', 'lamp_5'].filter((k) => S.flags[k]).length;
  ui.toast(`街灯をともした（${n} / 5）`);
  if (n === 5 && !S.sub.light) await subDone('光の通り道');
  persist();
}
async function subDone(name: string) {
  const n = Object.values(S.sub).filter(Boolean).length;
  sfx.chime(true);
  ui.toast(`サブクエスト達成：${name}（${n} / 10）`, true, 3200);
  if (name === '光の通り道') S.sub.light = true;
  persist();
}
function useForge() {
  if (!flag('fire')) { void ui.say('カーボン', '鍛冶台。炉に火が入っていないと使えない。'); return; }
  const fmt = (r: Record<string, number>) => Object.entries(r).map(([id, n]) => `${ITEMS[id].nameJa} ×${n}`).join(' ＋ ');
  const list = FORGE.filter((r) => r.id !== 'sword' || has('rusty_sword')).filter((r) => r.id !== 'zinc' || has('sphalerite') || has('zinc')).filter((r) => r.id !== 'galv_plate' || has('zinc'));
  choose('鍛冶台', list.map((r) => ({ label: r.label, sub: `${fmt(r.need)} → ${fmt(r.give)}`, ok: Object.entries(r.need).every(([id, n]) => has(id, n)), run: () => forge(r.id) })));
}
async function forge(id: string) {
  const r = FORGE.find((k) => k.id === id)!;
  for (const [i, n] of Object.entries(r.need)) take(i, n);
  sfx.clank(1); await wait(autoAdvance ? 20 : 300); sfx.clank(1.2);
  shake = 0.15;
  for (const [i, n] of Object.entries(r.give)) { addItem(i, n); await gotItem(i, n); }
  ui.toast(r.note, true, 4600);
  if (id === 'zinc' && level(S.k, ZN) < 2) { S.k.el[ZN] = 2; await understood(ZN, '閃亜鉛鉱から取り出した、青みがかった金属。'); }
  if (id === 'steel' && !flag('steel_seen')) { S.flags.steel_seen = true; await ui.say('フェルム', '鉄に、ほんの少しの炭素。それだけで、こんなにかたくなる。'); await ui.say('カーボン', 'C が、役に立った。'); }
  updateMission(); persist();
}
function onScan() {
  if (cutscene || fx.active || ui.busy() || choiceOpen) return;
  const t = nearest((k) => k.kind !== 'npc', 4);
  if (!t) { ui.toast('近くにスキャンできる物がない。'); return; }
  sfx.scan();
  carbon.flashCrystal(0.6);
  showScan(S.k, t.mat, t.label);
  for (const u of noteScan(S.k, t.mat)) void understood(u.el, u.text);
  if (t.mat === 'rust') note('さびは、鉄が水と酸素にふれてできる');
  if (t.mat === 'copper_box') note('銅は磁石につかない');
  if (t.mat === 'sphalerite' && level(S.k, ZN) < 1) S.k.el[ZN] = 1;
  persist();
}
function makeFromDesign(d: ToolDesign): Tool | null {
  const t = craftFromInventory(d, S.inv, tools);
  if (!t) { ui.toast('部品が足りないか、組み合わせが合わない。'); return null; }
  equip(t);
  sfx.chime(true);
  ui.toast(`CREATE　${t.name}　（切る ${t.stats.cut} / 突く ${t.stats.pierce} / たたく ${t.stats.impact}）`, true, 4000);
  persist();
  return t;
}
function openBag() {
  if (cutscene || fx.active) return;
  syncShieldVisual();
  showBag({ knowledge: S.k.el, portrait: carbon.root, inv: S.inv, tool: equipped, canCreate: true, tools, onMake: makeFromDesign, onEquip: (i) => { equip(i === null ? null : tools[i]); persist(); } });
}
const shards: { m: THREE.Object3D; t: number }[] = [];
function breakThing(t: Thing, instant = false) {
  t.broken = true;
  if (!S.broken.includes(t.id)) S.broken.push(t.id);
  for (const id of t.colliders ?? []) { const c = world.colliders.list.find((k) => k.id === id); if (c) c.enabled = false; }
  if (t.obj) { t.obj.userData.gone = instant; if (instant) t.obj.visible = false; else shards.push({ m: t.obj, t: 0 }); }
}
function applyBridge() {
  world.parts.beam.visible = true;
  world.parts.bridgeCol.enabled = true;
  const slot = world.things.find((k) => k.id === 'slot');
  if (slot) slot.broken = true;
}

// ══════════ every frame ══════════
let lastZone: Zone | null = null;
const safe = new THREE.Vector3();
let safeT = 0, bumpT = 0, termHold = { A: 0, B: 0 };
function triggers(dt: number) {
  const p = P();
  const z = zoneAt(p.x, p.z);
  if (z.zone && z.w > 0.9 && z.zone !== lastZone) {
    lastZone = z.zone;
    if (flag('start')) ui.area(z.zone.name, z.zone.sub);
  }
  // creatures bump Carbon (not in SiC FORM: they bounce off)
  bumpT -= dt;
  for (const c of world.critters) {
    if (c.gone || c.kind === 'skater') continue;
    const cp = c.root.position, rr = 0.75 * c.size + 0.3;
    const dx = p.x - cp.x, dz = p.z - cp.z, d = Math.hypot(dx, dz);
    if (d > rr || Math.abs(p.y - cp.y) > 1.6) continue;
    if (S.form === 'sic') { cp.x -= (dx / (d || 1)) * 0.6; cp.z -= (dz / (d || 1)) * 0.6; if (c.kind === 'king') { c.home.set(90, 0, 66); c.fleeing = 3; } continue; }
    if (cutscene) continue;
    player.pos.x += (dx / (d || 1)) * (rr - d + 0.2);
    player.pos.z += (dz / (d || 1)) * (rr - d + 0.2);
    if (bumpT <= 0) { bumpT = 3; sfx.clank(1.4); ui.toast(c.kind === 'beetle' ? 'アイアンビートルにはじかれた！（鉄板をはがせば……？）' : c.kind === 'king' ? '鉄くずの王にはじかれた！' : 'サビグイにはじかれた！'); }
  }
  if (cutscene || fx.active) return;
  const near = (v: { x: number; y: number }, r: number) => Math.hypot(p.x - v.x, p.z - v.y) < r;
  if (flag('start') && !flag('ferrum_met') && near(SPOTS.ferrum, 9)) void meetFerrum();
  if (!flag('drained') && padOn('pump')) void pumpOn();
  if (flag('drained') && !flag('felink') && near(SPOTS.valleyMid, 7)) void valleyTrap();
  if (flag('felink') && !flag('lab') && z.zone?.id === 'lab' && z.w > 0.8) void labArrive();
  if (flag('electro') && !flag('memory') && z.zone?.id === 'memory' && z.w > 0.8) void memoryScene();
  if (flag('memory') && !flag('boss_seen') && z.zone?.id === 'arena' && z.w > 0.85 && p.z < -50) void bossStart();
  if (flag('boss_done') && !flag('hollow') && z.zone?.id === 'hollow' && z.w > 0.6) void hollowReveal();
  if (flag('lights') && !flag('ending') && near(SPOTS.bulkDoor, 8)) void ending();
  // boss terminals (Cu LINK standing / Cupra waiting) latch on
  if (boss.phase === 2) {
    for (const k of ['A', 'B'] as const) {
      const t = world.things.find((x) => x.id === `term${k}`)!;
      const on = partnerAt('cupra', t) || standingOn(t, 'cu');
      termHold[k] = on ? termHold[k] + dt : 0;
      if (termHold[k] > 0.8 && !(k === 'A' ? boss.termA : boss.termB)) {
        if (k === 'A') boss.termA = true; else boss.termB = true;
        sfx.chime(true);
        ui.toast(`安全回路 ${k}：切りかえた`, true);
        if (boss.termA && boss.termB) ui.toast('中心核の電気が止まった！　背中の障壁を割れ！', true, 3200);
      }
    }
  }
  // safety net for big falls (the chasm): back to the last safe spot
  const w = waterAt(p.x, p.z);
  safeT -= dt;
  if (player.onGround && w === null && safeT <= 0) { safe.copy(p); safeT = 1; }
  if (!player.onGround && player.vel.y < -14 && p.y < safe.y - 8) { ui.toast('……落ちた。気がつくと、もとの場所にいた。'); player.teleport(safe.x, safe.z); }
}
function updatePartners(dt: number) {
  if (fx.active) return;
  let side = 1.3;
  for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) {
    const v = vis(w), mode = S.partners[w];
    if (w === 'ferrum' && mode === 'none') {
      v.root.visible = !ferrumGone;
      if (ferrumWork) v.setState('Idle', 0);
      v.update(dt);
      continue;
    }
    if (mode === 'none' || mode === 'merged') continue;
    v.root.visible = true;
    const sp = v.root.position;
    let target: THREE.Vector3;
    const a = S.waitAt[w];
    if (mode === 'wait' && a) target = new THREE.Vector3(a[0], 0, a[1]);
    else {
      const fwd = new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing)), sd = new THREE.Vector3(fwd.z, 0, -fwd.x);
      target = P().clone().addScaledVector(fwd, w === 'ferrum' ? -2.2 : -1.4).addScaledVector(sd, w === 'ferrum' ? 0 : side);
      if (w !== 'ferrum') side = -side;
    }
    const to = target.sub(sp); to.y = 0;
    const d = to.length();
    if (d > (mode === 'wait' ? 0.15 : 0.4)) {
      const speed = Math.min(d * 3, d > 6 ? 9 : 5);
      const ox = sp.x, oz = sp.z;
      sp.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      // partners don't walk into walls: refuse steps that climb more than a ledge
      if (world.colliders.topAt(sp.x, sp.z) > sp.y + 1.2) { sp.x = ox; sp.z = oz; }
      v.root.rotation.y = Math.atan2(to.x, to.z);
      v.setState(speed > 6 ? 'Run' : 'Walk', speed / 9);
    } else v.setState('Idle', 0);
    if (mode === 'follow' && (d > 25 || Math.abs(sp.y - P().y) > 6)) sp.copy(P()).add(new THREE.Vector3(1.5, 0, 1.5));
    const wy = waterAt(sp.x, sp.z);
    let gy = world.colliders.topAt(sp.x, sp.z);
    if (gy > P().y + 6) gy = P().y; // never perch on top of a wall
    sp.y = Math.max(gy, wy !== null ? wy - 0.9 : -Infinity);
    v.update(dt);
  }
}

// ── input ──
initKeyboardMouse(renderer.domElement);
initTouch(renderer.domElement, $('stickBase'), $('stickKnob'), $('camBase'), $('camKnob'));
bindButton($('bJump'), () => { if (ui.sayOpen) ui.advance(); else input.jump = true; });
bindAction($('bAct'), 'Interact');
bindAction($('bScan'), 'Scan');
bindAction($('bForm'), 'Form');
let runToggle = false;
bindButton($('bRun'), () => { runToggle = !runToggle; $('bRun').classList.toggle('on', runToggle); });
$('bBagTop').onclick = () => openBag();
$('bLight').onclick = () => { S.light = !S.light; $('bLight').classList.toggle('on', !!S.light); ui.toast(S.light ? 'ライトをつけた。' : 'ライトを消した。'); persist(); };
$('bWeap').onclick = () => openBag();
$('bCodex').onclick = () => showCodex(S.k, S.notes);
$('bSettings').onclick = () => openSettings();
const PANELS = ['scanWrap', 'bagWrap', 'codexWrap', 'settingsWrap', 'choiceWrap'];
const closeAll = () => { PANELS.forEach((id) => ui.close(id)); choiceOpen = false; };
window.addEventListener('keydown', (e) => { if (e.code === 'Escape') closeAll(); });
$('choiceWrap').addEventListener('click', (e) => { if (e.target === $('choiceWrap')) closeAll(); });
const KEY_LABEL: Partial<Record<ActionName, string>> = { Interact: 'E', Scan: 'R', Form: 'Q', Bond: 'Q', Break: 'Q', Menu: 'B', Map: 'C', Jump: 'Space' };
function keyHint(a: ActionName) { const d = getLastDevice(); if (d === 'gamepad') return `[${padLabel(a)}] `; if (d === 'keyboard') return `${KEY_LABEL[a] ?? ''}：`; return ''; }
function renderPadHelp() {
  const row = (a: ActionName, t: string) => `${t}<b>${padLabel(a)}</b>`;
  $('padHelp').innerHTML = [row('Interact', 'しらべる／MAGNET'), row('Jump', 'ジャンプ'), row('Bond', 'BOND'), row('Break', 'BREAK'), row('ToolNext', '道具'), row('Menu', 'メニュー'), row('Map', '図鑑')].join('<br>');
}
onDeviceChange((d) => { document.body.classList.remove('input-touch', 'input-keyboard', 'input-gamepad'); document.body.classList.add(`input-${d}`); if (d === 'gamepad') renderPadHelp(); });
onGamepad((id, on) => { ui.toast(on ? `GAMEPAD CONNECTED<br><span style="font-size:11px">${id.slice(0, 40)}</span>` : 'GAMEPAD DISCONNECTED', on); renderPadHelp(); });
const INPUT_KEY = 'element118.ch3.input';
try { const raw = localStorage.getItem(INPUT_KEY); if (raw) applySettings(JSON.parse(raw)); } catch { /* defaults */ }
function saveInfoText() {
  if (!lastSavedAt) return 'まだセーブしていない';
  const d = new Date(lastSavedAt);
  return `最後のセーブ　${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function openSettings() {
  const s = inputSettings;
  const row = (k: 'mouse' | 'touch' | 'gamepad', t: string) => `<div class="setrow"><span>${t}</span><input type="range" min="0.3" max="2.5" step="0.1" value="${s[k]}" data-k="${k}"><b id="v_${k}">${s[k].toFixed(1)}</b></div>`;
  $('settingsPanel').innerHTML = `<button class="small close" id="setX">とじる</button><h2>設定</h2><div class="kind">カメラ感度</div>
    ${row('touch', 'タッチ（右スティック）')}${row('gamepad', 'ゲームパッド（右スティック）')}${row('mouse', 'マウス')}
    <div class="setrow"><span>上下反転（Invert Y）</span><input type="checkbox" id="setInv" ${s.invertY ? 'checked' : ''}></div>
    <div class="kind">セーブ</div>
    <div class="setrow"><span id="saveInfo">${saveInfoText()}</span><button class="small" id="bSaveNow">いまセーブする</button></div>
    <div class="note">15秒ごとと、話が進んだときにも自動でセーブされます。次回はタイトルの「つづきから」で再開できます。</div>
    <div class="kind">開発者向け</div>
    <div class="setrow"><span>衝突判定表示</span><input type="checkbox" id="setCol" ${colDebug.visible ? 'checked' : ''}></div>
    <div class="note">緑＝プレイヤー　赤＝障害物　青＝地形　黄＝カメラ</div>`;
  $('setX').onclick = () => ui.close('settingsWrap');
  $('bSaveNow').onclick = () => {
    if (cutscene) { ui.toast('イベント中はセーブできない。終わってからもう一度。'); return; }
    lastSavedAt = 0; persist();
    if (lastSavedAt) { ui.toast('セーブしました。'); $('saveInfo').textContent = saveInfoText(); }
    else ui.toast('セーブできませんでした（ブラウザの保存が使えない設定かもしれません）。');
  };
  const save = () => { try { localStorage.setItem(INPUT_KEY, JSON.stringify(inputSettings)); } catch { /* ignore */ } };
  document.querySelectorAll<HTMLInputElement>('#settingsPanel input[type=range]').forEach((el) => (el.oninput = () => { const k = el.dataset.k as 'mouse'; applySettings({ [k]: Number(el.value) }); $(`v_${k}`).textContent = Number(el.value).toFixed(1); save(); }));
  ($('setInv') as HTMLInputElement).onchange = (e) => { applySettings({ invertY: (e.target as HTMLInputElement).checked }); save(); };
  ($('setCol') as HTMLInputElement).onchange = (e) => { colDebug.visible = (e.target as HTMLInputElement).checked; try { localStorage.setItem(DEV_KEY, JSON.stringify({ collision: colDebug.visible })); } catch { /* ignore */ } };
  ui.open('settingsWrap');
}
function cycleTool(dir: 1 | -1) {
  if (!tools.length) { ui.toast('道具を持っていない'); return; }
  const i = equipped ? tools.indexOf(equipped) : -1;
  const n = (i + dir + tools.length + 1) % (tools.length + 1);
  equip(n === tools.length ? null : tools[n]);
  ui.toast(equipped ? `持ちかえ：${equipped.name}` : '素手');
}
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
window.addEventListener('resize', () => { renderer.setSize(window.innerWidth, window.innerHeight); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); });

// ── restore a save: the city looks the way the player left it ──
function applySave() {
  syncShieldVisual();
  const restored = S.tools.map(restoreTool);
  tools = restored.filter((tool) => tool !== null);
  equip(S.equipped === null ? null : restored[S.equipped] ?? null);
  for (const id of S.broken) { const t = world.things.find((k) => k.id === id); if (t) breakThing(t, true); }
  for (const id of S.records) { const t = world.things.find((k) => k.id === id); if (t?.obj) t.obj.visible = false; }
  if (S.form !== 'normal') {
    if (S.form === 'sic') carbon.setForm('sic'); else (S.form === 'cu' ? cuOverlay : feOverlay).visible = true;
    $('form').textContent = FORM_LABEL[S.form]; $('form').style.display = 'inline-block';
  }
  for (const o of world.magnet.objs) {
    const v = S.mag[o.id];
    if (Array.isArray(v)) world.magnet.placeSaved(o, v[0], v[1], v[2]);
    else if (typeof v === 'boolean') o.on = v;
  }
  if (flag('ferrum_met')) ferrumGone = S.partners.ferrum === 'none';
  if (flag('drained')) { drainT = 1; setWaterLevel(WATER.drained); }
  if (flag('fire')) fireT = 1;
  if (flag('felink')) { girderFall = -1; girderLift = -1; for (const g of world.parts.girders) g.visible = false; }
  if (flag('valley_gate')) gateOpenT = 1;
  if (S.flags.shortcut) shortOpenT = 1;
  if (S.flags.nest) nestOpenT = 1;
  if (S.flags.bridge) applyBridge();
  if (flag('electro')) electroT = 1;
  if (flag('memory')) arenaOpenT = 1;
  if (flag('boss_done')) { hollowOpenT = 1; boss.phase = 4; boss.kneel(true); for (const p of world.parts.guardian.plates) p.visible = false; }
  else if (S.bossPhase >= 1) { S.bossPhase = 0; S.flags.boss_seen = false; for (const p of world.parts.guardian.plates) p.visible = true; } // a fight in progress restarts from the beginning
  if (flag('lights')) lightsT = 1;
  if (S.sub.ores) world.parts.caseOres.forEach((o) => (o.visible = true));
  if (S.sub.bot) world.parts.bot.rotation.z = 0;
  for (const k of ['lamp_1', 'lamp_2', 'lamp_3', 'lamp_4', 'lamp_5']) if (S.flags[k]) { const t = world.things.find((x) => x.id === k); if (t?.obj) ((t.obj as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4; }
  world.critters.forEach((c, i) => { if (S.flags[`beetle_${i}`]) { c.gone = true; c.root.visible = false; } });
  if (S.sub.king) { /* the hoard is empty */ }
  if (S.pos) player.teleport(S.pos[0], S.pos[2]);
  for (const w of ['silica', 'cupra', 'ferrum'] as Who[]) {
    const { root } = vis(w);
    const mode = S.partners[w];
    if (w === 'ferrum' && mode === 'none') continue;
    root.visible = mode === 'follow' || mode === 'wait';
    if (!root.visible) continue;
    const a = mode === 'wait' ? S.waitAt[w] : undefined;
    if (a) root.position.set(a[0], world.colliders.topAt(a[0], a[1]), a[1]);
    else { root.position.copy(player.pos).add(new THREE.Vector3(w === 'silica' ? 1.4 : w === 'cupra' ? -1.4 : 0, 0, 1.4)); root.position.y = world.colliders.topAt(root.position.x, root.position.z); }
  }
  safe.copy(player.pos);
  $('bBagTop').classList.remove('hide'); $('bWeap').classList.remove('hide'); $('bLight').classList.remove('hide'); $('bLight').classList.toggle('on', !!S.light);
  updateMission();
}

// ── main loop ──
let last = performance.now(), T = 0, shake = 0;
let fireT = -1;
let hideCarbonNearCamera = false;
const fpsA: number[] = [];
const debugOn = params.has('debug');
const lightOrder = world.lights.map((_, i) => ({ i, d: 0 }));
const lerpT = (v: number, dt: number, rate: number) => (v >= 0 && v < 1 ? Math.min(1, v + dt * rate) : v);
const gatePos0 = world.parts.gate.position.y, sgatePos0 = world.parts.sgate.position.y, arenaDoor0 = world.parts.arenaDoor.position.y;
function frame(now: number) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now; T += dt;
  fpsA.push(dt); if (fpsA.length > 30) fpsA.shift();
  pollInput(dt);
  if (handleInventoryInput(input, dt)) endFrame();
  if (runToggle) input.run = true;
  if (gotIsOpen() && (input.action || input.jump)) { dismissGot(); input.action = input.jump = false; }
  if (input.action || (input.jump && ui.sayOpen)) { if (ui.sayOpen) { ui.advance(); input.jump = false; } else void onAction(); }
  if (!cutscene && !ui.sayOpen) {
    if (input.scan) onScan();
    if (input.form || input.bond || input.breakForm) onForm();
    if (input.toolPrev) cycleTool(-1);
    if (input.toolNext) cycleTool(1);
    if (input.menu) { if (ui.busy() || choiceOpen) closeAll(); else openBag(); }
    if (input.codex) { if (ui.busy() || choiceOpen) closeAll(); else showCodex(S.k, S.notes); }
  }
  const busy = ui.busy() || choiceOpen;
  if (!cutscene && !busy) cam.addLook(input.lookX, input.lookY);
  fx.update(dt);
  const { forward, right } = cam.basis();
  const free = !cutscene && !busy && !fx.frozen;
  if (!cutscene) {
    if (!free) player.locked = true; else if (!fx.active) player.locked = false;
    const steps = Math.max(1, Math.ceil(dt / (1 / 30)));
    if (!fx.frozen) for (let i = 0; i < steps; i++) { player.update(dt / steps, input, forward, right); if (i === 0) input.jump = false; }
  }
  if (!fx.frozen) carbon.update(dt);
  triggers(dt);
  updatePartners(dt);
  // Fe LINK carrying + placement preview
  world.magnet.carry(dt, P(), player.facing);
  const held = world.magnet.held;
  if (held && !cutscene) {
    const spot = world.magnet.placement(P(), player.facing, MOVE.radius);
    const d = MAG_GHOST;
    ghost.visible = true;
    ghost.scale.set(held.hx * 2, held.hy * 2, held.hz * 2);
    const gx = P().x + Math.sin(player.facing) * d, gz = P().z + Math.cos(player.facing) * d;
    ghost.position.set(spot ? spot.x : gx, (spot ? spot.y : P().y) + held.hy, spot ? spot.z : gz);
    (ghost.material as THREE.MeshBasicMaterial).color.setHex(spot ? 0x60ff90 : 0xff5050);
  } else ghost.visible = false;
  // boss
  if (boss.phase >= 1 && boss.phase <= 3 && !choiceOpen) {
    boss.update(cutscene ? 0 : dt, { player: P(), onGround: player.onGround, shield: has('steel_shield'), groundY: heightAt, hurt });
    if (boss.hp <= 0 && !cutscene && boss.phase <= 2) void bossRetry();
  }

  // the city changes as it is restored
  if (drainT >= 0) {
    drainT = lerpT(drainT, dt, 0.12);
    setWaterLevel(WATER.full + (WATER.drained - WATER.full) * drainT);
    world.parts.water.position.y = WATER.level;
    world.parts.water.visible = drainT < 0.999;
    world.parts.pumpWheel.rotation.z += dt * 3;
  }
  if (fireT >= 0) {
    fireT = lerpT(fireT, dt, 0.4);
    world.parts.mouthM.emissiveIntensity = fireT * (2 + Math.sin(T * 7) * 0.3);
    world.parts.fireLight.power = fireT * 3;
  }
  if (girderFall >= 0) {
    girderFall = lerpT(girderFall, dt, 1.6);
    const m = SPOTS.valleyMid, y = heightAt(m.x, m.y);
    world.parts.girders.forEach((g, i) => { g.position.y = y + 30 - (30 - (0.25 + i * 0.5)) * girderFall; g.rotation.y = i * 0.6; });
    if (girderLift >= 0) {
      girderLift = lerpT(girderLift, dt, 0.5);
      world.parts.girders.forEach((g, i) => { g.position.x = m.x + (i - 1) * 4 * girderLift; g.position.y = y + 0.25 + i * 0.5 + Math.sin(girderLift * Math.PI) * 2; });
      if (girderLift >= 1) { girderFall = -1; girderLift = -1; world.parts.girders.forEach((g, i) => { g.position.set(m.x + (i - 1) * 6, y + 0.25, m.y + 5); }); }
    }
  }
  if (gateOpenT >= 0) { gateOpenT = lerpT(gateOpenT, dt, 0.5); world.parts.gate.position.y = gatePos0 + 4.2 * gateOpenT; if (gateOpenT > 0.5) world.colliders.list.find((c) => c.id === 'gate_valley')!.enabled = false; }
  if (shortOpenT >= 0) { shortOpenT = lerpT(shortOpenT, dt, 0.5); world.parts.sgate.position.y = sgatePos0 + 4.2 * shortOpenT; if (shortOpenT > 0.5) world.colliders.list.find((c) => c.id === 'gate_short')!.enabled = false; }
  if (nestOpenT >= 0) { nestOpenT = lerpT(nestOpenT, dt, 0.5); const d = world.magnet.objs.find((o) => o.id === 'nest_door')!; d.mesh.position.y = d.home.y - 3.6 * nestOpenT; if (nestOpenT > 0.5 && d.collider) d.collider.enabled = false; }
  if (arenaOpenT >= 0) { arenaOpenT = lerpT(arenaOpenT, dt, 0.4); world.parts.arenaDoor.position.y = arenaDoor0 + 6.4 * arenaOpenT; if (arenaOpenT > 0.5) world.colliders.list.find((c) => c.id === 'arena_door')!.enabled = false; }
  if (hollowOpenT >= 0) { hollowOpenT = lerpT(hollowOpenT, dt, 0.5); }
  if (electroT >= 0) { electroT = lerpT(electroT, dt, 0.25); world.parts.fillH.scale.y = Math.max(0.01, electroT * 2); world.parts.fillO.scale.y = Math.max(0.01, electroT); world.parts.fillH.position.y = heightAt(SPOTS.electro.x, SPOTS.electro.y) + 0.2 + electroT; world.parts.fillO.position.y = heightAt(SPOTS.electro.x, SPOTS.electro.y) + 0.2 + electroT * 0.5; }
  if (lightsT >= 0) {
    lightsT = lerpT(lightsT, dt, 0.3);
    const k = lightsT * (S.choice === 'repair' ? 1.15 : 1);
    for (const m of world.parts.lampHeads) { const isFixable = world.things.some((t) => t.kind === 'lamp' && (t.obj as THREE.Mesh)?.material === m); if (!isFixable) m.emissiveIntensity = 2.2 * k; }
    for (const L of world.lights) if (L.city) L.power = 1.8 * k;
    for (const w of world.parts.windows) (w.material as THREE.MeshStandardMaterial).emissive.setHex(0xffa040), ((w.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 * k);
    (world.parts.jet.material as THREE.MeshBasicMaterial).opacity = 0.5 * k;
    (world.parts.fwater.material as THREE.MeshStandardMaterial).opacity = 0.7 * k;
    (world.parts.pwLamp.material as THREE.MeshStandardMaterial).emissive.setHex(0x40ff80);
    (world.parts.pwLamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 * k;
  }
  if (S.sub.home) world.parts.shopLeak.visible = false;
  if (S.sub.clock) world.parts.hand.rotation.z = -T * 0.4;
  if (S.sub.bot) { const b = world.parts.bot; b.position.x = SPOTS.minibot.x + Math.sin(T * 0.3) * 6; b.position.z = SPOTS.minibot.y + Math.cos(T * 0.25) * 4; b.position.y = heightAt(b.position.x, b.position.z); b.rotation.y = T * 0.3 + Math.PI / 2; }
  // FER-01 after the fight: repaired → it stands in the plaza; broken → it stays down in the arena
  if (S.choice === 'repair' && flag('lights')) { const g = world.parts.guardian.root; g.position.set(-24, heightAt(-24, 40), 40); g.rotation.y = 1.2; boss.kneel(false); }
  if (bulkOpenT >= 0) { bulkOpenT = lerpT(bulkOpenT, dt, 0.25); world.parts.bulkL.position.x = SPOTS.bulkDoor.x - 2.6 - 4.6 * bulkOpenT; world.parts.bulkR.position.x = SPOTS.bulkDoor.x + 2.6 + 4.6 * bulkOpenT; }
  if (whiteT >= 0) {
    whiteT = lerpT(whiteT, dt, 0.4);
    whiteMat.opacity = whiteT * 0.9;
    const wm = wind.m.material as THREE.PointsMaterial;
    wm.opacity = whiteT * 0.8;
    const bd = SPOTS.bulkDoor;
    for (let i = 0; i < wind.n; i++) {
      const ph = (T * 0.6 + i * 0.137) % 1;
      wind.pos[i * 3] = bd.x + Math.sin(i * 12.9) * 4;
      wind.pos[i * 3 + 1] = heightAt(bd.x, bd.y) + 1 + ((i * 7.3) % 8);
      wind.pos[i * 3 + 2] = bd.y - 1 + ph * 18;
    }
    (wind.m.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  for (const s of shards) { if (s.t >= 1) continue; s.t = Math.min(1, s.t + dt * 2.5); s.m.scale.setScalar(Math.max(0.001, 1 - s.t)); s.m.position.y -= dt * 2; if (s.t >= 1) { s.m.visible = false; s.m.userData.gone = true; } }
  if (cuOverlay.visible || feOverlay.visible) for (const o of [cuOverlay, feOverlay]) o.children.forEach((c, i) => { if (c.userData.spin !== undefined) c.rotation.z = T * (1 + i * 0.4); });
  if (ferrumWork) ferrum.playAction('hard_break');

  for (const c of world.critters) c.update(dt, heightAt, waterAt);
  world.update(T, dt);
  if (T % 7 < dt) sfx.drip();

  if (cine) {
    const k = 1 - Math.exp(-dt * 1.6);
    camPos.lerp(cine.pos, k); camLook.lerp(cine.look, k);
    camera.position.copy(camPos); camera.lookAt(camLook);
  } else {
    cam.update(dt, player.pos, player.moving, player.facing);
    camPos.copy(camera.position);
    colDebug.update(dt, { pos: player.pos, radius: MOVE.radius, height: MOVE.height }, { pivot: cam.pivotPoint, cam: camera.position, radius: CAMERA_TUNING.radius });
    camLook.copy(cam.pivotPoint);
  }
  const cy = ceilAt(camera.position.x, camera.position.z) - 0.6;
  if (camera.position.y > cy) camera.position.y = cy;
  if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - 0.5) * shake * 0.6; camera.position.y += (Math.random() - 0.5) * shake * 0.6; }

  dust.update(T, camera.position);
  world.updateWallLife(T, camera.position);
  for (const o of lightOrder) o.d = world.lights[o.i].pos.distanceToSquared(camera.position);
  lightOrder.sort((a, b) => a.d - b.d);
  for (let i = 0; i < POOL; i++) { const L = world.lights[lightOrder[i].i]; pool[i].position.copy(L.pos); pool[i].color.setHex(L.color); pool[i].intensity = L.power * 9; }
  crystalLight.position.copy(carbon.anchor(tmp));
  crystalLight.color.setHex(S.form === 'cu' ? 0xffa060 : S.form === 'fe' ? 0x9ab0ff : 0x5ab8ff);
  crystalLight.intensity = 3 + (S.form !== 'normal' ? 2 : 0);
  lanternLight.intensity = has('steel_lantern') ? 22 : 0;
  lanternLight.distance = 18;
  handLight.intensity = S.light ? 16 : 0;
  handLight.position.copy(P()).add(new THREE.Vector3(0, 2.2, 0));
  lanternLight.position.copy(P()).add(new THREE.Vector3(0, 1.4, 0));
  if (hurtT > 0) hurtT -= dt;
  if (!fogLocked) {
    const zid = zoneAt(camera.position.x, camera.position.z).zone?.id ?? '';
    const A = ATMOS[zid] ?? ATMOS.default;
    const k = 1 - Math.exp(-dt * 1.5);
    const f = scene.fog as THREE.Fog;
    const bright = flag('lights') && (zid === 'plaza' || zid === 'entrance') ? 1.25 : 1;
    f.color.lerp(atmosFog.set(A.fog), k); f.near += (A.near - f.near) * k; f.far += (A.far * bright - f.far) * k;
    scene.background = f.color;
    hemi.color.lerp(atmosSky.set(A.sky), k); hemi.groundColor.lerp(atmosGround.set(A.ground), k); hemi.intensity += (A.hemi * bright * 1.3 - hemi.intensity) * k;
  }
  const gy = world.colliders.topAt(player.pos.x, player.pos.z, 0);
  blob.position.set(player.pos.x, Math.min(gy, player.pos.y) + 0.04, player.pos.z);
  hideCarbonNearCamera = !cutscene && !cine && cam.distance < (hideCarbonNearCamera ? 1.15 : 0.95);
  blob.visible = carbon.root.visible && !cutscene && !hideCarbonNearCamera;

  // prompts and buttons
  const t = !cutscene && !busy ? nearest(isActionable) : null;
  const mt = !cutscene && !busy ? magnetTarget() : null;
  const scanT = !cutscene ? nearest((k) => k.kind !== 'npc', 4) : null;
  const dev = getLastDevice();
  const scanHint = scanT && dev !== 'touch' ? `${keyHint('Scan')}スキャン` : '';
  let pr: string | null = null, btn = '';
  if (held) { pr = `${keyHint('Interact')}置く（${held.label}）`; btn = '置く'; }
  else if (mt && !(t && Math.hypot(t.pos.x - P().x, t.pos.z - P().z) < 1.3)) { pr = `${keyHint('Interact')}MAGNET（${mt.label}）`; btn = 'MAGNET'; }
  else if (boss.phase === 3 && boss.pos.distanceTo(P()) < 6) { pr = `${keyHint('Interact')}FER-01 に近づく`; btn = 'えらぶ'; }
  else if (t) { pr = `${keyHint('Interact')}${actionLabel(t)}`; btn = actionLabel(t).replace(/（.*$/, ''); }
  ui.prompt(pr ? pr + (scanHint ? '　　' + scanHint : '') : scanHint || null);
  $('bAct').classList.toggle('hide', !pr);
  $('bAct').textContent = btn || 'E';
  $('bScan').classList.remove('hide');
  const canForm = S.form !== 'normal' || (['silica', 'cupra', 'ferrum'] as Who[]).some((w) => S.partners[w] === 'follow' || S.partners[w] === 'wait');
  $('bForm').classList.toggle('hide', !canForm);
  $('bForm').textContent = S.form !== 'normal' ? 'BREAK' : 'BOND';
  $('bCodex').classList.remove('hide');
  if (debugOn) { const fps = fpsA.length / fpsA.reduce((a, b) => a + b, 0); $('debug').textContent = `${fps.toFixed(0)}fps (${player.pos.x.toFixed(1)}, ${player.pos.y.toFixed(1)}, ${player.pos.z.toFixed(1)}) ${lastZone?.id ?? ''}`; }
  if (!cutscene && !fx.active && flag('start') && T % 15 < dt) persist();
  cullFar(dt);
  hideThinNearCamera();
  const carbonVisible = carbon.root.visible;
  if (hideCarbonNearCamera) carbon.root.visible = false;
  // a partner standing right at the lens would fill the screen: skip drawing them for this frame
  const hidP = cutscene ? [] : [silica, cupra, ferrum].filter((v) => v.root.visible && v.root.position.distanceTo(camera.position) < 1.4);
  for (const v of hidP) v.root.visible = false;
  try { renderer.render(scene, camera); } finally { carbon.root.visible = carbonVisible; for (const v of hidP) v.root.visible = true; }
  endFrame();
  requestAnimationFrame(frame);
}
const MAG_GHOST = 1.9;

// a cleared chapter 2 on this device: bring its codex, materials and weapons along
function carryFrom(key: string, label: string) {
  const prev = readClearedSave(key);
  if (!prev) return;
  const got = applyCarryOver(S, prev);
  tools = S.tools.map(restoreTool).filter((t): t is Tool => !!t);
  S.flags.carried = true;
  setTimeout(() => ui.toast(`${label}の図鑑・素材${got.items}個・武器${got.tools}本を引き継いだ。`, true, 4500), 2500);
}
async function begin(cont: boolean) {
  startAudio();
  $('start').style.display = 'none';
  const sv = loadSave();
  if (cont && sv) { S = sv; applySave(); sfx.ambience(true); await ui.fade(false, 1200); return; }
  S = fresh();
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  carryFrom('element118.ch2.save', '第2章');
  $('bBagTop').classList.remove('hide'); $('bWeap').classList.remove('hide'); $('bLight').classList.remove('hide'); $('bLight').classList.toggle('on', !!S.light);
  if (params.has('skip')) {
    S.flags.start = true;
    player.teleport(SPOTS.start.x, SPOTS.start.y);
    silica.root.position.copy(player.pos).add(new THREE.Vector3(1.4, 0, 1.4));
    cupra.root.position.copy(player.pos).add(new THREE.Vector3(-1.4, 0, 1.4));
    safe.copy(player.pos);
    updateMission();
    await ui.fade(false, 300);
    return;
  }
  await prologue();
  safe.copy(player.pos);
}
if (loadSave()) $('bCont').style.display = 'block';
$('bNew').onclick = () => void begin(false);
$('bCont').onclick = () => void begin(true);
requestAnimationFrame(frame);

(window as unknown as { __ch3: unknown }).__ch3 = {
  get S() { return S; }, player, world, cam, silica, cupra, ferrum, carbon, fx, camera, scene, ui, boss, zones: ZONES, colDebug, spots: SPOTS,
  begin, onAction, onScan, onForm, makeFromDesign, equip, input, viewerStats, gotIsOpen, dismissGot, gotItem, openBag, forge, usePad, padOn, magnetTarget, dropHeld, bossChoice,
  get tools() { return tools; }, get choiceOpen() { return choiceOpen; }, closeAll, heightAt, ceilAt, zoneAt, waterAt, persist, readRecord,
  get cutscene() { return cutscene; }, level: (s: string) => level(S.k, s as ElementSymbol), MATERIALS, RECORDS,
  get renderInfo() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
};
