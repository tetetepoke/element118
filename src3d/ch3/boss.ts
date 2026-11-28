// FER-01 "Iron Guardian": the old city defence machine. Three phases:
//  1. it stomps (a shock ring: jump over it) and fires slow iron bolts. After each stomp its leg
//     armour opens for a moment: pull the four plates off with Fe LINK.
//  2. its core is charged (stay away). Switch both safety terminals with Cu LINK (Carbon standing on a
//     terminal, or Cupra waiting on one). Then a barrier shows on its back hatch: break it in SiC FORM.
//  3. it kneels and speaks. Carbon chooses BREAK (stop it) or REPAIR (mend it).
// No damage numbers: Carbon has a few hearts only during this fight; losing them restarts the phase.
import * as THREE from 'three';
import type { Guardian } from './world/actors';
import type { Collider } from '../world/colliders';

export interface BossCtx {
  player: THREE.Vector3;
  onGround: boolean;
  shield: boolean;
  groundY: (x: number, z: number) => number;
  hurt: (dmg: number, from: THREE.Vector3) => void;
}

export class Boss {
  phase: 0 | 1 | 2 | 3 | 4 = 0;
  hp = 6;
  readonly maxHp = 6;
  vulnerable = 0;
  termA = false;
  termB = false;
  barrierUp = false;
  private t = 0;
  private stompT = 4;
  private boltT = 2.5;
  private windup = 0;
  private rings: { mesh: THREE.Mesh; r: number; hit: boolean }[] = [];
  private bolts: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private aura: THREE.Mesh;
  private invuln = 0;
  readonly fx = new THREE.Group();
  constructor(public g: Guardian, private col: Collider, private center: THREE.Vector3, private barrier: THREE.Mesh) {
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0x8ab8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.fx.add(this.aura);
  }
  get pos() { return this.g.root.position; }
  platesLeft() { return this.g.plates.filter((p) => p.visible).length; }

  start(phase: 1 | 2 | 3) {
    this.phase = phase;
    this.hp = this.maxHp;
    this.stompT = 3; this.boltT = 2; this.windup = 0; this.vulnerable = 0; this.invuln = 1.5;
    for (const r of this.rings) this.fx.remove(r.mesh);
    for (const b of this.bolts) this.fx.remove(b.mesh);
    this.rings = []; this.bolts = [];
    if (phase === 2) { this.termA = this.termB = false; this.barrierUp = false; this.barrier.visible = false; }
    this.kneel(phase === 3);
  }

