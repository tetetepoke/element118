// Chapter 3 characters, creatures and machines. Primitive placeholders built the same way as the
// chapter 1/2 characters (shared body builder), root-only so official models can replace them later.
import * as THREE from 'three';
import { buildBody, BodyAnimator, type MoveState } from '../../player/visual';
import { surfaceBump } from '../../player/surfaceDetail';

const std = (c: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const label = (text: string, color: string) => {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 32;
  const g = cv.getContext('2d')!;
  g.fillStyle = color; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(text, 32, 26);
  return new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
};

/** Ferrum (Fe, 26): quiet, stubborn, kind. Soot-dark hair, iron-blue work coat, goggles, a mask marked "Fe". */
export class ProceduralFerrum {
  readonly root = new THREE.Group();
  private anim: BodyAnimator;
  private chest: THREE.Object3D;
  constructor(scale = 1) {
    const b = buildBody({ skin: 0xe8c8a8, hair: 0x3a3a40, tunic: 0x3a4a62, pants: 0x2e2e34, boots: 0x4a3a2e, sleeve: 0x4a5a72, glove: 0x5a4a3a, hairStyle: 'spiky', smooth: true, headScale: 1.08 });
    this.anim = new BodyAnimator(b);
    this.chest = b.chest;
    this.root.add(b.root);
    b.root.scale.setScalar(0.96 * scale);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.05), std(0x5a4a3a, { roughness: 0.95, ...surfaceBump('weave', 0.01) }));
    apron.position.set(0, 0.05, 0.2);
    b.chest.add(apron);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 20), std(0x3a2a1e));
    belt.rotation.x = Math.PI / 2;
    b.chest.add(belt);
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.02), std(0xa8b0bc, { metalness: 0.8, roughness: 0.3 }));
    wrench.position.set(0.24, -0.05, 0.12);
    b.chest.add(wrench);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2), std(0xf2f0ea, { roughness: 0.59, ...surfaceBump('ceramic', 0.014) }));
    mask.rotation.x = -0.2;
    mask.position.set(0, 0.05, 0.02);
    b.head.add(mask);
    const l = label('Fe', '#5a6a8a');
    l.position.set(0, 0.24, 0.3);
    b.head.add(l);
    const goggles = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 24, Math.PI), std(0x2a2a2a));
    goggles.position.set(0, 0.36, 0);
    goggles.rotation.x = 0.4;
    b.head.add(goggles);
    for (const sx of [-0.12, 0.12]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), std(0x6a8aa0, { metalness: 0.6, roughness: 0.2 }));
      lens.rotation.x = Math.PI / 2 + 0.4;
      lens.position.set(sx, 0.4, 0.22);
      b.head.add(lens);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), std(0x9ab0d0, { emissive: 0x4a6aa0, emissiveIntensity: 1.2 }));
    gem.position.set(0, 0.62, 0.2);
    b.chest.add(gem);
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }
  setState(s: MoveState, v: number) { this.anim.set(s, v); }
  playAction(name: string) { return this.anim.play(name, 0.8); }
  anchor(out: THREE.Vector3) { return this.chest.getWorldPosition(out).add(new THREE.Vector3(0, 0.3, 0)); }
  update(dt: number) { this.anim.update(dt); }
}

/** iron-grey plates and field lines shown on Carbon while linked with Ferrum (Fe LINK) */
export function buildFeOverlay() {
  const g = new THREE.Group();
  const mat = std(0x8a929e, { metalness: 0.85, roughness: 0.3, emissive: 0x1a2a4a, emissiveIntensity: 0.6 });
  for (const sx of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.28), mat);
    pad.position.set(sx * 0.3, 1.02, 0);
    g.add(pad);
  }
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.012, 4, 32, Math.PI * 1.2), new THREE.MeshBasicMaterial({ color: 0x8ab0ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    arc.position.y = 0.7;
    arc.rotation.set(Math.PI / 2, 0, (i / 4) * Math.PI * 2);
    arc.userData.spin = i;
    g.add(arc);
  }
  g.visible = false;
  return g;
}

