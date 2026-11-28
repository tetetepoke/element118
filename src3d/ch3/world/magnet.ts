// Fe LINK: iron things that Carbon can pull with Ferrum's magnetism (game ability, fiction).
// Boxes and beams can be carried and set down; levers and heavy doors are pulled; plates come off.
//
// Rules so nothing sinks in, overlaps or floats:
//  - only iron/steel things react (copper or aluminium do not: they are not ferromagnetic)
//  - mass and distance limits
//  - a carried thing has no collider; it is set down only where its whole footprint is on flat ground
//    (or on another box), nothing else is in that space, and Carbon is not standing there
//  - a box with something on top cannot be lifted (nothing is ever left hanging in the air)
//  - if Fe LINK ends while carrying, the thing is set down in front, or else returns to where it was
import * as THREE from 'three';
import type { ColliderWorld, Collider } from '../../world/colliders';

export type MagKind = 'box' | 'beam' | 'lever' | 'door' | 'plate';
export interface MagObj {
  id: string;
  kind: MagKind;
  mesh: THREE.Object3D;
  /** half sizes (boxes / beams) */
  hx: number; hy: number; hz: number;
  mass: number;
  magnetic: boolean;
  collider?: Collider;
  /** levers / doors: switched on */
  on?: boolean;
  /** where it was last set down safely */
  home: THREE.Vector3;
  /** beams: only these slots accept it */
  slotOnly?: boolean;
  label: string;
}

export const MAG = { range: 7, maxMass: 400, hold: 1.7, reachUp: 2.7, reachDown: 5 };

export class Magnet {
  objs: MagObj[] = [];
  held: MagObj | null = null;
  private holdPos = new THREE.Vector3();
  constructor(private root: THREE.Group, private colliders: ColliderWorld, private heightAt: (x: number, z: number) => number) {}

  add(o: Omit<MagObj, 'home'>) {
    const m: MagObj = { ...o, home: o.mesh.position.clone() };
    if ((o.kind === 'box' || o.kind === 'beam') && !o.collider) {
      m.collider = this.colliders.add({ id: `mag_${o.id}`, kind: 'box', x: o.mesh.position.x, z: o.mesh.position.z, hx: o.hx, hz: o.hz, rot: 0, bottom: o.mesh.position.y, top: o.mesh.position.y + o.hy * 2, dynamic: true, tags: ['iron'] });
    }
    this.objs.push(m);
    return m;
  }

