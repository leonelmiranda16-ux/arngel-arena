/**
 * Constructor de cuadrúpedos: esqueleto de animal, piel continua que se dobla con los huesos y animaciones con las patas
 * apoyadas de verdad. La piel sale de una sola superficie; cada punto reparte su peso entre los huesos cercanos.
 */
import * as THREE from 'three';

export type V3 = [number, number, number];
const rad = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const v3 = (a: V3) => new THREE.Vector3(...a);

// ---------- Esqueleto ----------
const TAIL = 8;
const MID: Array<[string, string | null, V3]> = [
  ['cadera', null, [0, 1.0, -0.56]], ['lomo_a', 'cadera', [0, 1.05, -0.32]], ['lomo_b', 'lomo_a', [0, 1.06, -0.08]], ['torax', 'lomo_b', [0, 1.04, 0.16]],
  ['cuello_a', 'torax', [0, 1.12, 0.46]], ['cuello_b', 'cuello_a', [0, 1.25, 0.63]], ['craneo', 'cuello_b', [0, 1.38, 0.79]], ['quijada', 'craneo', [0, 1.325, 0.85]],
  ['oreja_i', 'craneo', [0.085, 1.48, 0.77]], ['oreja_d', 'craneo', [-0.085, 1.48, 0.77]],
];
const tailAt = (i: number): V3 => { const t = i / (TAIL - 1); return [0, 1.03 - Math.sin(t * 2.5) * 0.3 + t * t * 0.1, -0.74 - t * 1.12]; };
const LEGS = { di: [1, 'torax'], dd: [-1, 'torax'], ti: [1, 'cadera'], td: [-1, 'cadera'] } as const;
export type Leg = keyof typeof LEGS;
const LEG_IDS = Object.keys(LEGS) as Leg[];
const FRONT: Array<[string, V3]> = [['escapula', [0.12, 1.12, 0.32]], ['brazo', [0.165, 0.84, 0.46]], ['antebrazo', [0.17, 0.6, 0.27]], ['muneca', [0.17, 0.25, 0.32]], ['garra', [0.175, 0.075, 0.37]]];
const HIND: Array<[string, V3]> = [['muslo', [0.13, 0.95, -0.6]], ['pierna', [0.175, 0.6, -0.4]], ['corvejon', [0.17, 0.35, -0.76]], ['pata', [0.175, 0.075, -0.64]]];
const chainOf = (l: Leg) => (l[0] === 'd' ? FRONT : HIND).map(([n, p]): [string, V3] => [`${n}_${l}`, [p[0] * LEGS[l][0], p[1], p[2]]]);

export function skeleton() {
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<string, THREE.Vector3>();
  const list: THREE.Bone[] = [];
  const add = (name: string, parent: string | null, at: V3) => { const b = new THREE.Bone(); b.name = name; rest.set(name, v3(at)); b.position.set(...at); if (parent) { b.position.sub(rest.get(parent)!); bones.get(parent)!.add(b); } bones.set(name, b); list.push(b); };
  for (const [n, p, a] of MID) add(n, p, a);
  for (let i = 0; i < TAIL; i++) add(`cola_${i + 1}`, i ? `cola_${i}` : 'cadera', tailAt(i));
  for (const l of LEG_IDS) chainOf(l).forEach(([n, a], i, c) => add(n, i ? c[i - 1][0] : LEGS[l][1], a));
  return { bones, rest, list };
}
export type Rig = ReturnType<typeof skeleton>;

