import * as THREE from 'three';
import type { PropKind, PropRuntime } from '../core/Props';
import type { FighterRuntime } from '../types/schema';

const BODY: Record<PropKind, string[]> = {
  building: ['#8b95a7', '#a78b7a', '#6f8796'],
  house: ['#d9b48f', '#c9d1c0', '#b8a1c4'],
  car: ['#dc2626', '#2563eb', '#eab308'],
  rock: ['#78716c', '#6b7280', '#857a6b'],
  tree: ['#3f7d3a', '#2f6b4f', '#5b8c2a'],
  crate: ['#a16207', '#92580e', '#b7791f'],
};

interface Visual { intact: THREE.Group; rubble: THREE.Group; mats: THREE.MeshStandardMaterial[] }

export class PropRenderer {
  private visuals = new Map<number, Visual>();
  private box = new THREE.BoxGeometry(1, 1, 1);
  private cone = new THREE.ConeGeometry(1, 1, 8);
  private ball = new THREE.DodecahedronGeometry(1, 0);
  private cyl = new THREE.CylinderGeometry(1, 1, 1, 10);

  constructor(private scene: THREE.Scene) {}

  private build(p: PropRuntime): Visual {
    const intact = new THREE.Group();
    const rubble = new THREE.Group();
    const mats: THREE.MeshStandardMaterial[] = [];
    const mat = (color: string, glow = 0) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: color, emissiveIntensity: glow, transparent: true });
      mats.push(m);
      return m;
    };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y, z);
      mesh.rotation.set(0, ry, rz);
      mesh.castShadow = mesh.receiveShadow = true;
      intact.add(mesh);
    };
    const body = mat(BODY[p.kind][p.id % 3]);
    const dark = mat('#1f2430');
    if (p.kind === 'building') {
      add(this.box, body, 3.2, 7.2, 3.2, 0, 3.6);
      add(this.box, dark, 3.5, 0.3, 3.5, 0, 7.35);
      const glass = mat('#fde68a', 0.45);
      for (let floor = 0; floor < 4; floor++) {
        add(this.box, glass, 3.24, 0.7, 0.55, 0, 1.3 + floor * 1.6, -0.75);
        add(this.box, glass, 3.24, 0.7, 0.55, 0, 1.3 + floor * 1.6, 0.75);
        add(this.box, glass, 0.55, 0.7, 3.24, -0.75, 1.3 + floor * 1.6, 0);
        add(this.box, glass, 0.55, 0.7, 3.24, 0.75, 1.3 + floor * 1.6, 0);
      }
    } else if (p.kind === 'house') {
      add(this.box, body, 2.5, 2, 2.3, 0, 1);
      add(this.cone, mat('#8c2f23'), 2.1, 1.5, 2.1, 0, 2.75, 0, Math.PI / 4);
      add(this.box, dark, 0.6, 1.1, 0.1, 0, 0.55, 1.17);
    } else if (p.kind === 'car') {
      add(this.box, body, 2.6, 0.6, 1.3, 0, 0.65);
      add(this.box, mat('#9fd3ff', 0.15), 1.3, 0.55, 1.2, -0.15, 1.2);
      for (const x of [-0.85, 0.85]) for (const z of [-0.65, 0.65]) {
        const wheel = new THREE.Mesh(this.cyl, dark);
        wheel.scale.set(0.34, 0.25, 0.34);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, 0.34, z);
        intact.add(wheel);
      }
    } else if (p.kind === 'rock') {
      add(this.ball, body, 1.25, 1.05, 1.1, 0, 0.85);
      add(this.ball, body, 0.6, 0.55, 0.65, 0.8, 0.4, 0.4, 1);
    } else if (p.kind === 'tree') {
      add(this.cyl, mat('#6b4423'), 0.28, 2, 0.28, 0, 1);
      add(this.cone, body, 1.35, 2.2, 1.35, 0, 2.6);
      add(this.cone, body, 1, 1.8, 1, 0, 3.7);
    } else {
      add(this.box, body, 1.2, 1.2, 1.2, 0, 0.6);
      add(this.box, dark, 1.26, 0.14, 1.26, 0, 0.6);
    }
    for (let i = 0; i < 9; i++) {
      const chunk = new THREE.Mesh(this.ball, i % 3 === 0 ? dark : body);
      const a = i * 2.4;
      const r = (p.radius * (i + 1)) / 9;
      chunk.scale.setScalar(p.radius * (0.14 + (i % 4) * 0.05));
      chunk.position.set(Math.cos(a) * r, chunk.scale.y * 0.5, Math.sin(a) * r);
      chunk.rotation.set(a, a * 2, a);
      rubble.add(chunk);
    }
    this.scene.add(intact, rubble);
    return { intact, rubble, mats };
  }

  sync(props: PropRuntime[], fighters: FighterRuntime[], camera: THREE.Vector3): void {
    for (const p of props) {
      let v = this.visuals.get(p.id);
      if (!v) this.visuals.set(p.id, (v = this.build(p)));
      v.intact.visible = p.state !== 'destroyed';
      v.rubble.visible = p.state === 'destroyed';
      v.intact.position.set(p.x, p.y, p.z);
      v.intact.rotation.set(p.state === 'thrown' ? p.rotation : 0, p.state === 'thrown' ? 0 : p.rotation, 0);
      v.rubble.position.set(p.x, 0, p.z);
      // Se vuelve transparente si tapa a algún luchador
      const nearCamera = Math.hypot(p.x - camera.x, p.z - camera.z) < p.radius + 8 && p.height > camera.y - 8;
      const blocks = p.state === 'idle' && (nearCamera || fighters.some((f) => {
        const dx = f.x - camera.x;
        const dz = f.z - camera.z;
        const t = ((p.x - camera.x) * dx + (p.z - camera.z) * dz) / Math.max(0.01, dx * dx + dz * dz);
        if (t <= 0 || t >= 0.96) return false;
        const sightY = camera.y + (f.y + 1 - camera.y) * t;
        return sightY < p.height && Math.hypot(camera.x + dx * t - p.x, camera.z + dz * t - p.z) < p.radius + 0.6;
      }));
      for (const m of v.mats) {
        m.opacity += ((blocks ? 0.2 : 1) - m.opacity) * 0.15;
        m.depthWrite = m.opacity > 0.85;
      }
    }
  }

  dispose(): void {
    for (const v of this.visuals.values()) {
      this.scene.remove(v.intact, v.rubble);
      v.mats.forEach((m) => m.dispose());
    }
    this.visuals.clear();
    this.box.dispose();
    this.cone.dispose();
    this.ball.dispose();
    this.cyl.dispose();
  }
}