  /** nearest magnet target in range, in front of Carbon */
  target(p: THREE.Vector3, facing: number) {
    let best: MagObj | null = null, bs = Infinity;
    const fx = Math.sin(facing), fz = Math.cos(facing);
    for (const o of this.objs) {
      if (!o.mesh.visible || (o.kind === 'plate' && o.on)) continue;
      const w = o.mesh.getWorldPosition(new THREE.Vector3());
      const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz);
      if (d > MAG.range || Math.abs(w.y - p.y) > 6) continue;
      const front = (dx * fx + dz * fz) / (d || 1);
      if (front < 0.2 && d > 1.6) continue;
      const score = d * (1.6 - front);
      if (score < bs) { bs = score; best = o; }
    }
    return best;
  }

  /** something rests on this box? */
  private loaded(o: MagObj) {
    const top = o.mesh.position.y + o.hy * 2;
    return this.objs.some((k) => k !== o && (k.kind === 'box' || k.kind === 'beam') && k !== this.held && Math.abs(k.mesh.position.y - top) < 0.15 && Math.abs(k.mesh.position.x - o.mesh.position.x) < o.hx + k.hx && Math.abs(k.mesh.position.z - o.mesh.position.z) < o.hz + k.hz);
  }

  /** try to pick up / pull. Returns a message for Carbon. */
  grab(o: MagObj): { ok: boolean; msg: string } {
    if (!o.magnetic) return { ok: false, msg: `${o.label}は磁力に反応しない。（鉄ではないから）` };
    if (o.mass > MAG.maxMass) return { ok: false, msg: `${o.label}は重すぎて動かない。` };
    if (o.kind === 'box' || o.kind === 'beam') {
      if (this.loaded(o)) return { ok: false, msg: '上に何かがのっている。先にそっちを動かそう。' };
      this.held = o;
      if (o.collider) o.collider.enabled = false;
      this.holdPos.copy(o.mesh.position);
      return { ok: true, msg: `MAGNET　${o.label}を引き寄せた` };
    }
    if (o.kind === 'lever' || o.kind === 'door') { o.on = !o.on; return { ok: true, msg: o.kind === 'door' ? `MAGNET　${o.label}を引き開けた` : `MAGNET　${o.label}を引いた` }; }
    if (o.kind === 'plate') { o.on = true; return { ok: true, msg: `MAGNET　${o.label}をはがした` }; }
    return { ok: false, msg: '' };
  }

  /** carry: the held thing floats in front of Carbon (visual only, no collider) */
  carry(dt: number, p: THREE.Vector3, facing: number) {
    if (!this.held) return;
    const o = this.held;
    const want = new THREE.Vector3(p.x + Math.sin(facing) * MAG.hold, p.y + 1.1, p.z + Math.cos(facing) * MAG.hold);
    this.holdPos.lerp(want, 1 - Math.exp(-dt * 10));
    o.mesh.position.copy(this.holdPos);
    o.mesh.rotation.y = facing;
  }

  /** where the held thing would be set down now (null = nowhere safe) */
  placement(p: THREE.Vector3, facing: number, playerRadius: number): THREE.Vector3 | null {
    const o = this.held;
    if (!o) return null;
    const d = MAG.hold + Math.max(o.hx, o.hz) * 0.4;
    const x = p.x + Math.sin(facing) * d, z = p.z + Math.cos(facing) * d;
    return this.validAt(o, x, z, p, playerRadius);
  }

  validAt(o: MagObj, x: number, z: number, p: THREE.Vector3 | null, playerRadius: number): THREE.Vector3 | null {
    // footprint samples (axis aligned: carried things are set down square to the world)
    const pts = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => [x + a * o.hx * 0.92, z + b * o.hz * 0.92]);
    let lo = Infinity, hi = -Infinity;
    for (const [sx, sz] of pts) {
      let h = this.heightAt(sx, sz);
      for (const c of this.colliders.near(sx - 0.01, sx + 0.01, sz - 0.01, sz + 0.01, [])) {
        if (!c.enabled || c === o.collider || c.passable) continue;
        if (c.top > h && c.top <= (p ? p.y : h) + MAG.reachUp && this.colliders.contains(c, sx, sz)) h = Math.max(h, c.top);
      }
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > 0.3) return null; // not flat: it would tilt or hang over an edge
    const y = hi;
    if (p && (y > p.y + MAG.reachUp || y < p.y - MAG.reachDown)) return null;
    // nothing else may be in that space
    for (const c of this.colliders.near(x - o.hx, x + o.hx, z - o.hz, z + o.hz, [])) {
      if (!c.enabled || c === o.collider || c.passable) continue;
      if (c.bottom >= y + o.hy * 2 - 0.02 || c.top <= y + 0.05) continue;
      for (const [sx, sz] of pts) if (this.colliders.contains(c, sx, sz)) return null;
      if (c.kind === 'cyl' && Math.abs((c.x) - x) < o.hx + (c.r ?? 0) && Math.abs(c.z - z) < o.hz + (c.r ?? 0)) return null;
    }
    // and not on top of Carbon
    if (p && Math.abs(p.x - x) < o.hx + playerRadius && Math.abs(p.z - z) < o.hz + playerRadius && p.y < y + o.hy * 2 && p.y + 1.4 > y) return null;
    return new THREE.Vector3(x, y, z);
  }

  /** set the held thing down at a checked spot */
  drop(at: THREE.Vector3 | null) {
    const o = this.held;
    if (!o) return false;
    const pos = at ?? o.home;
    o.mesh.position.copy(pos);
    o.mesh.rotation.set(0, 0, 0);
    if (o.collider) {
      Object.assign(o.collider, { x: pos.x, z: pos.z, bottom: pos.y, top: pos.y + o.hy * 2, enabled: true });
    }
    o.home.copy(pos);
    this.held = null;
    return !!at;
  }

  /** put a box straight at a position (save restore), checked; stays home if unsafe */
  placeSaved(o: MagObj, x: number, y: number, z: number) {
    this.held = o;
    if (o.collider) o.collider.enabled = false;
    const v = this.validAt(o, x, z, null, 0);
    this.drop(v && Math.abs(v.y - y) < 0.4 ? v : null);
  }
}