// ---------- Piel ----------
export interface Blob { a: THREE.Vector3; b: THREE.Vector3; ra: number; rb: number; bone: string; k: number }
const pa = new THREE.Vector3(); const ba = new THREE.Vector3();
function near(p: THREE.Vector3, s: Blob): [number, number] {
  ba.subVectors(s.b, s.a); pa.subVectors(p, s.a);
  const h = clamp(pa.dot(ba) / Math.max(1e-6, ba.lengthSq()), 0, 1);
  const r = s.ra + (s.rb - s.ra) * h * h * (3 - 2 * h);
  return [pa.addScaledVector(ba, -h).length(), r];
}
function blobs(rig: Rig): Blob[] {
  const out: Blob[] = [];
  const at = (x: string | V3) => (typeof x === 'string' ? rig.rest.get(x)!.clone() : v3(x));
  const s = (bone: string, a: string | V3, b: string | V3, ra: number, rb: number, k = 0.07) => out.push({ bone, a: at(a), b: at(b), ra, rb, k });
  // Tronco: pecho hondo, cintura recogida
  s('cadera', [0, 0.99, -0.7], [0, 1.0, -0.42], 0.165, 0.175); s('lomo_a', [0, 1.01, -0.42], [0, 1.01, -0.18], 0.175, 0.16); s('lomo_b', [0, 1.01, -0.18], [0, 0.97, 0.08], 0.16, 0.215);
  s('torax', [0, 0.94, 0.08], [0, 0.95, 0.36], 0.225, 0.215); s('torax', [0, 1.13, 0.12], [0, 1.14, 0.38], 0.11, 0.13, 0.09);
  // Cuello grueso que nace del pecho, cabeza y hocico
  s('cuello_a', [0, 1.02, 0.4], 'cuello_b', 0.19, 0.145, 0.09); s('cuello_b', 'cuello_b', 'craneo', 0.145, 0.12, 0.06);
  s('craneo', [0, 1.41, 0.8], [0, 1.4, 0.9], 0.14, 0.118, 0.05); s('craneo', [0, 1.375, 0.93], [0, 1.345, 1.06], 0.086, 0.062, 0.05); for (const x of [1, -1]) s('craneo', [0.03 * x, 1.335, 1.03], [0.034 * x, 1.325, 1.075], 0.043, 0.034, 0.025);
  for (const x of [1, -1]) { s('craneo', [0.075 * x, 1.365, 0.86], [0.05 * x, 1.35, 0.98], 0.055, 0.035, 0.04); s('craneo', [0.05 * x, 1.455, 0.9], [0.038 * x, 1.42, 1.0], 0.032, 0.022, 0.03); const o = x > 0 ? 'oreja_i' : 'oreja_d'; s(o, [0.09 * x, 1.49, 0.79], [0.115 * x, 1.555, 0.775], 0.045, 0.032, 0.025); }
  s('quijada', [0, 1.305, 0.86], [0, 1.272, 1.03], 0.06, 0.04, 0.012);
  // Cola
  for (let i = 0; i < TAIL; i++) { const e: V3 = i < TAIL - 1 ? tailAt(i + 1) : [0, 0.98, -2.02]; s(`cola_${i + 1}`, tailAt(i), e, 0.058 + 0.022 * Math.sin((i / TAIL) * 3), 0.058 + 0.022 * Math.sin(((i + 1) / TAIL) * 3) - (i === TAIL - 1 ? 0.03 : 0), 0.08); }
  for (const l of LEG_IDS) {
    const x = LEGS[l][0];
    const c = chainOf(l).map(([n]) => n);
    if (l[0] === 'd') {
      s(c[0], [0.13 * x, 1.12, 0.26], [0.16 * x, 0.88, 0.42], 0.1, 0.125, 0.08); s(c[1], c[1], c[2], 0.118, 0.085, 0.06); s(c[1], [0.17 * x, 0.8, 0.32], [0.17 * x, 0.64, 0.25], 0.09, 0.055, 0.05);
      s(c[2], c[2], c[3], 0.077, 0.047, 0.04); s(c[2], [0.185 * x, 0.57, 0.32], [0.18 * x, 0.4, 0.33], 0.05, 0.034, 0.03); s(c[3], c[3], c[4], 0.049, 0.047, 0.03);
    } else {
      s(c[0], [0.12 * x, 0.94, -0.6], [0.165 * x, 0.66, -0.44], 0.165, 0.1, 0.08); s(c[0], [0.14 * x, 0.88, -0.68], [0.17 * x, 0.62, -0.55], 0.12, 0.065, 0.07);
      s(c[1], c[1], c[2], 0.092, 0.043, 0.05); s(c[1], [0.175 * x, 0.55, -0.53], [0.172 * x, 0.42, -0.7], 0.06, 0.03, 0.04); s(c[2], c[2], c[3], 0.045, 0.043, 0.025);
    }
    const paw = c[c.length - 1];
    const o = rig.rest.get(paw)!;
    s(paw, [o.x, 0.062, o.z - 0.01], [o.x, 0.055, o.z + 0.07], 0.068, 0.064, 0.03);
    for (const d of [-1, 0, 1]) s(paw, [o.x + d * 0.033, 0.05, o.z + 0.07], [o.x + d * 0.045, 0.034, o.z + 0.135 - Math.abs(d) * 0.012], 0.034, 0.025, 0.014);
  }
  return out;
}