  kneel(on: boolean) {
    this.g.hips.position.y = on ? 2.4 : 4;
    this.g.hips.rotation.x = on ? 0.35 : 0;
    (this.g.visor.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 0.4 : 2;
  }

  update(dt: number, c: BossCtx) {
    this.t += dt;
    this.invuln -= dt;
    const p = this.pos;
    // aura (phase 2 until both terminals are switched)
    const charged = this.phase === 2 && !(this.termA && this.termB);
    (this.aura.material as THREE.MeshBasicMaterial).opacity = charged ? 0.12 + Math.sin(this.t * 14) * 0.05 : 0;
    this.aura.position.set(p.x, p.y + 4, p.z);
    (this.g.core.material as THREE.MeshStandardMaterial).emissiveIntensity = charged ? 3 + Math.sin(this.t * 20) : this.phase >= 3 ? 0.5 : 1.6;
    if (this.phase === 2 && this.termA && this.termB && !this.barrierUp && this.barrier.visible === false) {
      this.barrierUp = true;
      this.barrier.visible = true;
      this.kneel(true); // core powered down: it sinks to one knee and the back hatch comes within reach
    }
    if (this.barrier.visible) {
      const back = new THREE.Vector3(0, 0, -1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.g.root.rotation.y);
      this.barrier.position.set(p.x + back.x, this.g.hips.position.y + p.y + 0.6, p.z + back.z);
      this.barrier.rotation.y = this.g.root.rotation.y;
    }
    const down = this.phase === 2 && this.barrierUp; // powered down: no turning, no stomps
    if ((this.phase === 1 || this.phase === 2) && !down) {
      // face Carbon; in phase 1 walk slowly toward Carbon (staying in the arena)
      const to = new THREE.Vector3(c.player.x - p.x, 0, c.player.z - p.z);
      const d = to.length();
      const want = Math.atan2(to.x, to.z);
      let dy = want - this.g.root.rotation.y;
      dy = ((((dy + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      this.g.root.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), dt * 0.9);
      if (this.phase === 1 && d > 5 && this.windup <= 0 && this.vulnerable <= 0) {
        p.addScaledVector(to.normalize(), dt * 1.2);
        const off = new THREE.Vector3(p.x - this.center.x, 0, p.z - this.center.z);
        if (off.length() > 8) { off.setLength(8); p.set(this.center.x + off.x, p.y, this.center.z + off.z); }
        const sw = Math.sin(this.t * 3) * 0.3;
        this.g.legs[0].rotation.x = sw; this.g.legs[1].rotation.x = -sw;
      }
      p.y = c.groundY(p.x, p.z);
      this.col.x = p.x; this.col.z = p.z; this.col.bottom = p.y - 1; this.col.top = p.y + 9;
      // stomp → shock ring, then the leg armour opens for a moment
      this.vulnerable = Math.max(0, this.vulnerable - dt);
      this.stompT -= dt;
      if (this.stompT <= 0 && this.windup <= 0) { this.windup = 0.9; }
      if (this.windup > 0) {
        this.windup -= dt;
        for (const a of this.g.arms) a.rotation.x = -2.4 * (1 - Math.max(0, this.windup) / 0.9);
        if (this.windup <= 0) {
          for (const a of this.g.arms) a.rotation.x = 0;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffa060, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
          ring.rotation.x = Math.PI / 2;
          ring.position.set(p.x, p.y + 0.15, p.z);
          this.fx.add(ring);
          this.rings.push({ mesh: ring, r: 1, hit: false });
          this.stompT = this.phase === 1 ? 6 : 7.5;
          if (this.phase === 1) this.vulnerable = 3.4;
        }
      }
      // slow iron bolts
      this.boltT -= dt;
      if (this.boltT <= 0 && this.phase === 1) {
        this.boltT = 3.6;
        const from = new THREE.Vector3(p.x, p.y + 5.5, p.z);
        const aim = c.player.clone().add(new THREE.Vector3(0, 0.7, 0)).sub(from).normalize().multiplyScalar(6);
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0x8a929e, metalness: 0.8, emissive: 0xff4010, emissiveIntensity: 0.6 }));
        m.position.copy(from);
        this.fx.add(m);
        this.bolts.push({ mesh: m, vel: aim, life: 4 });
      }
    }
    // rings and bolts
    for (const r of this.rings) {
      r.r += dt * 8;
      r.mesh.scale.setScalar(r.r);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - r.r / 16);
      const d = Math.hypot(c.player.x - r.mesh.position.x, c.player.z - r.mesh.position.z);
      if (!r.hit && Math.abs(d - r.r) < 0.6 && c.onGround && c.player.y < r.mesh.position.y + 0.5) { r.hit = true; this.hit(1, r.mesh.position, c); }
    }
    this.rings = this.rings.filter((r) => { if (r.r > 15) { this.fx.remove(r.mesh); return false; } return true; });
    for (const b of this.bolts) {
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.mesh.position.distanceTo(c.player.clone().add(new THREE.Vector3(0, 0.7, 0))) < 0.9) { b.life = 0; this.hit(1, b.mesh.position, c); }
      if (b.mesh.position.y < c.groundY(b.mesh.position.x, b.mesh.position.z)) b.life = 0;
    }
    this.bolts = this.bolts.filter((b) => { if (b.life <= 0) { this.fx.remove(b.mesh); return false; } return true; });
    // the charged core hurts close by
    if (charged && Math.hypot(c.player.x - p.x, c.player.z - p.z) < 4.5) this.hit(1, p, c);
  }

  private hit(dmg: number, from: THREE.Vector3, c: BossCtx) {
    if (this.invuln > 0) return;
    this.invuln = 1.3;
    const d = c.shield ? dmg * 0.5 : dmg;
    this.hp = Math.max(0, this.hp - d);
    c.hurt(d, from);
  }
}
