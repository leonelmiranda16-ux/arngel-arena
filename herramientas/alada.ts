/** Criatura alada: esqueleto de ave-dragón, piel continua, plumas repartidas por el ala y aleteo con peso. */
import * as THREE from 'three';
import { curve, sin, type Blob, type V3 } from './bestia';

const rad = Math.PI / 180;
const v3 = (a: V3) => new THREE.Vector3(...a);
export const COLA = 8;
const colaAt = (i: number): V3 => { const t = i / (COLA - 1); return [0, 1.06 - t * 0.42 + t * t * 0.16, -0.56 - t * 1.25]; };
const MID: Array<[string, string | null, V3]> = [
  ['cadera', null, [0, 1.15, -0.35]], ['lomo_a', 'cadera', [0, 1.28, -0.12]], ['torax', 'lomo_a', [0, 1.42, 0.12]],
  ['cuello_a', 'torax', [0, 1.57, 0.34]], ['cuello_b', 'cuello_a', [0, 1.75, 0.45]], ['cuello_c', 'cuello_b', [0, 1.93, 0.5]], ['craneo', 'cuello_c', [0, 2.07, 0.57]], ['quijada', 'craneo', [0, 2.03, 0.66]],
];
const LEG: Array<[string, V3]> = [['muslo', [0.13, 1.08, -0.3]], ['pierna', [0.17, 0.78, -0.1]], ['cana', [0.17, 0.42, -0.3]], ['garra', [0.17, 0.13, -0.18]]];
export const ALA: Array<[string, V3]> = [['ala_a', [0.16, 1.52, 0.1]], ['ala_b', [0.62, 1.64, -0.04]], ['ala_c', [1.14, 1.74, 0.1]], ['ala_d', [1.72, 1.68, -0.04]]];
const TIP: V3 = [2.2, 1.55, -0.28];
export const LADOS = [['i', 1], ['d', -1]] as const;

export function esqueleto() {
  const bones = new Map<string, THREE.Bone>(); const rest = new Map<string, THREE.Vector3>(); const list: THREE.Bone[] = [];
  const add = (name: string, parent: string | null, at: V3) => { const b = new THREE.Bone(); b.name = name; rest.set(name, v3(at)); b.position.set(...at); if (parent) { b.position.sub(rest.get(parent)!); bones.get(parent)!.add(b); } bones.set(name, b); list.push(b); };
  for (const [n, p, a] of MID) add(n, p, a);
  for (let i = 0; i < COLA; i++) add(`cola_${i + 1}`, i ? `cola_${i}` : 'cadera', colaAt(i));
  for (const [l, x] of LADOS) {
    LEG.forEach(([n, a], i) => add(`${n}_${l}`, i ? `${LEG[i - 1][0]}_${l}` : 'cadera', [a[0] * x, a[1], a[2]]));
    ALA.forEach(([n, a], i) => add(`${n}_${l}`, i ? `${ALA[i - 1][0]}_${l}` : 'torax', [a[0] * x, a[1], a[2]]));
  }
  return { bones, rest, list };
}
export type Esqueleto = ReturnType<typeof esqueleto>;

export function carne(): Blob[] {
  const out: Blob[] = [];
  const s = (bone: string, a: V3, b: V3, ra: number, rb: number, k = 0.07) => out.push({ bone, a: v3(a), b: v3(b), ra, rb, k });
  s('cadera', [0, 1.1, -0.52], [0, 1.2, -0.22], 0.12, 0.17); s('lomo_a', [0, 1.2, -0.22], [0, 1.32, 0], 0.17, 0.2); s('torax', [0, 1.3, 0], [0, 1.42, 0.22], 0.215, 0.205); s('torax', [0, 1.22, 0.1], [0, 1.36, 0.3], 0.14, 0.13);
  s('cuello_a', [0, 1.5, 0.27], [0, 1.72, 0.44], 0.15, 0.075, 0.09); s('cuello_b', [0, 1.74, 0.45], [0, 1.92, 0.5], 0.07, 0.055, 0.05); s('cuello_c', [0, 1.92, 0.5], [0, 2.06, 0.56], 0.055, 0.07, 0.05);
  s('craneo', [0, 2.09, 0.57], [0, 2.085, 0.68], 0.105, 0.078, 0.05); s('craneo', [0, 2.07, 0.7], [0, 2.05, 0.78], 0.06, 0.045, 0.04);
  for (const x of [1, -1]) s('craneo', [0.055 * x, 2.13, 0.62], [0.045 * x, 2.115, 0.72], 0.034, 0.022, 0.03);
  s('quijada', [0, 2.01, 0.63], [0, 2.0, 0.76], 0.045, 0.03, 0.02);
  for (let i = 0; i < COLA; i++) { const e: V3 = i < COLA - 1 ? colaAt(i + 1) : [0, 0.79, -1.92]; s(`cola_${i + 1}`, colaAt(i), e, 0.095 * (1 - i / COLA) + 0.02, 0.095 * (1 - (i + 1) / COLA) + 0.02, 0.05); }
  for (const [l, x] of LADOS) {
    const at = (a: V3): V3 => [a[0] * x, a[1], a[2]];
    s(`muslo_${l}`, at([0.12, 1.06, -0.3]), at([0.165, 0.82, -0.13]), 0.125, 0.075, 0.08); s(`pierna_${l}`, at(LEG[1][1]), at(LEG[2][1]), 0.068, 0.034, 0.04); s(`cana_${l}`, at(LEG[2][1]), at(LEG[3][1]), 0.034, 0.032, 0.02);
    for (const [dx, dz] of [[-0.06, 0.1], [0, 0.13], [0.06, 0.1], [0, -0.09]]) s(`garra_${l}`, at([0.17, 0.12, -0.18]), at([0.17 + dx, 0.07, -0.18 + dz]), 0.032, 0.022, 0.02);
    const p = [...ALA.map(([, a]) => a), TIP];
    [[0.085, 0.06], [0.056, 0.042], [0.042, 0.03], [0.03, 0.014]].forEach(([ra, rb], i) => s(`${ALA[i][0]}_${l}`, at(p[i]), at(p[i + 1]), ra, rb, i ? 0.03 : 0.08));
  }
  return out;
}

