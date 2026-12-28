/** Piezas de modelado para los luchadores: anatomía, cara, manos, peinados y contorno anime. */
import * as THREE from 'three';

export function hashId(id: string): number {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function hand(skin: THREE.Material, glove: THREE.Material, side: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.07, 10), glove, 0, 0.045, 0));
  const palm = mesh(new THREE.SphereGeometry(0.078, 12, 10), skin, 0, -0.03, 0);
  palm.scale.set(0.95, 1.05, 0.85);
  g.add(palm);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CapsuleGeometry(0.019, 0.035, 3, 6), skin, -0.047 + i * 0.031, -0.085, 0.035));
  const thumb = mesh(new THREE.CapsuleGeometry(0.022, 0.04, 3, 6), skin, -side * 0.068, -0.035, 0.035);
  thumb.rotation.z = -side * 0.6;
  g.add(thumb);
  return g;
}

export function boot(mat: THREE.Material, trim: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const foot = mesh(new THREE.CapsuleGeometry(0.092, 0.15, 5, 10), mat, 0, -0.045, 0.065);
  foot.rotation.x = Math.PI / 2;
  foot.scale.set(1.08, 1, 0.82);
  g.add(foot, mesh(new THREE.CylinderGeometry(0.105, 0.096, 0.13, 12), mat, 0, 0.04, 0));
  const cuff = mesh(new THREE.TorusGeometry(0.104, 0.018, 8, 18), trim, 0, 0.105, 0);
  cuff.rotation.x = Math.PI / 2;
  g.add(cuff);
  return g;
}

/** Cabeza con mandíbula, orejas, nariz, cejas, ojos que brillan y boca. */
export function face(skin: THREE.Material, eye: THREE.Material, hair: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const skull = mesh(new THREE.SphereGeometry(0.19, 24, 18), skin, 0, 0.135, 0);
  skull.scale.set(0.94, 1.02, 0.96);
  const jaw = mesh(new THREE.SphereGeometry(0.135, 18, 12), skin, 0, 0.06, 0.035);
  jaw.scale.set(1, 0.85, 1);
  g.add(skull, jaw);
  const white = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const ink = new THREE.MeshBasicMaterial({ color: '#111014' });
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.038, 8, 8), skin, s * 0.178, 0.12, 0);
    ear.scale.set(0.5, 1, 0.8);
    const sclera = mesh(new THREE.SphereGeometry(0.037, 12, 8), white, s * 0.066, 0.132, 0.17);
    sclera.scale.set(1.15, 0.72, 0.4);
    const iris = mesh(new THREE.SphereGeometry(0.019, 10, 8), eye, s * 0.062, 0.131, 0.187);
    iris.scale.set(1, 1.05, 0.45);
    const brow = mesh(new THREE.BoxGeometry(0.085, 0.017, 0.025), hair, s * 0.068, 0.178, 0.175);
    brow.rotation.z = s * 0.26;
    g.add(ear, sclera, iris, brow);
  }
  const nose = mesh(new THREE.ConeGeometry(0.018, 0.05, 6), skin, 0, 0.095, 0.19);
  nose.rotation.x = 0.35;
  g.add(nose, mesh(new THREE.BoxGeometry(0.058, 0.009, 0.012), ink, 0, 0.04, 0.166));
  return g;
}

/** Peinados genéricos; cada personaje recibe uno según su id. */
export function hairStyle(mat: THREE.Material, style: number): THREE.Group {
  const g = new THREE.Group();
  const cap = mesh(new THREE.SphereGeometry(0.2, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), mat, 0, 0.148, -0.012);
  cap.rotation.x = -0.28;
  g.add(cap);
  // Mechón curvo: nace en la cabeza y apunta hacia `dir`
  const lock = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, r: number) => {
    const geo = new THREE.ConeGeometry(r, len, 7, 4);
    geo.translate(0, len / 2, 0);
    const m = mesh(geo, mat, x, y, z);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    g.add(m);
  };
  for (let i = -2; i <= 2; i++) lock(i * 0.062, 0.29, 0.11, i * 0.35, -0.55, 0.75, 0.12 - Math.abs(i) * 0.012, 0.042);
  if (style === 0) {
    // Puntas rebeldes
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      lock(Math.cos(a) * 0.11, 0.27, Math.sin(a) * 0.1 - 0.03, Math.cos(a), 0.9 + (i % 3) * 0.35, Math.sin(a) - 0.35, 0.2 + (i % 2) * 0.07, 0.07);
    }
  } else if (style === 1) {
    // Melena larga
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8 - 0.5) * 3.5;
      const x = Math.sin(a) * 0.16;
      const z = Math.cos(a) * 0.15 - 0.015;
      lock(x, 0.22, z, x * 0.5, -1, z * 0.4 - 0.08, 0.36 + (i % 2) * 0.09, 0.062);
    }
  } else if (style === 2) {
    // Cresta hacia atrás
    for (let i = 0; i < 5; i++) lock(0, 0.32 - i * 0.025, 0.08 - i * 0.065, 0, 0.9 - i * 0.2, -0.5 - i * 0.18, 0.21 + i * 0.015, 0.072);
  } else {
    // Coleta alta
    lock(0, 0.28, -0.13, 0, 0.5, -1, 0.17, 0.09);
    lock(0, 0.3, -0.2, 0, -1, -0.45, 0.46, 0.075);
    for (const s of [-1, 1]) lock(s * 0.165, 0.2, 0.08, s * 0.15, -1, 0.1, 0.22, 0.038);
  }
  return g;
}

/** Contorno negro estilo cel-shading en todas las mallas opacas. */
export function addOutlines(root: THREE.Object3D, thickness = 0.016): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color: '#08060c', side: THREE.BackSide, transparent: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position + normalize(normal) * ${thickness.toFixed(4)};`
    );
  };
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const first = Array.isArray(m.material) ? m.material[0] : m.material;
    if (m.isMesh && first instanceof THREE.MeshStandardMaterial && first.side === THREE.FrontSide) targets.push(m);
  });
  for (const m of targets) {
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      const skinned = m as THREE.SkinnedMesh;
      // Geometría propia sin grupos para pintar el contorno de una vez
      const geo = skinned.geometry.clone();
      geo.clearGroups();
      const line = new THREE.SkinnedMesh(geo, mat);
      line.bind(skinned.skeleton, skinned.bindMatrix);
      line.frustumCulled = false;
      skinned.add(line); // hijo: se oculta junto con la extremidad
    } else m.add(new THREE.Mesh(m.geometry, mat));
  }
  return mat;
}