/** Distancia a la piel: negativa adentro. */
export function surface(rig: Rig): (q: THREE.Vector3) => number {
  const parts = blobs(rig);
  return (q) => {
    let d = 10;
    for (const s of parts) { const [dist, r] = near(q, s); const e = dist - r; if (e > d + s.k) continue; const h = Math.max(0, s.k - Math.abs(d - e)) / s.k; d = Math.min(d, e) - h * h * s.k * 0.25; }
    return d;
  };
}
/** Cinta fina pegada a la piel a lo largo de unos puntos: grietas, vetas o tatuajes que se estiran con ella. */
export function vein(rig: Rig, skin: Skin, path: V3[], width: number): THREE.BufferGeometry {
  const f = surface(rig);
  const slope = (p: THREE.Vector3) => { const e = 0.006; const g = new THREE.Vector3(); for (const a of ['x', 'y', 'z'] as const) { const q = p.clone(); q[a] += e; g[a] = f(q); q[a] -= e * 2; g[a] -= f(q); } return g.normalize(); };
  const lay = (p: THREE.Vector3) => { let n = slope(p); for (let i = 0; i < 8; i++) { p.addScaledVector(n, 0.0035 - f(p)); n = slope(p); } return n; };
  const pts: THREE.Vector3[] = [];
  for (let i = 1; i < path.length; i++) { const [a, b] = [v3(path[i - 1]), v3(path[i])]; const k = Math.max(2, Math.ceil(a.distanceTo(b) / 0.012)); for (let j = i > 1 ? 1 : 0; j <= k; j++) pts.push(a.clone().lerp(b, j / k)); }
  const norm = pts.map(lay);
  const [pos, nor, si, sw, index]: number[][] = [[], [], [], [], []];
  pts.forEach((p, i) => {
    const dir = (pts[i + 1] ?? p).clone().sub(pts[i - 1] ?? p).normalize();
    const w = width * Math.sin(Math.PI * clamp(0.06 + (i / (pts.length - 1)) * 0.88, 0, 1)) ** 0.6 * (0.8 + 0.4 * Math.abs(Math.sin(i * 0.9)));
    const side = new THREE.Vector3().crossVectors(norm[i], dir).normalize();
    for (const s of [-1, 1]) { const q = p.clone().addScaledVector(side, s * w); const n = lay(q); const k = stick(skin, q); pos.push(...q.toArray()); nor.push(...n.toArray()); si.push(...k.si); sw.push(...k.sw); }
    if (i) { const o = i * 2; index.push(o - 2, o, o - 1, o - 1, o, o + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g.toNonIndexed();
}

export interface Skin { pos: Float32Array; normal: Float32Array; index: number[]; si: Uint16Array; sw: Float32Array }
export function grow(rig: Pick<Rig, 'list'>, cell = 0.021, parts = blobs(rig as Rig), lo: V3 = [-0.42, -0.04, -2.14], size: V3 = [0.84, 1.72, 3.5]): Skin {
  const p = new THREE.Vector3();
  const field = (q: THREE.Vector3): number => {
    let d = 10;
    for (const s of parts) { const [dist, r] = near(q, s); const e = dist - r; if (e > d + s.k) continue; const h = Math.max(0, s.k - Math.abs(d - e)) / s.k; d = Math.min(d, e) - h * h * s.k * 0.25; }
    return d;
  };
  const n = size.map((x) => Math.ceil(x / cell) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const f = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[at(i, j, k)] = field(p.set(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell));
  // Un punto por cada celda que cruza la superficie, y un cuadro por cada arista
  const id = new Int32Array(f.length).fill(-1);
  const pts: number[] = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0; const sum = [0, 0, 0];
    const val = (m: number) => f[at(i + (m & 1), j + ((m >> 1) & 1), k + ((m >> 2) & 1))];
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a) continue; const [va, vb] = [val(a), val(b)]; if (va < 0 === vb < 0) continue; const t = va / (va - vb); c++; for (let ax = 0; ax < 3; ax++) { const ca = (a >> ax) & 1; const cb = (b >> ax) & 1; sum[ax] += ca + (cb - ca) * t; } }
    if (!c) continue;
    id[at(i, j, k)] = pts.length / 3;
    pts.push(lo[0] + (i + sum[0] / c) * cell, lo[1] + (j + sum[1] / c) * cell, lo[2] + (k + sum[2] / c) * cell);
  }
  const index: number[] = [];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let ax = 0; ax < 3; ax++) {
    const [a, b] = [f[at(i, j, k)], f[at(i + +(ax === 0), j + +(ax === 1), k + +(ax === 2))]];
    if (a < 0 === b < 0) continue;
    const [u, w] = [(ax + 1) % 3, (ax + 2) % 3];
    const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const c = [i, j, k]; c[u] -= x; c[w] -= y; return id[at(c[0], c[1], c[2])]; });
    if (a < 0) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const count = pts.length / 3;
  const pos = new Float32Array(pts); const normal = new Float32Array(pts.length);
  const e = 0.008; const g = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    g.set(field(p.set(x + e, y, z)) - field(p.set(x - e, y, z)), field(p.set(x, y + e, z)) - field(p.set(x, y - e, z)), field(p.set(x, y, z + e)) - field(p.set(x, y, z - e))).normalize();
    normal.set([g.x, g.y, g.z], i * 3);
  }
  // Pesos: primero por cercanía, después se difuminan sobre la piel para que doble suave
  const names = rig.list.map((b) => b.name);
  let w = new Float32Array(count * names.length);
  for (let i = 0; i < count; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    let total = 0;
    for (const s of parts) { const [d, r] = near(p, s); const v = Math.max(0, 1.7 - d / r) ** 5; if (v > 0) { w[i * names.length + names.indexOf(s.bone)] += v; total += v; } }
    if (total) for (let b = 0; b < names.length; b++) w[i * names.length + b] /= total; else w[i * names.length] = 1;
  }
  const link: Array<Set<number>> = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { link[index[i + a]].add(index[i + b]); link[index[i + b]].add(index[i + a]); }
  for (let r = 0; r < 5; r++) {
    const next = new Float32Array(w.length);
    for (let i = 0; i < count; i++) { const l = [...link[i]]; for (let b = 0; b < names.length; b++) { let s = w[i * names.length + b]; for (const o of l) s += w[o * names.length + b]; next[i * names.length + b] = s / (l.length + 1); } }
    w = next;
  }
  const si = new Uint16Array(count * 4); const sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const top = names.map((_, b): [number, number] => [b, w[i * names.length + b]]).sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[1], 0);
    top.forEach(([b, v], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = v / sum; });
  }
  return { pos, normal, index, si, sw };
}

