/** Malla con esqueleto generada por código: una piel continua que se dobla en las articulaciones. */
import * as THREE from 'three';

/** [altura, radio lateral, radio de profundidad] en el espacio de la articulación raíz */
export type Station = [number, number, number?];

export interface SkinSpec {
  joints: THREE.Object3D[];      // la primera es la raíz
  stations: Station[];           // de arriba abajo o de abajo arriba
  blends: number[];              // altura donde se pasa de la articulación i a la i+1
  soft?: number;                 // ancho de la zona que se dobla
  split: number;                 // altura donde cambia el material
  materials: [THREE.Material, THREE.Material];
}

const SIDES = 20;

export function buildSkin(spec: SkinSpec, parent: THREE.Object3D): THREE.SkinnedMesh {
  const { joints, stations, blends, soft = 0.09, split, materials } = spec;
  // Anillos cada ~2.5 cm para que el doblez sea suave
  const rings: Station[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const [a, b] = [stations[i], stations[i + 1]];
    const steps = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 0.025));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      rings.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] ?? a[1]) + ((b[2] ?? b[1]) - (a[2] ?? a[1])) * t]);
    }
  }
  rings.push(stations[stations.length - 1]);
  const down = rings[0][0] > rings[rings.length - 1][0];

  parent.updateWorldMatrix(true, true);
  const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), materials as unknown as THREE.Material);
  parent.add(mesh);
  mesh.updateWorldMatrix(true, false);
  const toMesh = mesh.matrixWorld.clone().invert().multiply(joints[0].matrixWorld);

  const pos: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const v = new THREE.Vector3();
  for (const [y, rx, rz = rx] of rings) {
    // Qué articulaciones mueven este anillo
    let a = 0;
    let w = 0;
    for (let j = 0; j < blends.length; j++) {
      const past = down ? blends[j] - y : y - blends[j];
      const t = THREE.MathUtils.smoothstep(past, -soft, soft);
      if (t > 0) { a = j; w = t; }
    }
    const b = Math.min(a + 1, joints.length - 1);
    for (let i = 0; i <= SIDES; i++) {
      const ang = (i / SIDES) * Math.PI * 2;
      v.set(Math.sin(ang) * rx, y, Math.cos(ang) * rz).applyMatrix4(toMesh);
      pos.push(v.x, v.y, v.z);
      skinIndex.push(a, b, 0, 0);
      skinWeight.push(1 - w, w, 0, 0);
    }
  }

  const geo = mesh.geometry;
  const faces: [number[], number[]] = [[], []];
  for (let r = 0; r < rings.length - 1; r++) {
    const midY = (rings[r][0] + rings[r + 1][0]) / 2;
    const group = (down ? midY > split : midY < split) ? 0 : 1;
    for (let i = 0; i < SIDES; i++) {
      const p = r * (SIDES + 1) + i;
      const q = p + SIDES + 1;
      // El orden mantiene las caras hacia fuera en ambos sentidos
      if (down) faces[group].push(p, q, p + 1, p + 1, q, q + 1);
      else faces[group].push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setIndex([...faces[0], ...faces[1]]);
  geo.addGroup(0, faces[0].length, 0);
  geo.addGroup(faces[0].length, faces[1].length, 1);
  geo.computeVertexNormals();

  mesh.bind(new THREE.Skeleton(joints as unknown as THREE.Bone[]), mesh.matrixWorld);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