/** a small creature that wanders around its home and bumps Carbon away (Sabigui, the king, beetles) */
export class Critter {
  readonly root = new THREE.Group();
  private target = new THREE.Vector3();
  private wait = 0;
  lure: THREE.Vector3 | null = null;
  fleeing = 0;
  gone = false;
  constructor(public kind: 'sabigui' | 'king' | 'beetle' | 'skater', public home: THREE.Vector3, public r = 5, seed = 1, public size = 1) {
    if (kind === 'beetle') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), std(0x3a3a40, { metalness: 0.4 }));
      body.scale.set(1, 0.55, 1.3);
      body.position.y = 0.32;
      this.root.add(body);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 1.2), std(0x7a828e, { metalness: 0.85, roughness: 0.35 }));
      plate.position.y = 0.62;
      plate.name = 'plate';
      this.root.add(plate);
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 4, 20), std(0xff7a30, { emissive: 0xff5a10, emissiveIntensity: 1 }));
      seam.rotation.x = Math.PI / 2;
      seam.position.y = 0.45;
      this.root.add(seam);
    } else if (kind === 'skater') {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), std(0xa03a2a));
      body.rotation.x = Math.PI / 2;
      this.root.add(body);
      for (let k = 0; k < 4; k++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 3), std(0x3a2a20));
        leg.position.set(k < 2 ? -0.2 : 0.2, 0, (k % 2 ? 0.12 : -0.12));
        leg.rotation.z = Math.PI / 2;
        this.root.add(leg);
      }
    } else {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), std(0x7a4a30, { roughness: 0.9 }));
      body.scale.set(1, 0.7, 1.1);
      body.position.y = 0.26;
      this.root.add(body);
      const scrapM = std(0x8a6a50, { metalness: 0.6, roughness: 0.6 });
      for (let i = 0; i < 7; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.12 + (i % 3) * 0.06, 0.03, 0.18), scrapM);
        const a = i * 0.9 + seed;
        s.position.set(Math.cos(a) * 0.26, 0.35 + (i % 2) * 0.08, Math.sin(a) * 0.26);
        s.rotation.set(a, a * 2, 0.4);
        this.root.add(s);
      }
      for (const sx of [-0.1, 0.1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), std(0xffd070, { emissive: 0xffa030, emissiveIntensity: 1.4 }));
        eye.position.set(sx, 0.32, 0.34);
        this.root.add(eye);
      }
    }
    this.root.scale.setScalar(size);
    this.root.position.copy(home).add(new THREE.Vector3(Math.sin(seed) * r * 0.5, 0, Math.cos(seed * 1.7) * r * 0.5));
    this.target.copy(this.root.position);
  }
  update(dt: number, groundY: (x: number, z: number) => number, waterY?: (x: number, z: number) => number | null) {
    if (this.gone) return;
    const p = this.root.position;
    const centre = this.lure ?? this.home;
    const rr = this.lure ? 1.2 : this.r;
    this.wait -= dt;
    if (this.fleeing > 0) this.fleeing -= dt;
    if (this.wait <= 0 || p.distanceTo(this.target) < 0.2) {
      this.wait = 0.6 + Math.random() * 1.8;
      const a = Math.random() * Math.PI * 2, d = Math.random() * rr;
      this.target.set(centre.x + Math.sin(a) * d, 0, centre.z + Math.cos(a) * d);
    }
    const to = new THREE.Vector3(this.target.x - p.x, 0, this.target.z - p.z);
    const d = to.length();
    if (d > 0.05) {
      const sp = (this.kind === 'beetle' ? 0.9 : this.kind === 'skater' ? 2.2 : 1.4) * (this.fleeing > 0 ? 3 : 1);
      p.addScaledVector(to.normalize(), Math.min(d, sp * dt));
      this.root.rotation.y = Math.atan2(to.x, to.z);
    }
    const w = this.kind === 'skater' && waterY ? waterY(p.x, p.z) : null;
    p.y = w ?? groundY(p.x, p.z);
  }
}

/** a little cleaning / repair robot (broken until fixed) */
export function buildMiniBot() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 12), std(0x8a8e94, { metalness: 0.6, roughness: 0.4 }));
  body.position.y = 0.32;
  g.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x4a6a8a, { metalness: 0.3, roughness: 0.2 }));
  dome.position.y = 0.52;
  g.add(dome);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), std(0x202020, { emissive: 0x000000 }));
  eye.position.set(0, 0.6, 0.18);
  eye.name = 'eye';
  g.add(eye);
  for (const sx of [-0.3, 0.3]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), std(0x2a2a2a));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(sx, 0.12, 0);
    g.add(wheel);
  }
  return g;
}

/** FER-01 "Iron Guardian" — about 9 m. Four leg plates (magnetic), a core, a control hatch on the back. */
export function buildGuardian() {
  const g = new THREE.Group();
  const steel = std(0x5a6068, { metalness: 0.8, roughness: 0.4 });
  const dark = std(0x2a2c30, { metalness: 0.6, roughness: 0.5 });
  const plateM = std(0x8a929e, { metalness: 0.9, roughness: 0.3 });
  const hips = new THREE.Group();
  hips.position.y = 4;
  g.add(hips);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(4, 3.4, 2.6), steel);
  torso.position.y = 2;
  hips.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.4), dark);
  head.position.y = 4.2;
  hips.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.1), std(0xff4020, { emissive: 0xff3010, emissiveIntensity: 2 }));
  visor.position.set(0, 4.25, 0.72);
  hips.add(visor);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), std(0x8ab8ff, { emissive: 0x3a7aff, emissiveIntensity: 1.6 }));
  core.position.set(0, 2.2, 1.32);
  hips.add(core);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.3), std(0x7ab8d8, { emissive: 0x2a5a8a, emissiveIntensity: 0.8, transparent: true, opacity: 0.85 }));
  hatch.position.set(0, 2.2, -1.4);
  hips.add(hatch);
  const arms: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 2.4, 3.2, 0);
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, 0.9), steel);
    up.position.y = -1.3;
    arm.add(up);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 1.2), dark);
    fist.position.y = -2.9;
    arm.add(fist);
    hips.add(arm);
    arms.push(arm);
  }
  const legs: THREE.Group[] = [];
  const plates: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 1.2, 4, 0);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4, 1.2), dark);
    shin.position.y = -2;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 2), steel);
    foot.position.set(0, -3.9, 0.2);
    leg.add(foot);
    for (const fz of [1, -1]) {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.6, 0.18), plateM);
      pl.position.set(0, -2, fz * 0.7);
      leg.add(pl);
      plates.push(pl);
    }
    g.add(leg);
    legs.push(leg);
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return { root: g, hips, head, visor, core, hatch, arms, legs, plates };
}
export type Guardian = ReturnType<typeof buildGuardian>;