/** Reparte los triángulos en materiales: `pick` recibe el centro y la normal de cada uno. */
export function split(skin: Skin, mats: Record<string, THREE.Material>, pick: (p: THREE.Vector3, n: THREE.Vector3) => string, skeletonOf: THREE.Skeleton): THREE.SkinnedMesh[] {
  const groups: Record<string, number[]> = {};
  const [c, n] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < skin.index.length; i += 3) {
    c.set(0, 0, 0); n.set(0, 0, 0);
    for (let j = 0; j < 3; j++) { const v = skin.index[i + j] * 3; c.x += skin.pos[v] / 3; c.y += skin.pos[v + 1] / 3; c.z += skin.pos[v + 2] / 3; n.x += skin.normal[v]; n.y += skin.normal[v + 1]; n.z += skin.normal[v + 2]; }
    (groups[pick(c, n.normalize())] ??= []).push(skin.index[i], skin.index[i + 1], skin.index[i + 2]);
  }
  return Object.entries(groups).map(([name, idx]) => {
    const map = new Map<number, number>();
    const [p, nn, si, sw]: number[][] = [[], [], [], []];
    const index = idx.map((o) => { let k = map.get(o); if (k === undefined) { k = map.size; map.set(o, k); p.push(...skin.pos.subarray(o * 3, o * 3 + 3)); nn.push(...skin.normal.subarray(o * 3, o * 3 + 3)); si.push(...skin.si.subarray(o * 4, o * 4 + 4)); sw.push(...skin.sw.subarray(o * 4, o * 4 + 4)); } return k; });
    const g = new THREE.BufferGeometry();
    g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, mats[name]);
    m.name = name;
    m.bind(skeletonOf, new THREE.Matrix4());
    return m;
  });
}
/** Peso de la piel en el punto más cercano: así un cuerno o una espina se mueve con ella. */
export function stick(skin: Skin, at: THREE.Vector3): { si: number[]; sw: number[] } {
  let best = 0; let d = 9;
  for (let i = 0; i < skin.pos.length / 3; i++) { const e = (skin.pos[i * 3] - at.x) ** 2 + (skin.pos[i * 3 + 1] - at.y) ** 2 + (skin.pos[i * 3 + 2] - at.z) ** 2; if (e < d) { d = e; best = i; } }
  return { si: [...skin.si.subarray(best * 4, best * 4 + 4)], sw: [...skin.sw.subarray(best * 4, best * 4 + 4)] };
}

