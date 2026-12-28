/** Ragdoll: al morir, el esqueleto pasa a moverse con física (partículas + restricciones). */
import * as THREE from 'three';
import type { FighterRig } from './CharacterRenderer';
import type { ArenaDefinition, ArenaPillarRuntime, FighterRuntime } from '../types/schema';
import type { PropRuntime } from '../core/Props';

// 0-1 caderas, 2-3 hombros, 4 cabeza, 5-6 codos, 7-8 manos, 9-10 rodillas, 11-12 pies
const RADII = [0.14, 0.14, 0.14, 0.14, 0.2, 0.09, 0.09, 0.08, 0.08, 0.11, 0.11, 0.1, 0.1];
const DOWN = new THREE.Vector3(0, -1, 0);

interface Link { a: number; b: number; len: number; stiff: number; min?: boolean }

export class Ragdoll {
  private p: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private links: Link[] = [];
  private saved: Array<[THREE.Object3D, THREE.Vector3, THREE.Quaternion]> = [];
  private active = false;
  private headOffset = new THREE.Vector3();

  constructor(private rig: FighterRig) {}

  private start(f: FighterRuntime): void {
    const r = this.rig;
    r.root.updateWorldMatrix(true, true);
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const head = r.headGroup.localToWorld(new THREE.Vector3(0, 0.14, 0));
    this.headOffset.copy(head).sub(at(r.headGroup));
    this.p = [
      at(r.leftLeg), at(r.rightLeg), at(r.leftArm), at(r.rightArm), head, at(r.leftElbow), at(r.rightElbow),
      at(r.hands[0].wrist), at(r.hands[1].wrist), at(r.leftKnee), at(r.rightKnee), at(r.leftAnkle), at(r.rightAnkle),
    ];
    this.saved = [r.bodyGroup, r.pelvisBone, r.torso, r.chestBone, r.headGroup, r.leftArm, r.rightArm, r.leftElbow, r.rightElbow, r.leftLeg, r.rightLeg, r.leftKnee, r.rightKnee]
      .map((o) => [o, o.position.clone(), o.quaternion.clone()]);

    // Impulso: la inercia que traía más un empujón hacia atrás, mayor arriba que abajo para que voltee
    const back = new THREE.Vector3(-Math.sin(f.facing), 0, -Math.cos(f.facing));
    const force = f.deathStyle === 'launch' || f.deathStyle === 'ring_out' ? 11 : 5;
    this.prev = this.p.map((point, i) => {
      const upper = i >= 2 && i <= 8;
      const v = new THREE.Vector3(f.vx, Math.max(0, f.vy), f.vz).multiplyScalar(0.7);
      v.addScaledVector(back, force * (upper ? 1 : 0.45));
      v.y += force * (upper ? 0.55 : 0.35);
      v.x += (Math.random() - 0.5) * 2;
      v.z += (Math.random() - 0.5) * 2;
      return point.clone().addScaledVector(v, -1 / 60);
    });

    const link = (a: number, b: number, stiff = 1, scale = 1, min = false) =>
      this.links.push({ a, b, stiff, min, len: this.p[a].distanceTo(this.p[b]) * scale });
    this.links = [];
    // Tronco rígido
    link(0, 1); link(2, 3); link(0, 2); link(1, 3); link(0, 3); link(1, 2);
    link(4, 2); link(4, 3); link(4, 0, 0.3); link(4, 1, 0.3);
    // Extremidades
    link(2, 5); link(5, 7); link(3, 6); link(6, 8);
    link(0, 9); link(9, 11); link(1, 10); link(10, 12);
    // Topes para que no se plieguen sobre sí mismas
    const reach = (a: number, mid: number, b: number) => (this.p[a].distanceTo(this.p[mid]) + this.p[mid].distanceTo(this.p[b])) * 0.5;
    for (const [a, mid, b] of [[2, 5, 7], [3, 6, 8], [0, 9, 11], [1, 10, 12]]) this.links.push({ a, b, stiff: 0.5, min: true, len: reach(a, mid, b) });
    link(9, 10, 0.4, 0.8, true); link(11, 12, 0.4, 0.8, true);
    this.active = true;
  }

  private restore(): void {
    for (const [o, pos, quat] of this.saved) {
      o.position.copy(pos);
      o.quaternion.copy(quat);
    }
    this.active = false;
  }