/** Pluma: hoja larga y curva, con la punta aparte para darle otro color. */
export interface Pluma { geo: THREE.BufferGeometry; tip: boolean }
function hoja(root: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, len: number, width: number, droop: number, from: number, to: number): THREE.BufferGeometry {
  const side = new THREE.Vector3().crossVectors(up, dir).normalize();
  const n = 7; const pos: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = from + (to - from) * (i / n);
    const w = width * Math.sin(Math.PI * Math.min(1, 0.14 + u * 0.86)) ** 0.55;
    const c = root.clone().addScaledVector(dir, u * len).addScaledVector(up, -droop * u * u * len);
    for (const [k, h] of [[-1, 0], [0, 0.012], [1, 0]]) pos.push(...c.clone().addScaledVector(side, k * w * 0.5).addScaledVector(up, h).toArray());
    if (i) { const o = i * 3; for (const j of [0, 1]) idx.push(o + j - 3, o + j - 2, o + j, o + j - 2, o + j + 1, o + j); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g.toNonIndexed();
}
const mixV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
type Pieza = 'remera' | 'punta' | 'cubierta' | 'gorguera';
/** Todo el plumaje: cada pluma sale con los pesos de los dos huesos entre los que nace. */
export function plumaje(names: string[]): Record<Pieza, THREE.BufferGeometry[]> {
  const out: Record<Pieza, THREE.BufferGeometry[]> = { remera: [], punta: [], cubierta: [], gorguera: [] };
  const bind = (g: THREE.BufferGeometry, w: Array<[string, number]>) => {
    const n = g.attributes.position.count; const si: number[] = []; const sw: number[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { si.push(w[j] ? names.indexOf(w[j][0]) : 0); sw.push(w[j]?.[1] ?? 0); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return g;
  };
  const feather = (kind: 'remera' | 'cubierta' | 'gorguera', root: V3, dir: V3, len: number, width: number, droop: number, w: Array<[string, number]>, up: V3 = [0, 1, 0]) => {
    const d = v3(dir).normalize(); const u = v3(up).addScaledVector(d, -v3(up).dot(d)).normalize();
    const cut = kind === 'remera' ? 0.72 : 1;
    out[kind].push(bind(hoja(v3(root), d, u, len, width, droop, 0, cut), w));
    if (cut < 1) out.punta.push(bind(hoja(v3(root), d, u, len, width, droop, cut, 1), w));
  };
  const path = [...ALA.map(([, a]) => a), TIP];
  for (const [l, x] of LADOS) {
    const spot = (u: number): { at: V3; w: Array<[string, number]> } => {
      const s = Math.min(3.999, u * 4); const i = Math.floor(s); const f = s - i;
      const at = mixV(path[i], path[i + 1], f);
      const w: Array<[string, number]> = f > 0.72 && i < 3 ? [[`${ALA[i][0]}_${l}`, 1 - (f - 0.72) * 1.8], [`${ALA[i + 1][0]}_${l}`, (f - 0.72) * 1.8]] : f < 0.28 && i > 0 ? [[`${ALA[i][0]}_${l}`, 1 - (0.28 - f) * 1.8], [`${ALA[i - 1][0]}_${l}`, (0.28 - f) * 1.8]] : [[`${ALA[i][0]}_${l}`, 1]];
      return { at: [at[0] * x, at[1], at[2]], w };
    };
    const N = 19;
    for (let i = 0; i < N; i++) {
      const u = 0.05 + (i / (N - 1)) * 0.94; const { at, w } = spot(u);
      const out2 = Math.max(0, (u - 0.42) / 0.58) ** 1.25;
      const dir = mixV([0.06, -0.1, -1], [1, -0.16, -0.42], out2);
      feather('remera', [at[0], at[1] - 0.012 + (i % 2) * 0.006, at[2] - 0.015], [dir[0] * x, dir[1], dir[2]], (0.68 + Math.sin(u * 2.6) * 0.32) * (1 - 0.2 * Math.abs(Math.sin(i * 2.3))), 0.15 - out2 * 0.03, 0.1, w);
      if (i < N - 2) feather('cubierta', [at[0], at[1] + 0.02, at[2] + 0.02], [dir[0] * x, dir[1] + 0.04, dir[2]], (0.66 + Math.sin(u * 2.6) * 0.34) * 0.46, 0.17, 0.12, w);
    }
  }
  // Timón de la cola y gorguera
  for (let i = -3; i <= 3; i++) feather('remera', [i * 0.012, 0.8, -1.82 + Math.abs(i) * 0.03], [i * 0.2, -0.12, -1], 0.72 - Math.abs(i) * 0.07, 0.15, 0.05, [['cola_8', 1]]);
  for (const [r, n, len, y] of [[0.12, 15, 0.34, 1.6], [0.1, 13, 0.27, 1.67], [0.08, 11, 0.2, 1.73]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; feather('gorguera', [Math.sin(a) * r, y, 0.36 + (y - 1.6) * 0.6 + Math.cos(a) * r * 0.9], [Math.sin(a) * 0.75, -0.62, Math.cos(a) * 0.6], len, 0.1, 0.12, [['cuello_a', 1]], [Math.sin(a), 0.5, Math.cos(a)]); }
  return out;
}

// ---------- Movimiento ----------
export interface Gesto { body?: V3; turn?: Record<string, V3> }
/** Mueve un ala: alza de cada tramo, y cuánto se pliega (0 abierta, 1 recogida). */
export function ala(l: 'i' | 'd', up: number, mid: number, tip: number, fold = 0, twist = 0, sweep = 0): Record<string, V3> {
  const x = l === 'i' ? 1 : -1;
  return { [`ala_a_${l}`]: [twist, (sweep + fold * 52) * x, up * x], [`ala_b_${l}`]: [0, -fold * 98 * x, mid * x], [`ala_c_${l}`]: [0, fold * 118 * x, tip * x], [`ala_d_${l}`]: [0, fold * 22 * x, tip * 0.7 * x] };
}
/** Un aleteo: baja rápido con el ala abierta y sube más lento, recogida; la punta siempre llega tarde. */
export function aleteo(t: number, power = 1, lift = 6): Record<string, V3> {
  const p = ((t % 1) + 1) % 1;
  const wave = (o: number) => { const q = (((p - o) % 1) + 1) % 1; return q < 0.42 ? Math.cos((q / 0.42) * Math.PI) : -Math.cos(((q - 0.42) / 0.58) * Math.PI); };
  const fold = Math.max(0, Math.sin(((p - 0.42) / 0.58) * Math.PI)) * (p > 0.42 ? 0.3 : 0) * power;
  return Object.assign({}, ...LADOS.map(([l]) => ala(l, lift + wave(0) * 40 * power, wave(0.1) * 17 * power, wave(0.19) * 24 * power, fold, -wave(0.25) * 10 * power)));
}
/** Cuánto lo levanta cada aletazo. */
export const empuje = (t: number) => -Math.cos((((t - 0.12) % 1) + 1) % 1 * Math.PI * 2);
export const cola = (f: (delay: number, i: number) => V3): Record<string, V3> => Object.fromEntries(Array.from({ length: COLA }, (_, i) => [`cola_${i + 1}`, f(i * 0.07, i)]));
export const patas = (a: V3, b: V3, c: V3, d: V3 = [0, 0, 0], split = 0): Record<string, V3> => ({ muslo_i: [a[0] + split, a[1], a[2]], muslo_d: [a[0] - split, -a[1], -a[2]], pierna_i: b, pierna_d: b, cana_i: c, cana_d: c, garra_i: d, garra_d: d });

export function hornear(rig: Esqueleto, name: string, seconds: number, pose: (t: number) => Gesto): THREE.AnimationClip {
  const steps = Math.max(10, Math.round(seconds * 30));
  const times = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * seconds);
  const rot = rig.list.map((): number[] => []); const move: number[] = [];
  const last = rig.list.map(() => new THREE.Quaternion());
  const home = rig.rest.get('cadera')!; const q = new THREE.Quaternion(); const e = new THREE.Euler();
  for (const t of times) {
    const g = pose(t / seconds);
    const at = home.clone().add(v3(g.body ?? [0, 0, 0])); move.push(...at.toArray());
    rig.list.forEach((b, i) => { const r = g.turn?.[b.name] ?? [0, 0, 0]; q.setFromEuler(e.set(r[0] * rad, r[1] * rad, r[2] * rad, 'YXZ')); if (last[i].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last[i].copy(q); rot[i].push(...q.toArray()); });
  }
  return new THREE.AnimationClip(name, seconds, [...rig.list.map((b, i) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, rot[i])), new THREE.VectorKeyframeTrack('cadera.position', times, move)]);
}
export { curve, sin };