// ---------- Movimiento ----------
export interface Pose {
  /** Desplazamiento del cuerpo en metros y giros por hueso en grados. */
  body?: V3;
  turn?: Record<string, V3>;
  /** Pisada de cada pata respecto de su sitio; `bend` es cuánto se dobla la garra. */
  feet?: Partial<Record<Leg, { at: V3; bend?: number }>>;
  /** 0 = las patas pisan el suelo; 1 = acompañan al cuerpo (salto, caída). */
  loose?: number;
}
const X = new THREE.Vector3(1, 0, 0);

/** Coloca el esqueleto: columna por giros, patas por el lugar que pisan. */
function place(rig: Rig, pose: Pose): void {
  const { bones, rest } = rig;
  for (const b of rig.list) b.quaternion.identity();
  const root = bones.get('cadera')!;
  root.position.copy(rest.get('cadera')!);
  if (pose.body) root.position.add(v3(pose.body));
  for (const [n, r] of Object.entries(pose.turn ?? {})) bones.get(n)!.quaternion.setFromEuler(new THREE.Euler(r[0] * rad, r[1] * rad, r[2] * rad, 'YXZ'));
  root.updateMatrixWorld(true);
  const world = (n: string) => bones.get(n)!.getWorldPosition(new THREE.Vector3());
  /** Gira el hueso para que apunte de `from` a `to` como apuntaba en reposo. */
  const aim = (name: string, child: string, to: THREE.Vector3, up: THREE.Quaternion) => {
    const b = bones.get(name)!;
    const dir = rest.get(child)!.clone().sub(rest.get(name)!).normalize().applyQuaternion(up);
    const want = to.clone().sub(world(name)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(dir, want).multiply(up);
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    b.updateMatrixWorld(true);
    return q;
  };
  for (const l of LEG_IDS) {
    const c = chainOf(l).map(([n]) => n);
    const step = pose.feet?.[l];
    const paw = c[c.length - 1];
    const home = rest.get(paw)!.clone();
    const holdQ = bones.get(LEGS[l][1])!.getWorldQuaternion(new THREE.Quaternion());
    const base = bones.get(LEGS[l][1])!;
    const local = home.clone().sub(rest.get(LEGS[l][1])!);
    const target = home.clone().lerp(base.localToWorld(local.clone()), pose.loose ?? 0);
    const spin = new THREE.Quaternion().slerp(holdQ, pose.loose ?? 0);
    if (step) target.add(v3(step.at).applyQuaternion(spin));
    // Sostén de la garra: talón arriba cuando se despega
    const bend = (step?.bend ?? 0) * rad;
    const palm = new THREE.Quaternion().setFromAxisAngle(X, bend).premultiply(spin);
    const joint = c.length === 5 ? c.slice(1) : c; // adelante el omóplato va aparte
    if (c.length === 5) {
      const reachZ = target.z - (world(c[0]).z + (home.z - rest.get(c[0])!.z));
      const lift = clamp(target.y - home.y, 0, 0.6);
      const b = bones.get(c[0])!;
      b.quaternion.setFromAxisAngle(X, clamp(-reachZ * 0.55 - lift * 0.3, -0.5, 0.5));
      b.updateMatrixWorld(true);
    }
    const [hip, knee, ankle] = joint;
    const shin = rest.get(paw)!.clone().sub(rest.get(ankle)!);
    let wrist = target.clone().sub(shin.clone().applyQuaternion(palm));
    const [L1, L2] = [rest.get(knee)!.distanceTo(rest.get(hip)!), rest.get(ankle)!.distanceTo(rest.get(knee)!)];
    const from = world(hip);
    const line = wrist.clone().sub(from);
    // Casi estirada, la pata frena de a poco: si llegara de golpe al tope, la rodilla daría un tirón
    const full = (L1 + L2) * 0.985; const ease = full * 0.12;
    const far = line.length();
    const D = Math.max(Math.abs(L1 - L2) + 0.06, far > full - ease ? full - ease * Math.exp(-(far - full + ease) / ease) : far);
    line.normalize();
    wrist = from.clone().addScaledVector(line, D);
    // El codo apunta atrás; la rodilla, adelante
    const calm = rest.get(ankle)!.clone().sub(rest.get(hip)!).normalize().applyQuaternion(holdQ);
    const pole = new THREE.Vector3(0, 0, l[0] === 'd' ? -1 : 1).applyQuaternion(holdQ).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(calm, line));
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const A = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const elbow = from.clone().addScaledVector(line, Math.cos(A) * L1).addScaledVector(pole, Math.sin(A) * L1);
    const up = holdQ.clone();
    aim(hip, knee, elbow, up); aim(knee, ankle, wrist, up); aim(ankle, paw, target, up);
    const b = bones.get(paw)!;
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(palm));
    b.updateMatrixWorld(true);
  }
}