  private simulate(dt: number, arena: ArenaDefinition, props: PropRuntime[], pillars: ArenaPillarRuntime[]): void {
    const solids = [
      ...props.filter((o) => o.state === 'idle').map((o) => ({ x: o.x, z: o.z, r: o.radius * 0.85, h: o.height })),
      ...pillars.filter((o) => !o.destroyed).map((o) => ({ x: o.x, z: o.z, r: o.radius, h: 6 })),
    ];
    const steps = 3;
    const h = Math.min(dt, 1 / 30) / steps;
    const delta = new THREE.Vector3();
    for (let s = 0; s < steps; s++) {
      this.p.forEach((point, i) => {
        const v = delta.copy(point).sub(this.prev[i]).multiplyScalar(0.995);
        this.prev[i].copy(point);
        point.add(v);
        point.y -= 24 * h * h;
      });
      for (let n = 0; n < 6; n++) {
        for (const l of this.links) {
          delta.copy(this.p[l.b]).sub(this.p[l.a]);
          const d = delta.length();
          if (d < 0.0001 || (l.min && d >= l.len)) continue;
          delta.multiplyScalar(((d - l.len) / d) * 0.5 * l.stiff);
          this.p[l.a].add(delta);
          this.p[l.b].sub(delta);
        }
        this.p.forEach((point, i) => {
          const radius = RADII[i] * this.rig.baseScale;
          // Fuera de la arena sigue cayendo al vacío
          const inside = Math.hypot(point.x, point.z) <= arena.radius || !arena.ringOut;
          if (inside && point.y < radius) {
            point.y = radius;
            // Rebote corto y fricción contra el suelo
            const prev = this.prev[i];
            if (prev.y > point.y + 0.002) prev.y = point.y - (prev.y - point.y) * 0.25;
            prev.x += (point.x - prev.x) * 0.12;
            prev.z += (point.z - prev.z) * 0.12;
          }
          for (const o of solids) {
            if (point.y > o.h) continue;
            const dx = point.x - o.x;
            const dz = point.z - o.z;
            const d = Math.hypot(dx, dz);
            if (d < o.r + radius && d > 0.001) {
              point.x = o.x + (dx / d) * (o.r + radius);
              point.z = o.z + (dz / d) * (o.r + radius);
            }
          }
        });
      }
    }
  }

  /** Coloca un hueso en el mundo con la orientación dada */
  private place(bone: THREE.Object3D, quat: THREE.Quaternion, position?: THREE.Vector3): void {
    const parent = bone.parent!;
    parent.updateWorldMatrix(true, false);
    if (position) bone.position.copy(parent.worldToLocal(position.clone()));
    bone.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(quat));
    bone.updateWorldMatrix(false, false);
  }

  private basis(right: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion {
    const y = up.clone().normalize();
    const z = new THREE.Vector3().crossVectors(right, y).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  /** Gira un hueso que cuelga hacia abajo para que apunte de una partícula a otra */
  private aim(bone: THREE.Object3D, from: number, to: number): void {
    const parent = bone.parent!;
    parent.updateWorldMatrix(true, false);
    const dir = this.p[to].clone().sub(this.p[from]).normalize()
      .applyQuaternion(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    bone.quaternion.setFromUnitVectors(DOWN, dir);
    bone.updateWorldMatrix(false, false);
  }

  private pose(): void {
    const r = this.rig;
    const p = this.p;
    const hips = p[0].clone().add(p[1]).multiplyScalar(0.5);
    const shoulders = p[2].clone().add(p[3]).multiplyScalar(0.5);
    const up = shoulders.clone().sub(hips);
    r.bodyGroup.position.set(0, 0, 0);
    r.bodyGroup.quaternion.identity();
    r.bodyGroup.updateWorldMatrix(true, false);
    r.torso.quaternion.identity();
    const lower = this.basis(p[1].clone().sub(p[0]), up);
    // Las caderas están 0.06 por debajo del hueso de la pelvis
    this.place(r.pelvisBone, lower, hips.clone().addScaledVector(up.clone().normalize(), 0.06 * r.baseScale));
    r.torso.updateWorldMatrix(false, false);
    const upper = this.basis(p[3].clone().sub(p[2]), up);
    this.place(r.chestBone, upper);
    const neck = p[4].clone().sub(r.headGroup.getWorldPosition(new THREE.Vector3()));
    const tilt = new THREE.Quaternion().setFromUnitVectors(this.headOffset.clone().set(0, 1, 0).applyQuaternion(upper), neck.normalize());
    this.place(r.headGroup, tilt.multiply(upper));
    this.aim(r.leftArm, 2, 5); this.aim(r.leftElbow, 5, 7);
    this.aim(r.rightArm, 3, 6); this.aim(r.rightElbow, 6, 8);
    this.aim(r.leftLeg, 0, 9); this.aim(r.leftKnee, 9, 11);
    this.aim(r.rightLeg, 1, 10); this.aim(r.rightKnee, 10, 12);
  }

  update(f: FighterRuntime, dt: number, arena: ArenaDefinition, props: PropRuntime[], pillars: ArenaPillarRuntime[]): void {
    if (f.hp > 0) {
      if (this.active) this.restore();
      return;
    }
    if (!this.active) this.start(f);
    this.simulate(dt, arena, props, pillars);
    if (this.rig.cape) this.rig.cape.rotation.set(0.04, 0, 0); // la capa cae pegada a la espalda
    this.pose();
    const hips = this.p[0];
    this.rig.shadowMesh.position.set(0, 0, 0);
    this.rig.shadowMesh.parent?.worldToLocal(this.rig.shadowMesh.position.set(hips.x, 0.03, hips.z));
  }
}
