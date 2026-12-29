/** Efectos automáticos ligados a cada luchador: estelas de golpe, impactos y polvo. */
import * as THREE from 'three';
import type { FighterRig } from './CharacterRenderer';
import type { FighterRuntime } from '../types/schema';

const TRAIL_LEN = 14;

interface Trail {
  anchor: THREE.Object3D;
  base: THREE.Vector3;
  tip: THREE.Vector3;
  points: Array<[THREE.Vector3, THREE.Vector3]>;
  mesh: THREE.Mesh;
}
interface Burst { obj: THREE.Object3D; mat: THREE.MeshBasicMaterial | THREE.LineBasicMaterial; age: number; life: number; grow: number }

const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } as const;

export class CombatFx {
  private trails: Record<'weapon' | 'left' | 'right' | 'foot', Trail>;
  private bursts: Burst[] = [];
  private lastHp = -1;
  private currentWeapon?: THREE.Object3D;
  private wasGrounded = true;
  private fallSpeed = 0;
  private dustTimer = 0;
  private burstCooldown = 0;

  constructor(private scene: THREE.Scene, private rig: FighterRig) {
    this.currentWeapon = rig.weaponRight;
    const fist = new THREE.Vector3(0, -0.34, 0);
    this.trails = {
      weapon: this.makeWeaponTrail(),
      right: this.makeTrail(rig.rightElbow, fist.clone().setY(-0.22), fist.clone().setY(-0.46)),
      left: this.makeTrail(rig.leftElbow, fist.clone().setY(-0.22), fist.clone().setY(-0.46)),
      foot: this.makeTrail(rig.rightKnee, new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, -0.52, 0.1)),
    };
  }

  private makeWeaponTrail(): Trail {
    const rig = this.rig;
    let weaponTip = new THREE.Vector3(0, -0.34, 0);
    if (rig.weaponRight) {
      // La punta del arma es el vértice más alejado de la empuñadura
      const w = rig.weaponRight;
      w.updateWorldMatrix(true, true);
      const inv = w.matrixWorld.clone().invert();
      const box = new THREE.Box3();
      w.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox!.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
      });
      const far = new THREE.Vector3(
        Math.abs(box.max.x) > Math.abs(box.min.x) ? box.max.x : box.min.x,
        Math.abs(box.max.y) > Math.abs(box.min.y) ? box.max.y : box.min.y,
        Math.abs(box.max.z) > Math.abs(box.min.z) ? box.max.z : box.min.z,
      );
      const axis = [Math.abs(far.x), Math.abs(far.y), Math.abs(far.z)];
      const main = axis.indexOf(Math.max(...axis));
      weaponTip = new THREE.Vector3().setComponent(main, far.getComponent(main));
    }
    return this.makeTrail(rig.weaponRight ?? rig.rightElbow, weaponTip.clone().multiplyScalar(0.35), weaponTip);
  }

  private makeTrail(anchor: THREE.Object3D, base: THREE.Vector3, tip: THREE.Vector3): Trail {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 6), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 6), 3));
    const index: number[] = [];
    for (let i = 0; i < TRAIL_LEN - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...additive, vertexColors: true, opacity: 0.85 }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { anchor, base, tip, points: [], mesh };
  }

  private updateTrail(t: Trail, active: boolean, color: THREE.Color): void {
    if (active) {
      t.anchor.updateWorldMatrix(true, false);
      t.points.unshift([t.anchor.localToWorld(t.base.clone()), t.anchor.localToWorld(t.tip.clone())]);
      if (t.points.length > TRAIL_LEN) t.points.pop();
    } else {
      t.points.pop();
    }
    t.mesh.visible = t.points.length > 1;
    if (!t.mesh.visible) return;
    const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = t.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < TRAIL_LEN; i++) {
      const [b, tip] = t.points[Math.min(i, t.points.length - 1)];
      const fade = i < t.points.length ? (1 - i / t.points.length) ** 1.6 : 0;
      pos.setXYZ(i * 2, b.x, b.y, b.z);
      pos.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z);
      col.setXYZ(i * 2, color.r * fade * 0.35, color.g * fade * 0.35, color.b * fade * 0.35);
      col.setXYZ(i * 2 + 1, color.r * fade, color.g * fade, color.b * fade);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  private push(obj: THREE.Object3D, mat: Burst['mat'], life: number, grow: number): void {
    this.scene.add(obj);
    this.bursts.push({ obj, mat, age: 0, life, grow });
  }

  /** Estrella de impacto, rayas radiales y anillo, al estilo anime */
  private impact(at: THREE.Vector3, color: THREE.Color, power: number): void {
    const size = 0.4 + power * 0.8;
    const shape = new THREE.Shape();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 0.2 : 0.65 + Math.random() * 0.45;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const starMat = new THREE.MeshBasicMaterial({ ...additive, color: '#fff7d6', depthTest: false });
    const star = new THREE.Mesh(new THREE.ShapeGeometry(shape), starMat);
    star.position.copy(at);
    star.scale.setScalar(size * 0.6);
    star.onBeforeRender = (_r, _s, camera) => star.quaternion.copy(camera.quaternion);
    this.push(star, starMat, 0.14, 4);

    const verts: number[] = [];
    for (let i = 0; i < 18; i++) {
      const d = new THREE.Vector3().randomDirection();
      const from = 0.4 + Math.random() * 0.3;
      verts.push(d.x * from, d.y * from, d.z * from, d.x * (from + 0.8), d.y * (from + 0.8), d.z * (from + 0.8));
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const lineMat = new THREE.LineBasicMaterial({ ...additive, color });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    lines.position.copy(at);
    lines.scale.setScalar(size * 0.7);
    this.push(lines, lineMat, 0.24, 7);
    this.ring(at, color, size * 0.5, 0.28, false);
  }

  private ring(at: THREE.Vector3, color: THREE.Color | string, size: number, life: number, flat: boolean): void {
    const mat = new THREE.MeshBasicMaterial({ ...additive, color });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.91, 1, 40), mat);
    ring.position.copy(at);
    ring.scale.setScalar(size);
    if (flat) ring.rotation.x = -Math.PI / 2;
    else ring.onBeforeRender = (_r, _s, camera) => ring.quaternion.copy(camera.quaternion);
    this.push(ring, mat, life, 6 * size + 2);
  }

  update(f: FighterRuntime, dt: number, intense: boolean): void {
    const aura = new THREE.Color(f.activeForm?.auraColor ?? f.definition.visual?.auraColor ?? '#38bdf8');
    const rig = this.rig;
    const state = rig.shownState;
    const attacking =
      (state.startsWith('attack_') ||
        state === 'spin' ||
        state === 'warp_strike' ||
        state === 'dive' ||
        state === 'slam') &&
      f.hp > 0;
    const armed = Boolean(rig.weaponRight) && rig.weaponStyle !== 'gauntlets' && rig.weaponStyle !== 'pistols' && rig.weaponStyle !== 'bow';
    const dualWield =
      rig.weaponStyle === 'dual_blades' ||
      rig.weaponStyle === 'daggers' ||
      rig.weaponStyle === 'claws' ||
      rig.weaponStyle === 'sickles';
    const kicking =
      state === 'attack_kick' ||
      state === 'attack_axekick' ||
      state === 'attack_rapidkick' ||
      state === 'attack_knee';
    const flurry =
      state === 'attack_flurry' ||
      state === 'attack_hammer' ||
      state === 'spin' ||
      state === 'slam';
    if (rig.weaponRight !== this.currentWeapon) {
      this.currentWeapon = rig.weaponRight;
      this.drop(this.trails.weapon.mesh, this.trails.weapon.mesh.material as THREE.Material);
      this.trails.weapon = this.makeWeaponTrail();
    }
    this.updateTrail(this.trails.weapon, attacking && armed && !kicking, aura);
    this.updateTrail(this.trails.right, attacking && !armed && !kicking, aura);
    this.updateTrail(this.trails.left, attacking && (flurry || dualWield || state === 'attack_cross' || state === 'attack_uppercut'), aura);
    this.updateTrail(this.trails.foot, attacking && kicking, aura);

    this.burstCooldown -= dt;
    const chest = new THREE.Vector3(f.x, f.y + 1.35 * rig.baseScale, f.z);
    const lost = this.lastHp - f.hp;
    // Solo golpes reales, no el daño por quemadura o veneno
    if (this.lastHp >= 0 && lost > f.maxHp * 0.025 && this.burstCooldown <= 0) {
      this.impact(chest, aura.clone().lerp(new THREE.Color('#ffd166'), 0.6), Math.min(1, lost / (f.maxHp * 0.2)));
      this.burstCooldown = 0.12;
    }
    this.lastHp = f.hp;

    const ground = new THREE.Vector3(f.x, 0.08, f.z);
    if (!f.grounded) this.fallSpeed = Math.max(this.fallSpeed, -f.vy);
    if (f.grounded && !this.wasGrounded && this.fallSpeed > 5) {
      this.ring(ground, '#d6c7a8', 0.7, 0.4, true);
      if (intense && this.fallSpeed > 10) this.ring(ground, aura, 1.1, 0.55, true);
    }
    if (f.grounded) this.fallSpeed = 0;
    this.wasGrounded = f.grounded;

    this.dustTimer -= dt;
    if (intense && f.grounded && f.hp > 0 && Math.hypot(f.vx, f.vz) > 6.5 && this.dustTimer <= 0) {
      this.ring(ground, '#8d8069', 0.22, 0.32, true);
      this.dustTimer = 0.11;
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      b.obj.scale.addScalar(b.grow * dt);
      b.mat.opacity = Math.max(0, 1 - b.age / b.life);
      if (b.age >= b.life) {
        this.drop(b.obj, b.mat);
        this.bursts.splice(i, 1);
      }
    }
  }

  private drop(obj: THREE.Object3D, mat: THREE.Material): void {
    this.scene.remove(obj);
    (obj as THREE.Mesh).geometry.dispose();
    mat.dispose();
  }

  dispose(): void {
    for (const t of Object.values(this.trails)) this.drop(t.mesh, t.mesh.material as THREE.Material);
    for (const b of this.bursts) this.drop(b.obj, b.mat);
    this.bursts = [];
  }
}