export function bake(rig: Rig, name: string, seconds: number, pose: (t: number) => Pose): THREE.AnimationClip {
  const steps = Math.max(10, Math.round(seconds * 30));
  const times = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * seconds);
  const rot = rig.list.map((): number[] => []);
  const move: number[] = [];
  const last = rig.list.map(() => new THREE.Quaternion());
  for (const t of times) {
    place(rig, pose(t / seconds));
    move.push(...rig.list[0].position.toArray());
    rig.list.forEach((b, i) => { if (last[i].dot(b.quaternion) < 0) b.quaternion.set(-b.quaternion.x, -b.quaternion.y, -b.quaternion.z, -b.quaternion.w); last[i].copy(b.quaternion); rot[i].push(...b.quaternion.toArray()); });
  }
  // Una pasada suave sobre las patas: les quita la dureza sin mover la pisada
  const [a, b, c] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  rig.list.forEach((bone, i) => {
    if (!/_(di|dd|ti|td)$/.test(bone.name)) return;
    for (let pass = 0; pass < 2; pass++) { const src = rot[i].slice(); for (let k = 1; k < times.length - 1; k++) { a.fromArray(src, (k - 1) * 4).slerp(c.fromArray(src, (k + 1) * 4), 0.5); b.fromArray(src, k * 4).slerp(a, 0.5).toArray(rot[i], k * 4); } }
  });
  place(rig, {});
  for (const b of rig.list) b.quaternion.identity();
  rig.list[0].updateMatrixWorld(true);
  return new THREE.AnimationClip(name, seconds, [...rig.list.map((b, i) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, rot[i])), new THREE.VectorKeyframeTrack('cadera.position', times, move)]);
}

// ---------- Ayudas para escribir animaciones ----------
export const sin = (t: number, k = 1, o = 0) => Math.sin((t * k + o) * Math.PI * 2);
/** Curva suave por puntos [momento, valor]. */
export const curve = (t: number, ...pts: Array<[number, number]>): number => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) {
    const [p0, p1, p2, p3] = [pts[i - 2] ?? pts[i - 1], pts[i - 1], pts[i], pts[i + 1] ?? pts[i]];
    const h = p2[0] - p1[0]; const u = (t - p1[0]) / h;
    const slope = (a: [number, number], b: [number, number], c: [number, number]) => ((b[1] - a[1]) * (c[1] - b[1]) <= 0 ? 0 : (c[1] - a[1]) / Math.max(1e-4, c[0] - a[0]));
    const [m1, m2] = [slope(p0, p1, p2) * h, slope(p1, p2, p3) * h];
    const [u2, u3] = [u * u, u * u * u];
    return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
  }
  return pts[pts.length - 1][1];
};
/** Cola con peso: cada tramo llega un poco después que el anterior. */
export const tail = (f: (delay: number, i: number) => V3): Record<string, V3> => Object.fromEntries(Array.from({ length: TAIL }, (_, i) => [`cola_${i + 1}`, f(i * 0.07, i)]));
/** Paso: apoyada retrocede a velocidad pareja, y en el aire vuelve adelante. */
export function stride(phase: number, duty: number, length: number, lift: number): { at: V3; bend: number } {
  const p = ((phase % 1) + 1) % 1;
  if (p < duty) { const u = p / duty; return { at: [0, 0, length * (0.5 - u)], bend: curve(u, [0, -8], [0.2, 0], [0.7, 0], [1, 30]) }; }
  const u = (p - duty) / (1 - duty);
  return { at: [0, lift * Math.sin(Math.PI * u ** 0.8), length * curve(u, [0, -0.5], [0.12, -0.56], [0.85, 0.56], [1, 0.5])], bend: curve(u, [0, 30], [0.35, 75], [0.75, 20], [1, -8]) };
}
