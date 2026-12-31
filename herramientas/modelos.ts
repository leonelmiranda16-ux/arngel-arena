/** Crea los competidores con modelo propio (originales, hechos por código). Uso: npm run modelos */
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { bake, curve, grow, sin, skeleton, split, stick, stride, vein, tail, type Pose } from './bestia';
import { LADOS, ala, aleteo, carne, cola, empuje, esqueleto, hornear, patas, plumaje, type Gesto } from './alada';
import { readPackage, writePackage, type Files } from '../src/uba/package';
import { validateAndNormalizeCharacter } from '../src/characters/CharacterValidator';

// Lo único que el exportador pide del navegador
(globalThis as Record<string, unknown>).FileReader ??= class { result: unknown; onloadend?: () => void; readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b: Blob) { void b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); } };

type V3 = [number, number, number];
type BoneDef = [name: string, parent: string | null, at: V3];
const rad = Math.PI / 180;

class Maker {
  bones = new Map<string, THREE.Bone>();
  list: THREE.Bone[] = [];
  world = new Map<string, THREE.Vector3>();
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(defs: BoneDef[]) {
    for (const [name, parent, at] of defs) {
      const b = new THREE.Bone();
      b.name = name;
      this.world.set(name, new THREE.Vector3(...at));
      b.position.set(...at);
      if (parent) { b.position.sub(this.world.get(parent)!); this.bones.get(parent)!.add(b); }
      this.bones.set(name, b);
      this.list.push(b);
    }
  }
  /** Una pieza en coordenadas del modelo, pegada a un hueso o repartida entre dos según `mix`. */
  add(mat: THREE.Material, geo: THREE.BufferGeometry, at: V3, rot: V3, bone: string, other?: string, mix?: (p: THREE.Vector3) => number): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot.map((r) => r * rad) as V3))), new THREE.Vector3(1, 1, 1)));
    const [a, b] = [this.list.indexOf(this.bones.get(bone)!), other ? this.list.indexOf(this.bones.get(other)!) : 0];
    const n = g.attributes.position.count;
    const [si, sw] = [new Uint16Array(n * 4), new Float32Array(n * 4)];
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const w = mix ? THREE.MathUtils.clamp(mix(p.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i)), 0, 1) : 0;
      si.set([a, b, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.parts.set(mat, [...(this.parts.get(mat) ?? []), g]);
  }
  /** Tubo que une dos puntos, más ancho en el medio. */
  limb(mat: THREE.Material, from: string | V3, to: string | V3, r0: number, r1: number, bone: string, bulge = 1.15): void {
    const [a, b] = [from, to].map((x) => (typeof x === 'string' ? this.world.get(x)!.clone() : new THREE.Vector3(...x)));
    const len = a.distanceTo(b);
    const pts = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return new THREE.Vector2(Math.max(0.001, (r0 + (r1 - r0) * t) * (i === 0 || i === 10 ? 0.35 : 1 + (bulge - 1) * Math.sin(t * Math.PI))), t * len); });
    const g = new THREE.LatheGeometry(pts, 14);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()));
    this.add(mat, g, a.toArray() as V3, [0, 0, 0], bone);
  }
  build(): THREE.Group {
    const root = new THREE.Group();
    root.add(this.list[0]);
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.list);
    for (const [mat, geos] of this.parts) {
      const g = mergeGeometries(geos)!;
      const mesh = new THREE.SkinnedMesh(g, mat);
      mesh.name = mat.name;
      root.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    }
    return root;
  }
  /** Animación escrita como función del tiempo: giros en grados por hueso y, si hace falta, desplazamiento de la raíz. */
  clip(name: string, seconds: number, pose: (t: number) => Record<string, V3>, move?: (t: number) => V3): THREE.AnimationClip {
    const steps = Math.max(8, Math.round(seconds * 24));
    const times = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * seconds);
    const names = [...new Set(times.flatMap((t) => Object.keys(pose(t / seconds))))];
    const tracks: THREE.KeyframeTrack[] = names.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, times.flatMap((t) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...((pose(t / seconds)[b] ?? [0, 0, 0]).map((r) => r * rad) as V3))).toArray())));
    if (move) { const base = this.list[0].position; tracks.push(new THREE.VectorKeyframeTrack(`${this.list[0].name}.position`, times, times.flatMap((t) => { const m = move(t / seconds); return [base.x + m[0], base.y + m[1], base.z + m[2]]; }))); }
    return new THREE.AnimationClip(name, seconds, tracks);
  }
}
const mat = (name: string, color: string, roughness: number, metalness: number, glow = 0) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: glow ? color : '#000000', emissiveIntensity: glow || 1 }); m.name = name; return m; };
const glb = async (scene: THREE.Object3D, animations: THREE.AnimationClip[] = []) => new Uint8Array((await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false })) as ArrayBuffer);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z, 2, 2, 2);
const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz);
const wave = (t: number, k = 1, o = 0) => Math.sin((t * k + o) * Math.PI * 2);
const hump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
const ramp = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);

/** Sonido corto en WAV hecho con una fórmula. */
function wav(seconds: number, f: (t: number) => number): Uint8Array {
  const rate = 22050;
  const n = Math.floor(seconds * rate);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const put = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f(i / rate))) * 32000, true);
  return new Uint8Array(v.buffer);
}
let seed = 3; const noise = () => (seed = (seed * 48271) % 2147483647) / 1073741824 - 1;
const growl = (s: number, base: number) => { let low = 0; return wav(s, (t) => { low += (noise() - low) * 0.16; const f = base * (1 + 0.25 * Math.sin(t * 38)); return (Math.sin(t * f * 6.28) * 0.35 + Math.sign(Math.sin(t * f * 3.14)) * 0.16 + low * 1.3) * Math.sin(Math.min(1, t / s) * Math.PI) ** 0.6 * 0.8; }); };
/** Eco de sonar: cada nota se apaga despacio y con agua de por medio. */
const sonar = (notes: number[], gap: number) => wav(notes.length * gap + 0.9, (t) => notes.reduce((sum, f, i) => { const u = t - i * gap; return u < 0 ? sum : sum + (Math.sin(u * f * 6.283) + Math.sin(u * f * 2.76 * 6.283) * 0.35) * Math.exp(-u * 4.5) * 0.3; }, 0));

// ---------- Anselmo: buzo de escafandra, esqueleto con nombres de estudio y brazos en T ----------
async function anselmo(): Promise<[string, Files]> {
  const M = 'mixamorig';
  const defs: BoneDef[] = [['Hips', null, [0, 1.02, 0]], ['Spine', 'Hips', [0, 1.13, 0]], ['Spine1', 'Spine', [0, 1.25, 0]], ['Spine2', 'Spine1', [0, 1.37, 0]], ['Neck', 'Spine2', [0, 1.55, 0]], ['Head', 'Neck', [0, 1.63, 0]]];
  for (const [s, x] of [['Left', 1], ['Right', -1]] as const) defs.push([`${s}Shoulder`, 'Spine2', [0.06 * x, 1.49, 0]], [`${s}Arm`, `${s}Shoulder`, [0.2 * x, 1.47, 0]], [`${s}ForeArm`, `${s}Arm`, [0.48 * x, 1.47, 0]], [`${s}Hand`, `${s}ForeArm`, [0.75 * x, 1.47, 0]], [`${s}HandMiddle1`, `${s}Hand`, [0.85 * x, 1.47, 0]], [`${s}UpLeg`, 'Hips', [0.12 * x, 0.96, 0]], [`${s}Leg`, `${s}UpLeg`, [0.13 * x, 0.52, 0.01]], [`${s}Foot`, `${s}Leg`, [0.135 * x, 0.1, -0.01]], [`${s}ToeBase`, `${s}Foot`, [0.135 * x, 0.03, 0.12]]);
  const k = new Maker(defs.map(([n, p, a]) => [M + n, p && M + p, a]));
  const [copper, dark, canvas, glass, rubber, moss] = [mat('cobre', '#b8693a', 0.32, 0.9), mat('plomo', '#3b4048', 0.55, 0.7), mat('lona', '#a89468', 0.92, 0), mat('luz', '#5eead4', 0.15, 0.1, 2.4), mat('goma', '#4a2f22', 0.8, 0.05), mat('algas', '#3f7d5c', 0.85, 0)];
  const b = (n: string) => M + n;
  // Traje de lona: grueso, con pliegues
  k.add(canvas, ball(0.185, 1.02, 0.86, 0.86), [0, 1.0, 0], [0, 0, 0], b('Hips'));
  k.add(canvas, new THREE.CylinderGeometry(0.182, 0.176, 0.24, 20, 4), [0, 1.16, 0], [0, 0, 0], b('Spine'), b('Spine1'), (p) => (p.y - 1.06) / 0.2);
  for (let i = 0; i < 3; i++) k.add(canvas, new THREE.TorusGeometry(0.176, 0.019, 8, 24), [0, 1.09 + i * 0.062, 0], [90, 0, 0], b('Spine'), b('Spine1'), () => i * 0.4);
  k.add(canvas, ball(0.212, 1.04, 0.92, 0.82), [0, 1.35, 0], [0, 0, 0], b('Spine2'));
  // Cinturón de pesas
  k.add(rubber, new THREE.TorusGeometry(0.186, 0.024, 8, 28), [0, 1.035, 0], [90, 0, 0], b('Hips'));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.add(dark, box(0.075, 0.09, 0.045), [Math.sin(a) * 0.202, 1.03, Math.cos(a) * 0.195], [0, (a * 180) / Math.PI, 0], b('Hips')); }
  // Peto de cobre con pernos
  k.add(copper, new THREE.SphereGeometry(0.245, 26, 12, 0, Math.PI * 2, 0, 1.18).scale(1.06, 0.72, 0.9), [0, 1.36, 0], [0, 0, 0], b('Spine2'));
  k.add(copper, new THREE.TorusGeometry(0.155, 0.02, 8, 30), [0, 1.535, 0], [90, 0, 0], b('Spine2'));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.add(dark, new THREE.CylinderGeometry(0.0125, 0.0125, 0.03, 6), [Math.sin(a) * 0.182, 1.53, Math.cos(a) * 0.168], [0, 0, 0], b('Spine2')); }
  k.add(dark, box(0.13, 0.12, 0.045), [0, 1.29, 0.185], [-8, 0, 0], b('Spine2')); k.add(glass, box(0.075, 0.02, 0.012), [0, 1.31, 0.212], [-8, 0, 0], b('Spine2')); k.add(copper, new THREE.TorusGeometry(0.02, 0.006, 6, 14), [0, 1.262, 0.21], [-8, 0, 0], b('Spine2'));
  // Escafandra: una esfera con cuatro ventanas y luz adentro
  k.add(copper, ball(0.196, 1, 1.05, 1), [0, 1.755, 0], [0, 0, 0], b('Head'));
  k.add(copper, new THREE.CylinderGeometry(0.135, 0.15, 0.08, 24), [0, 1.585, 0], [0, 0, 0], b('Head'));
  const port = (r: number, yaw: number, pitch: number) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * rad, yaw * rad, 0, 'YXZ')); const at = (d: number): V3 => new THREE.Vector3(0, 0, d).applyQuaternion(q).add(new THREE.Vector3(0, 1.76, 0)).toArray() as V3;
    const e = new THREE.Euler().setFromQuaternion(q); const face: V3 = [e.x / rad, e.y / rad, e.z / rad];
    k.add(copper, new THREE.TorusGeometry(r, r * 0.2, 10, 26), at(0.186), face, b('Head')); k.add(glass, ball(r * 0.94, 1, 1, 0.3), at(0.172), face, b('Head'));
    for (let i = 0; i < 3; i++) k.add(dark, box(r * 1.9, r * 0.09, r * 0.09).rotateZ(i * 0 + 0).translate(0, (i - 1) * r * 0.55, 0), at(0.206), face, b('Head'));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add(dark, new THREE.SphereGeometry(r * 0.09, 6, 5).translate(Math.sin(a) * r, Math.cos(a) * r, r * 0.18), at(0.186), face, b('Head')); }
  };
  port(0.092, 0, 4); port(0.05, 78, 4); port(0.05, -78, 4); port(0.045, 0, -58);
  k.add(copper, new THREE.CylinderGeometry(0.026, 0.034, 0.07, 10), [0, 1.965, -0.03], [-10, 0, 0], b('Head')); k.add(dark, new THREE.TorusGeometry(0.034, 0.008, 6, 16), [0, 2.0, -0.036], [80, 0, 0], b('Head'));
  for (let i = 0; i < 5; i++) k.add(moss, new THREE.CapsuleGeometry(0.009, 0.1 + (i % 3) * 0.05, 3, 6), [-0.12 + i * 0.035, 1.86 - i * 0.012, -0.13 - (i % 2) * 0.02], [30, i * 20, 12 - i * 9], b('Head'));
  // Dos tanques, y la manguera cortada que ya no llega a ninguna parte
  for (const x of [-1, 1]) { k.add(copper, new THREE.CapsuleGeometry(0.068, 0.24, 6, 16), [0.078 * x, 1.33, -0.235], [0, 0, 0], b('Spine2')); k.add(dark, new THREE.TorusGeometry(0.07, 0.01, 6, 20), [0.078 * x, 1.41, -0.235], [90, 0, 0], b('Spine2')); k.add(dark, new THREE.TorusGeometry(0.07, 0.01, 6, 20), [0.078 * x, 1.25, -0.235], [90, 0, 0], b('Spine2')); }
  k.add(rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, 1.5, -0.25], [0.12, 1.66, -0.27], [0.1, 1.78, -0.22], [0.03, 1.8, -0.18]].map((p) => new THREE.Vector3(...(p as V3)))), 20, 0.02, 8), [0, 0, 0], [0, 0, 0], b('Head'));
  k.add(rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.08, 1.5, -0.25], [-0.2, 1.56, -0.33], [-0.27, 1.38, -0.36], [-0.24, 1.14, -0.33]].map((p) => new THREE.Vector3(...(p as V3)))), 24, 0.018, 8), [0, 0, 0], [0, 0, 0], b('Spine2'));
  for (const [s, x] of [['Left', 1], ['Right', -1]] as const) {
    k.add(canvas, ball(0.098, 1.05, 1, 0.98), [0.215 * x, 1.475, 0], [0, 0, 0], b(`${s}Arm`));
    k.add(copper, new THREE.SphereGeometry(0.112, 18, 8, 0, Math.PI * 2, 0, 1.25), [0.225 * x, 1.49, 0], [0, 0, -24 * x], b(`${s}Arm`));
    k.limb(canvas, b(`${s}Arm`), b(`${s}ForeArm`), 0.082, 0.07, b(`${s}Arm`), 1.12); k.add(canvas, ball(0.074), [0.48 * x, 1.47, 0], [0, 0, 0], b(`${s}ForeArm`));
    for (let i = 0; i < 2; i++) k.add(canvas, new THREE.TorusGeometry(0.074, 0.013, 6, 18), [(0.37 + i * 0.05) * x, 1.47, 0], [0, 90, 0], b(`${s}Arm`));
    k.limb(canvas, b(`${s}ForeArm`), b(`${s}Hand`), 0.076, 0.056, b(`${s}ForeArm`), 1.14);
    k.add(copper, new THREE.CylinderGeometry(0.064, 0.07, 0.055, 18), [0.71 * x, 1.47, 0], [0, 0, 90], b(`${s}ForeArm`)); k.add(glass, new THREE.TorusGeometry(0.066, 0.006, 6, 20), [0.685 * x, 1.47, 0], [0, 90, 0], b(`${s}ForeArm`));
    k.add(rubber, ball(0.058, 1.2, 0.66, 0.98), [0.795 * x, 1.468, 0], [0, 0, 0], b(`${s}Hand`));
    for (let i = 0; i < 4; i++) k.add(rubber, new THREE.CapsuleGeometry(0.0155, 0.055, 4, 8), [0.875 * x, 1.465, 0.036 - i * 0.025], [0, 0, 90], b(`${s}Hand`));
    k.add(rubber, new THREE.CapsuleGeometry(0.0165, 0.04, 4, 8), [0.8 * x, 1.462, 0.062], [70, 0, 30 * x], b(`${s}Hand`));
    k.limb(canvas, b(`${s}UpLeg`), b(`${s}Leg`), 0.115, 0.088, b(`${s}UpLeg`), 1.1); k.add(canvas, ball(0.09), [0.13 * x, 0.52, 0.01], [0, 0, 0], b(`${s}Leg`));
    k.add(rubber, ball(0.07, 1, 1.15, 0.6), [0.13 * x, 0.53, 0.062], [0, 0, 0], b(`${s}Leg`));
    k.limb(canvas, b(`${s}Leg`), b(`${s}Foot`), 0.092, 0.075, b(`${s}Leg`), 1.12); for (let i = 0; i < 2; i++) k.add(canvas, new THREE.TorusGeometry(0.084, 0.014, 6, 18), [0.133 * x, 0.2 + i * 0.07, 0], [90, 0, 0], b(`${s}Leg`));
    // Zapatos de plomo
    k.add(dark, box(0.135, 0.06, 0.29), [0.137 * x, 0.032, 0.05], [0, 0, 0], b(`${s}Foot`)); k.add(rubber, ball(0.082, 0.9, 0.85, 1.25), [0.136 * x, 0.085, 0.035], [0, 0, 0], b(`${s}Foot`)); k.add(copper, ball(0.07, 0.98, 0.72, 0.9), [0.137 * x, 0.065, 0.145], [0, 0, 0], b(`${s}Foot`));
    k.add(rubber, new THREE.TorusGeometry(0.076, 0.012, 6, 18), [0.136 * x, 0.12, 0.0], [90, 0, 0], b(`${s}Foot`));
  }
  const model = k.build();
  const arms = (l: V3, r: V3, fl: V3, fr: V3): Record<string, V3> => ({ [b('LeftArm')]: l, [b('RightArm')]: r, [b('LeftForeArm')]: fl, [b('RightForeArm')]: fr });
  // Remolino: gira con los brazos abiertos, pesado, y termina medio mareado
  const swirl = (t: number): Record<string, V3> => { const o = ramp(t, 0, 0.25) - ramp(t, 0.82, 1) * 0.6; return { ...arms([0, 0, 8 * o - 10 * hump(t, 0, 0.25)], [0, 0, -8 * o + 10 * hump(t, 0, 0.25)], [0, 24 * o, 0], [0, -24 * o, 0]), [b('Hips')]: [0, 720 * ramp(t, 0.12, 0.88), 0], [b('Spine')]: [10 * hump(t, 0.1, 0.95), 0, 6 * wave(t, 2)], [b('LeftUpLeg')]: [-16 * o, 0, 8 * o], [b('RightUpLeg')]: [14 * o, 0, -8 * o], [b('LeftLeg')]: [26 * o, 0, 0], [b('RightLeg')]: [22 * o, 0, 0] }; };
  // Victoria: se golpea dos veces el casco con los nudillos y levanta el pulgar
  const knock = (t: number): Record<string, V3> => { const u = ramp(t, 0.02, 0.18) * (1 - ramp(t, 0.5, 0.62)); const tap = hump(t, 0.22, 0.32) + hump(t, 0.34, 0.44); const up = ramp(t, 0.56, 0.72) * (1 - ramp(t, 0.94, 1)); return { ...arms([0, 0, -66], [0, -34 * u - 58 * up, 66 - 88 * u - 52 * up], [0, 14, 0], [0, -20 - 104 * u + 16 * tap - 30 * up, 0]), [b('Head')]: [6 * u + 4 * tap - 8 * up, 0, -7 * u - 5 * tap], [b('Spine')]: [-3 * up, 5 * up, 0] }; };
  // El ancla
  const weapon = new THREE.Group();
  const [iron, glow, wood] = [mat('hierro', '#4b535c', 0.5, 0.85), mat('filo', '#5eead4', 0.3, 0.1, 1.8), mat('cabo', '#8a6b45', 0.9, 0)];
  const put = (m: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, rot: V3 = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rot[0] * rad, rot[1] * rad, rot[2] * rad); weapon.add(o); };
  put(iron, new THREE.CylinderGeometry(0.026, 0.03, 2.15, 12), 0, 0.52, 0);
  put(iron, new THREE.TorusGeometry(0.32, 0.036, 10, 36, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), 0, 1.86, 0); // brazos del ancla, en el plano del filo
  for (const z of [-1, 1]) { put(iron, new THREE.ConeGeometry(0.075, 0.2, 4).scale(0.42, 1, 1), 0, 1.92, 0.32 * z, [z * 10, 0, 0]); put(glow, new THREE.ConeGeometry(0.03, 0.12, 4).scale(0.42, 1, 1), 0, 2.02, 0.337 * z, [z * 10, 0, 0]); }
  put(iron, new THREE.ConeGeometry(0.05, 0.3, 6), 0, 1.72, 0); put(glow, new THREE.TorusGeometry(0.05, 0.009, 6, 20), 0, 1.5, 0, [90, 0, 0]);
  put(iron, new THREE.CylinderGeometry(0.022, 0.022, 0.42, 10), 0, -0.42, 0, [0, 0, 90]); for (const x of [-1, 1]) put(iron, new THREE.SphereGeometry(0.036, 10, 8), 0.21 * x, -0.42, 0);
  put(iron, new THREE.TorusGeometry(0.062, 0.014, 8, 22), 0, -0.6, 0); for (let i = 0; i < 9; i++) put(wood, new THREE.TorusGeometry(0.033, 0.0115, 6, 14), 0, -0.1 + i * 0.026, 0, [84, 0, 0]);
  const definition = {
    id: 'anselmo_brazas', name: 'Anselmo Brazas, el Buzo sin Fondo', universe: 'Copa de la Última Campana', voice: 'bruto', description: 'Bajó a buscar un ancla en 1911 y subió esta mañana, con el ancla. No sabe qué año es ni le parece importante. Por la ventana de la escafandra se ve luz, pero nadie ha visto una cara.',
    personality: 'equilibrado', ai_profile: 'balanced', fighting_style: 'lanza', entrance: 'pilar', entrance_line: '¿Ya llegó el barco? No importa. Yo espero peleando.', traits: ['piel_dura', 'manos_firmes'], tactics: ['cobertura', 'muro'], speed_style: 'ninguno', grapples: ['placaje', 'suplex', 'atravesar'], finisher: 'r_columna', finishers: ['r_estandarte', 'r_tumba'], finisher_name: 'Hombre al Agua', humiliation: 'ninguna',
    hate_lines: ['Allá abajo hay lugar para uno más.', 'Aguanta la respiración.'], combos: [['shaft_sweep', 'long_thrust'], ['zancadilla', 'molino_pesado'], ['empellon', 'martillo_giro', 'cleave']],
    stats: { health: 12900, mana: 4600, stamina: 9400, strength: 1000, speed: 690, defense: 910, agility: 620, intelligence: 820 }, combat: { aggression: 60, defensive_behavior: 60, preferred_distance: 'medium', combat_intelligence: 78 },
    visual: { primaryColor: '#a89468', secondaryColor: '#3b4048', accentColor: '#b8693a', auraColor: '#5eead4', weapon: 'trident', element: 'agua', element2: 'acero', weapon_look: { name: 'La Encontrada', model: 'equipment/ancla.glb' } },
    transformations: [
      { id: 'marea_alta', name: 'Marea Alta', hpThreshold: 0.62, powerMultiplier: 1.26, speedMultiplier: 1.16, defenseMultiplier: 1.16, healPercent: 0.05, auraColor: '#38bdf8', fx: { aura: 'liquida', particulas: 'burbujas', entrada: 'gota:pilar', pose: 'alzar_arma', colores: ['#38bdf8', '#5eead4'] } },
      { id: 'fosa', name: 'Lo que Vive en la Fosa', hpThreshold: 0.3, powerMultiplier: 1.54, speedMultiplier: 1.22, defenseMultiplier: 1.28, healPercent: 0.07, scaleBoost: 1.14, auraColor: '#f97373', trigger: 'vida', cost: 'consume', fx: { aura: 'gota:tormenta', aura2: 'cadena:suelo', particulas: 'ojo:ascenso', entrada: 'gota:convergencia', pose: 'encorvado', colores: ['#f97373', '#0f2a3d'] } } ],
    abilities: [
      { id: 'burbuja', name: 'Burbuja de Hierro', description: 'Parece liviana. No lo es.', category: 'projectile', damage: 520, damageType: 'physical', range: 20, cooldown: 3.4, mana_cost: 90, effects: [{ type: 'knockback', force: 7 }], visual: { animation: 'cast', gesto: 'lanzar', color: '#5eead4', fx: { forma: 'orbe:arco', carga: 'succion', impacto: 'salpicadura', elemento: 'agua' } } },
      { id: 'garfio', name: 'Echar el Ancla', description: 'La tira, engancha y recoge.', category: 'melee', damage: 720, damageType: 'physical', range: 7, cooldown: 4.4, mana_cost: 90, effects: [{ type: 'knockback', force: 6 }], visual: { animation: 'thrust', color: '#b8693a', fx: { forma: 'cadenas', impacto: 'crater', elemento: 'acero' } } },
      { id: 'remolino', name: 'Remolino', description: 'Gira hasta que el aire se vuelve agua.', category: 'aoe', target: 'area', damage: 1020, damageType: 'physical', range: 7, radius: 6.5, cooldown: 9, mana_cost: 240, effects: [{ type: 'knockback', force: 13 }], visual: { animation: 'spin', color: '#38bdf8', fx: { forma: 'espiral', impacto: 'salpicadura', elemento: 'agua' } } },
      { id: 'presion', name: 'Trescientas Brazas', description: 'La presión de allá abajo, acá arriba.', category: 'control', damage: 780, damageType: 'physical', range: 15, cooldown: 10, mana_cost: 260, effects: [{ type: 'time_slow', duration: 2.6, multiplier: 0.5 }], visual: { animation: 'cast', gesto: 'mente', color: '#0ea5e9', fx: { forma: 'cupula', carga: 'succion', impacto: 'implosion', elemento: 'agua' } } },
      { id: 'escafandra', name: 'Cerrar la Escotilla', description: 'Gira la válvula y no pasa nada ni nadie.', category: 'defense', target: 'self', cooldown: 14, mana_cost: 240, condition: 'low_hp', effects: [{ type: 'shield', value: 1500, duration: 6 }, { type: 'regeneration', duration: 6, healPerSecond: 90 }], visual: { animation: 'guard', gesto: 'aura', color: '#5eead4', fx: { forma: 'cupula', elemento: 'acero' } } },
      { id: 'marejada', name: 'Donde No Llega el Sol', description: 'El suelo se vuelve mar abierto y él conoce el camino.', category: 'aoe', target: 'area', damage: 1750, damageType: 'physical', range: 15, radius: 8, cooldown: 18, mana_cost: 560, powerScale: 1.5, minStage: 1, effects: [{ type: 'knockback', force: 12 }], visual: { animation: 'cast', color: '#38bdf8', tecnica: 'territorio', fx: { elemento: 'agua' } } },
      { id: 'faro', name: 'Luz en la Ventana', description: 'Abre la visera. Mejor no mirar.', category: 'beam', damage: 1650, damageType: 'arcane', range: 30, cooldown: 20, mana_cost: 640, duration: 2.2, minStage: 2, effects: [], visual: { animation: 'cast', gesto: 'rugido', color: '#f97373', beamWidth: 1.1, fx: { elemento: 'agua' } } },
    ],
    model: { file: 'models/anselmo.glb', height: 1.98, animations: { victoria: 'Nudillos al casco', 'tecnica:remolino': 'Remolino' }, forms: { marea_alta: { materials: { luz: { emissive: '#38bdf8', glow: 3.4 }, lona: { color: '#6f8a86' } } }, fosa: { materials: { luz: { emissive: '#ff4d4d', glow: 4 }, cobre: { color: '#2f5d54', roughness: 0.5 }, lona: { color: '#2b3a44' }, algas: { emissive: '#2dd4bf', glow: 0.8 } } } } },
  };
  return pack(definition, { 'models/anselmo.glb': await glb(model, [k.clip('Nudillos al casco', 3.2, knock), k.clip('Remolino', 1.1, swirl)]), 'equipment/ancla.glb': await glb(weapon), 'sounds/entrada.wav': sonar([196, 196], 0.55), 'sounds/victoria.wav': sonar([196, 262, 330], 0.28), 'sounds/golpeado.wav': sonar([110], 0.1), 'sounds/transformacion.wav': growl(1.6, 44) });
}

// ---------- Nevasca: pantera de montaña, con esqueleto de animal y piel de una sola pieza ----------
async function nevasca(): Promise<[string, Files]> {
  const rig = skeleton();
  const [coat, belly, frost, ice, eye, nose] = [mat('pelaje', '#6d8299', 0.85, 0.02), mat('vientre', '#9db1c2', 0.88, 0.02), mat('rayas', '#1f3149', 0.7, 0), mat('hielo', '#a5e8fb', 0.12, 0.15, 0.25), mat('ojos', '#ffc845', 0.3, 0, 1.8), mat('trufa', '#2a2430', 0.5, 0)];
  ice.transparent = true; ice.opacity = 0.9;
  const root = new THREE.Group();
  root.add(rig.list[0]); root.updateMatrixWorld(true);
  const bound = new THREE.Skeleton(rig.list);
  const skin = grow(rig);
  for (const m of split(skin, { pelaje: coat, vientre: belly }, (p, n) => (n.y < -0.55 && p.y > 0.7 && p.z < 0.5 && Math.abs(p.x) < 0.15 ? 'vientre' : p.z > 0.94 && p.y < 1.36 && p.y > 1.2 ? 'vientre' : p.y < 0.16 ? 'vientre' : p.z < -1.62 ? 'vientre' : 'pelaje'), bound)) root.add(m);
  const hard = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (m: THREE.Material, geo: THREE.BufferGeometry, at: V3, rot: V3, on: string | 'piel') => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot.map((r) => r * rad) as V3))), new THREE.Vector3(1, 1, 1)));
    const w = on === 'piel' ? stick(skin, new THREE.Vector3(...at)) : { si: [rig.list.indexOf(rig.bones.get(on)!), 0, 0, 0], sw: [1, 0, 0, 0] };
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => w.si).flat(), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => w.sw).flat(), 4));
    hard.set(m, [...(hard.get(m) ?? []), g]);
  };
  // Rayas de escarcha pegadas a la piel: se estiran con ella
  for (const x of [-1, 1]) {
    const line = (w: number, ...pts: V3[]) => hard.set(frost, [...(hard.get(frost) ?? []), vein(rig, skin, pts.map(([a, y, z]): V3 => [a * x, y, z]), w)]);
    for (let i = 0; i < 8; i++) { const z = 0.32 - i * 0.135; const low = 0.9 + (i % 2) * 0.05; line(0.017 - i * 0.0007, [0.05, 1.24, z + 0.02], [0.14, 1.14, z - 0.02], [0.2, 1.04, z + 0.015], [0.21, low, z - 0.02]); }
    for (let i = 0; i < 3; i++) line(0.012, [0.2, 0.86 - i * 0.1, 0.4 - i * 0.03], [0.24, 0.84 - i * 0.1, 0.34 - i * 0.03], [0.23, 0.83 - i * 0.1, 0.27 - i * 0.03]);
    for (let i = 0; i < 3; i++) line(0.012, [0.25, 0.84 - i * 0.09, -0.46 + i * 0.03], [0.28, 0.82 - i * 0.09, -0.53 + i * 0.02], [0.25, 0.81 - i * 0.09, -0.62 + i * 0.01]);
    line(0.009, [0.03, 1.54, 0.86], [0.05, 1.53, 0.8], [0.04, 1.5, 0.72]); line(0.008, [0.11, 1.42, 0.9], [0.13, 1.4, 0.84], [0.13, 1.36, 0.78]); line(0.007, [0.09, 1.37, 0.96], [0.12, 1.34, 0.9], [0.12, 1.31, 0.84]);
  }
  /** Colmillo o garra: cono que se curva. */
  const fang = (r: number, len: number, curl: number) => { const g = new THREE.ConeGeometry(r, len, 9, 8).translate(0, len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) / len; p.setZ(i, p.getZ(i) + u * u * curl); } g.computeVertexNormals(); return g; };
  /** Aguja de hielo: prisma de seis caras con punta. */
  const shard = (r: number, len: number) => mergeGeometries([new THREE.CylinderGeometry(r * 0.86, r, len * 0.62, 6).translate(0, len * 0.31, 0).toNonIndexed(), new THREE.ConeGeometry(r * 0.86, len * 0.38, 6).translate(0, len * 0.81, 0).toNonIndexed()])!;
  for (const x of [-1, 1]) {
    put(eye, ball(0.027, 0.7, 0.62, 1), [0.082 * x, 1.432, 0.968], [10, x * 30, x * -16], 'craneo');
    put(ice, fang(0.0155, 0.135, -0.03), [0.041 * x, 1.31, 1.085], [178, 0, 0], 'craneo'); // dientes de sable
    for (let i = 0; i < 2; i++) put(ice, new THREE.ConeGeometry(0.008, 0.034, 6), [0.03 * x, 1.3, 1.035 - i * 0.03], [0, 0, 0], 'quijada');
    // Hombreras de hielo que le crecieron solas
    for (const [dy, dz, r, len, tilt, lean] of [[0.05, 0.3, 0.036, 0.27, -28, 34], [0.02, 0.2, 0.03, 0.22, -44, 44], [0.06, 0.38, 0.026, 0.17, -8, 30], [-0.03, 0.28, 0.024, 0.15, -30, 62]] as const) put(ice, shard(r, len), [0.115 * x, 1.17 + dy, dz], [tilt, 0, -x * lean], `escapula_${x > 0 ? 'di' : 'dd'}`);
    for (let i = 0; i < 3; i++) put(ice, new THREE.CylinderGeometry(0.0016, 0.0008, 0.17, 4), [0.12 * x, 1.33 - i * 0.012, 1.045], [0, x * (12 + i * 8), x * (82 + i * 9)], 'craneo');
  }
  put(nose, ball(0.025, 1.25, 0.75, 0.7), [0, 1.365, 1.115], [0, 0, 0], 'craneo');
  // Cresta de agujas por el lomo, cada vez más chicas hacia la cola
  for (let i = 0; i < 13; i++) { const z = 0.44 - i * 0.105; let y = 0; for (let v = 0; v < skin.pos.length; v += 3) if (Math.abs(skin.pos[v]) < 0.02 && Math.abs(skin.pos[v + 2] - z) < 0.02) y = Math.max(y, skin.pos[v + 1]); if (y) put(ice, shard(0.021 + (i % 3) * 0.005, 0.17 - i * 0.006 + (i % 2) * 0.05), [((i * 7) % 5 - 2) * 0.012, y - 0.025, z], [-34 - (i % 3) * 7, 0, ((i * 5) % 7 - 3) * 6], 'piel'); }
  for (const l of ['di', 'dd', 'ti', 'td'] as const) { const paw = rig.rest.get(`${l[0] === 'd' ? 'garra' : 'pata'}_${l}`)!; for (const d of [-1, 0, 1]) put(ice, fang(0.012, 0.06, 0.02), [paw.x + d * 0.045, 0.036, paw.z + 0.15 - Math.abs(d) * 0.012], [98, 0, 0], `${l[0] === 'd' ? 'garra' : 'pata'}_${l}`); }
  for (const [m, list] of hard) { const o = new THREE.SkinnedMesh(mergeGeometries(list)!, m); o.name = m.name; root.add(o); o.bind(bound, new THREE.Matrix4()); }

  // ---------- Animaciones ----------
  const clip = (name: string, seconds: number, pose: (t: number) => Pose) => bake(rig, name, seconds, pose);
  const still = (t: number, a = 1) => tail((d) => [sin(t, 1, -d) * 2 * a, sin(t, 1, -d) * 7 * a, 0]);
  /** Ondula lomo y cuello repartiendo el giro entre todos los huesos. */
  const spine = (x: number, y = 0, z = 0): Record<string, V3> => ({ lomo_a: [x, y, z], lomo_b: [x, y, z], torax: [x, y, z] });
  const neck = (x: number, y = 0, z = 0, head = x * 0.6): Record<string, V3> => ({ cuello_a: [x, y, z], cuello_b: [x * 0.8, y, z], craneo: [head, y * 0.8, z] });
  const jaw = (a: number): Record<string, V3> => ({ quijada: [a, 0, 0] });
  const ears = (a: number): Record<string, V3> => ({ oreja_i: [a, 0, 0], oreja_d: [a, 0, 0] });
  const clips = [
    clip('Reposo', 4, (t) => ({ body: [sin(t) * 0.018, -0.02 + sin(t, 2) * 0.007, 0], turn: { ...spine(sin(t, 2) * 0.8, sin(t) * 1.2), ...neck(6 + sin(t, 2, 0.1) * 1.6, sin(t, 1, 0.12) * 5), ...jaw(5 + sin(t, 2, 0.2) * 3), oreja_i: [curve(t, [0.3, 0], [0.33, -22], [0.37, 0]), 0, 0], oreja_d: [curve(t, [0.7, 0], [0.73, -22], [0.77, 0]), 0, 0], ...still(t) } })),
    // Trote en diagonal: 2,6 m por segundo
    clip('Trote', 0.6, (t) => ({ body: [0, -0.045 + sin(t, 2, 0.1) * 0.022, 0], turn: { cadera: [0, sin(t) * 2.5, sin(t, 1, 0.25) * 2.5], ...spine(sin(t, 2) * 1.2, -sin(t) * 1.6, -sin(t, 1, 0.25)), ...neck(8 + sin(t, 2, 0.35) * 2.2, 0, 0, -4 - sin(t, 2, 0.35) * 3), ...jaw(8), ...ears(-12), ...tail((d) => [sin(t, 2, -d) * 3 - 3, sin(t, 1, -d) * 6, 0]) }, feet: { di: stride(t, 0.48, 0.75, 0.16), td: stride(t + 0.03, 0.48, 0.75, 0.14), dd: stride(t + 0.5, 0.48, 0.75, 0.16), ti: stride(t + 0.53, 0.48, 0.75, 0.14) } })),
    // Galope: el lomo se encoge y se estira, y las traseras pasan por debajo
    clip('Galope', 0.46, (t) => { const s = sin(t, 1, 0.02); return { body: [0, -0.05 + sin(t, 1, 0.3) * 0.06, 0], turn: { cadera: [-s * 11, 0, 0], lomo_a: [s * 9, 0, 0], lomo_b: [s * 8, 0, 0], torax: [s * 5, 0, 0], ...neck(13 - s * 7, 0, 0, -9 + s * 4), ...jaw(13), ...ears(-28), ...tail((d) => [-7 + sin(t, 1, -d) * 7, 0, 0]) }, feet: { ti: stride(t, 0.27, 1.05, 0.2), td: stride(t - 0.09, 0.27, 1.05, 0.2), di: stride(t - 0.47, 0.27, 1.0, 0.26), dd: stride(t - 0.57, 0.27, 1.0, 0.26) } }; }),
    // Zarpazo: carga atrás, cruza la garra y la vuelve a apoyar
    ...(['d', 'i'] as const).map((w) => { const x = w === 'i' ? 1 : -1; const leg = (w === 'i' ? 'di' : 'dd') as 'di' | 'dd'; const other = (w === 'i' ? 'dd' : 'di') as 'di' | 'dd'; return clip(w === 'i' ? 'Zarpazo izquierdo' : 'Zarpazo derecho', 0.7, (t) => { const go = curve(t, [0, 0], [0.24, -0.16], [0.48, 0.34], [0.66, 0.3], [1, 0]); const y = curve(t, [0, 0], [0.24, 9 * x], [0.5, -13 * x], [0.7, -7 * x], [1, 0]); return { body: [0, curve(t, [0, 0], [0.24, -0.1], [0.46, 0.02], [0.66, -0.07], [1, 0]), go], turn: { cadera: [curve(t, [0, 0], [0.24, 3], [0.44, -6], [0.7, 2], [1, 0]), y * 0.4, 0], ...spine(curve(t, [0, 0], [0.24, 2], [0.44, -3], [0.7, 3], [1, 0]), y * 0.6), ...neck(curve(t, [0, 6], [0.24, -5], [0.5, 9], [1, 6]), -y * 0.7), ...jaw(curve(t, [0, 5], [0.3, 30], [0.6, 14], [1, 5])), ...ears(-25), ...tail((d) => [0, -curve(t - d * 0.5, [0, 0], [0.24, 9 * x], [0.5, -14 * x], [0.75, 5 * x], [1, 0]), 0]) },
      feet: { [leg]: { at: [curve(t, [0, 0], [0.26, 0.14 * x], [0.5, -0.24 * x], [0.68, -0.08 * x], [1, 0]), curve(t, [0, 0], [0.28, 0.44], [0.4, 0.56], [0.5, 0.44], [0.66, 0], [1, 0]), curve(t, [0, 0], [0.24, 0.3], [0.46, 0.66], [0.66, 0.42], [0.8, 0.2], [1, 0])], bend: curve(t, [0, 0], [0.2, 40], [0.42, -40], [0.55, -10], [0.68, 0], [1, 0]) }, [other]: { at: [0, curve(t, [0.7, 0], [0.8, 0.06], [0.95, 0]), curve(t, [0, 0], [0.2, 0], [0.34, 0.16], [0.75, 0.16], [0.95, 0])] } } }; }); }),
    // Mordisco: recoge el cuello, suelta el golpe y sacude
    clip('Mordisco', 0.62, (t) => { const n = curve(t, [0, 6], [0.26, -24], [0.46, 17], [0.62, 12], [1, 6]); const shake = curve(t, [0.46, 0], [0.55, 14], [0.66, -14], [0.77, 9], [0.88, 0]); return { body: [0, curve(t, [0, 0], [0.26, -0.07], [0.46, -0.03], [1, 0]), curve(t, [0, 0], [0.26, -0.14], [0.46, 0.34], [0.7, 0.26], [1, 0])], turn: { ...spine(curve(t, [0, 0], [0.26, -2], [0.46, 2], [1, 0]), shake * 0.25), ...neck(n, shake, 0, curve(t, [0, 0], [0.26, 22], [0.4, -20], [0.48, -8], [1, 0])), ...jaw(curve(t, [0, 5], [0.24, 14], [0.4, 46], [0.47, 2], [0.8, 2], [1, 5])), ...ears(-30), ...tail((d) => [0, -shake * 0.5, 0]) } }; }),
    // Cornada: baja la cabeza y levanta
    clip('Cornada', 0.7, (t) => ({ body: [0, curve(t, [0, 0], [0.28, -0.15], [0.48, -0.02], [1, 0]), curve(t, [0, 0], [0.28, -0.12], [0.48, 0.36], [0.7, 0.28], [1, 0])], turn: { cadera: [curve(t, [0, 0], [0.28, 7], [0.55, -5], [1, 0]), 0, 0], ...spine(curve(t, [0, 0], [0.28, 3], [0.55, -4], [1, 0])), ...neck(curve(t, [0, 6], [0.3, 32], [0.56, -26], [0.75, -8], [1, 6]), 0, 0, curve(t, [0, 0], [0.3, 30], [0.56, -22], [1, 0])), ...ears(-35), ...still(t, 0.6) } })),
    // Embestida: baja el hombro, un tranco y frena
    clip('Embestida', 0.72, (t) => ({ body: [0, curve(t, [0, 0], [0.22, -0.17], [0.42, 0.03], [0.6, -0.12], [1, 0]), curve(t, [0, 0], [0.22, -0.2], [0.46, 0.42], [0.65, 0.38], [1, 0])], turn: { cadera: [curve(t, [0, 0], [0.22, 5], [0.4, -7], [0.6, 6], [1, 0]), 0, 0], ...spine(curve(t, [0, 0], [0.22, 5], [0.42, -4], [0.62, 4], [1, 0])), ...neck(curve(t, [0, 6], [0.22, 22], [0.46, 26], [0.7, 4], [1, 6]), 0, 0, 18), ...ears(-35), ...tail((d) => [curve(t - d * 0.4, [0, 0], [0.25, -8], [0.55, 9], [1, 0]), 0, 0]) }, feet: { di: { at: [0, curve(t, [0.2, 0], [0.33, 0.24], [0.5, 0], [0.72, 0], [0.84, 0.08], [1, 0]), curve(t, [0.2, 0], [0.48, 0.55], [0.72, 0.5], [1, 0])] }, dd: { at: [0, curve(t, [0.26, 0], [0.4, 0.24], [0.56, 0], [0.76, 0], [0.88, 0.08], [1, 0]), curve(t, [0.26, 0], [0.54, 0.45], [0.76, 0.42], [1, 0])] }, ti: { at: [0, curve(t, [0.42, 0], [0.54, 0.12], [0.66, 0], [0.8, 0], [0.9, 0.05], [1, 0]), curve(t, [0.42, 0], [0.66, 0.36], [0.8, 0.34], [1, 0])] }, td: { at: [0, curve(t, [0.46, 0], [0.58, 0.12], [0.7, 0], [0.84, 0], [0.92, 0.05], [1, 0]), curve(t, [0.46, 0], [0.7, 0.3], [0.84, 0.28], [1, 0])] } } })),
    // Coletazo: vuelta completa sobre sí mismo, con la cola por fuera
    clip('Coletazo', 0.8, (t) => { const a = curve(t, [0, 0], [0.16, 26], [0.5, -200], [0.82, -352], [1, -360]); const w = curve(t, [0, 0], [0.16, -9], [0.4, 17], [0.7, 14], [1, 0]); const back = new THREE.Vector3(0, 0, -0.56).applyAxisAngle(new THREE.Vector3(0, 1, 0), a * rad); return { loose: 1, body: [back.x, curve(t, [0, 0], [0.16, -0.12], [0.45, -0.06], [0.8, -0.1], [1, 0]), back.z + 0.56], turn: { cadera: [0, a, 0], ...spine(0, -w * 0.5), ...neck(6, -w * 0.9), ...tail((d) => [curve(t, [0, 0], [0.4, 4], [1, 0]), w * 0.9, 0]) }, feet: Object.fromEntries((['di', 'td', 'dd', 'ti'] as const).map((l, i) => [l, { at: [0, Math.max(0, sin(t, 3, i * 0.25)) * 0.09 * curve(t, [0.12, 0], [0.2, 1], [0.8, 1], [0.95, 0]) - curve(t, [0, 0], [0.16, -0.12], [0.45, -0.06], [0.8, -0.1], [1, 0]), 0] as V3 }])) }; }),
    // Pisotón: alza una pata y la descarga con todo el peso
    clip('Pisoton', 0.9, (t) => ({ body: [curve(t, [0, 0], [0.35, 0.07], [0.6, 0], [1, 0]), curve(t, [0, 0], [0.35, 0.03], [0.5, -0.19], [0.7, -0.13], [1, 0]), curve(t, [0, 0], [0.35, -0.12], [0.5, 0.13], [1, 0])], turn: { cadera: [curve(t, [0, 0], [0.35, -8], [0.5, 7], [0.75, 3], [1, 0]), 0, 0], ...spine(curve(t, [0, 0], [0.35, -4], [0.5, 4], [1, 0])), ...neck(curve(t, [0, 6], [0.35, -16], [0.5, 19], [0.7, 10], [1, 6])), ...jaw(curve(t, [0, 5], [0.4, 34], [0.8, 26], [1, 5])), ...ears(-20), ...tail((d) => [curve(t - d * 0.3, [0, 0], [0.35, -9], [0.55, 8], [1, 0]), 0, 0]) }, feet: { dd: { at: [0, curve(t, [0.05, 0], [0.34, 0.62], [0.4, 0.62], [0.5, 0], [1, 0]), curve(t, [0.05, 0], [0.34, 0.3], [0.5, 0.26], [0.8, 0.2], [1, 0])], bend: curve(t, [0.05, 0], [0.3, 70], [0.46, -20], [0.52, 0]) } } })),
    // Rugido: se planta, junta aire y lo suelta con todo el cuerpo
    clip('Rugido', 1.1, (t) => { const out = curve(t, [0, 0], [0.28, -0.6], [0.42, 1], [0.8, 0.9], [1, 0]); const tremble = sin(t, 14) * curve(t, [0.36, 0], [0.44, 1], [0.8, 0.6], [0.9, 0]); return { body: [0, -0.08 * Math.max(0, out) - 0.03, -0.08 + out * 0.12], turn: { cadera: [out * 5, 0, 0], ...spine(-out * 2, tremble * 0.6), ...neck(-3 - out * 5 + tremble, tremble * 1.2, 0, 8 - out * 16), ...jaw(curve(t, [0, 5], [0.3, 6], [0.42, 48], [0.8, 44], [1, 5]) + tremble * 3), ...ears(-35), ...tail((d) => [6 * out, sin(t, 3, -d) * 7, 0]) }, feet: { di: { at: [0.05, 0, 0.08] }, dd: { at: [-0.05, 0, 0.08] } } }; }),
    clip('Golpeado', 0.45, (t) => { const h = curve(t, [0, 0], [0.18, 1], [0.5, 0.5], [1, 0]); return { body: [-0.05 * h, -0.09 * h, -0.2 * h], turn: { cadera: [0, -5 * h, 6 * h], ...spine(2 * h, 6 * h, 3 * h), ...neck(-10 * h + 6, 15 * h, 8 * h), ...jaw(26 * h), ...ears(-38 * h), ...tail((d) => [0, 14 * curve(t - d * 0.6, [0, 0], [0.22, 1], [1, 0]), 0]) }, feet: { di: { at: [0, Math.max(0, sin(t, 1)) * 0.06, -0.12 * h] }, ti: { at: [0, 0, -0.08 * h] } } }; }),
    clip('Guardia', 1.6, (t) => ({ body: [0, -0.24 + sin(t) * 0.008, -0.1], turn: { ...spine(-1), ...neck(20 + sin(t) * 1.5, 0, 0, 10), ...jaw(16 + sin(t, 2) * 3), ...ears(-40), ...tail((d) => [4, sin(t, 1, -d) * 5, 0]) }, feet: { di: { at: [0.06, 0, 0.1] }, dd: { at: [-0.06, 0, 0.1] }, ti: { at: [0.04, 0, 0] }, td: { at: [-0.04, 0, 0] } } })),
    clip('Esquiva', 0.42, (t) => { const h = curve(t, [0, 0], [0.45, 1], [1, 0]); return { loose: h, body: [0, 0.17 * h - curve(t, [0, 0], [0.12, 0.1], [0.3, 0], [0.85, 0], [0.95, 0.07], [1, 0]), 0], turn: { cadera: [0, 0, -10 * h], ...spine(-2 * h, curve(t, [0, 0], [0.4, -8], [1, 0]), -2 * h), ...neck(4, curve(t, [0, 0], [0.4, -8], [1, 0])), ...ears(-25), ...tail((d) => [0, 12 * curve(t - d * 0.6, [0, 0], [0.5, 1], [1, 0]), 0]) }, feet: { di: { at: [0, 0.14 * h, 0], bend: 40 * h }, dd: { at: [0, 0.14 * h, 0], bend: 40 * h }, ti: { at: [0, 0.12 * h, 0.06 * h], bend: 30 * h }, td: { at: [0, 0.12 * h, 0.06 * h], bend: 30 * h } } }; }),
    clip('Saltar', 0.8, (t) => ({ loose: 1, turn: { cadera: [-13, 0, 0], ...spine(-3), ...neck(4), ...jaw(12), ...ears(-25), ...tail((d) => [6 + sin(t, 1, -d) * 4, 0, 0]) }, feet: { di: { at: [0, 0.24, 0.22], bend: 55 }, dd: { at: [0, 0.18, 0.28], bend: 50 }, ti: { at: [0, 0.02, -0.34], bend: 45 }, td: { at: [0, 0.05, -0.3], bend: 45 } } })),
    clip('Caer', 0.8, (t) => ({ loose: 1, turn: { cadera: [12, 0, 0], ...spine(3), ...neck(-6), ...jaw(12), ...ears(20), ...tail((d) => [-9 + sin(t, 1, -d) * 5, 0, 0]) }, feet: { di: { at: [0, 0.03, 0.17], bend: -15 }, dd: { at: [0, 0.05, 0.14], bend: -15 }, ti: { at: [0, 0.2, 0.18], bend: 30 }, td: { at: [0, 0.17, 0.22], bend: 30 } } })),
    clip('Aterrizar', 0.34, (t) => { const h = curve(t, [0, 0.5], [0.35, 1], [1, 0]); return { body: [0, -0.23 * h, 0.03 * h], turn: { ...spine(3 * h), ...neck(6 - 14 * h), ...jaw(18 * h), ...tail((d) => [9 * h, 0, 0]) } }; }),
    // Agarre: muerde, tira hacia atrás y sacude con el cuello
    clip('Presa', 1.7, (t) => { const s = curve(t, [0.26, 0], [0.36, 1], [0.47, -1], [0.58, 1], [0.68, -1], [0.8, 1.2], [0.92, 0]); return { body: [0, curve(t, [0, 0], [0.14, -0.1], [0.3, -0.17], [0.75, -0.17], [1, 0]), curve(t, [0, 0], [0.12, 0.3], [0.3, 0.05], [0.8, -0.05], [1, 0])], turn: { cadera: [4, s * -4, 0], ...spine(3, s * 5, s * 2), ...neck(curve(t, [0, 6], [0.14, 24], [0.75, 20], [0.86, -8], [1, 6]), s * 15, s * 8, curve(t, [0, 0], [0.14, 6], [0.75, 2], [1, 0])), ...jaw(curve(t, [0, 40], [0.13, 40], [0.18, 9], [0.8, 9], [0.86, 34], [1, 5])), ...ears(-38), ...tail((d) => [3, -s * 6, 0]) }, feet: { di: { at: [0.05, 0, 0.15] }, dd: { at: [-0.05, 0, 0.15] }, ti: { at: [0.04, 0, 0.12] }, td: { at: [-0.04, 0, 0.12] } } }; }),
    // Victoria: se sienta y aúlla
    clip('Aullido', 3, (t) => { const h = curve(t, [0, 0], [0.18, 1], [0.86, 1], [1, 0]); const c = curve(t, [0.16, 0], [0.32, 1], [0.76, 1], [0.88, 0]); return { body: [0, -0.5 * h, 0.1 * h], turn: { cadera: [-38 * h, 0, 0], ...spine(-2 * h), cuello_a: [-6 * c + 16 * h, 0, 0], cuello_b: [-14 * c + 8 * h, sin(t, 2) * 3 * c, 0], craneo: [-26 * c + 8 * h, 0, 0], ...jaw(5 + 25 * c + sin(t, 9) * 2 * c), ...ears(-35 * c), ...tail((d, i) => [(i < 3 ? 14 : -4) * h, sin(t, 3, -d) * 8 * h, 0]) }, feet: { ti: { at: [0.07 * h, 0, 0.2 * h] }, td: { at: [-0.07 * h, 0, 0.2 * h] } } }; }),
    // Derrota: le fallan las patas y se deja caer de lado
    clip('Derrota', 1.5, (t) => { const f = curve(t, [0.12, 0], [0.34, 0.25], [0.62, 1], [1, 1]); const g = curve(t, [0, 0], [0.3, 1], [0.6, 0.6], [1, 0.5]); return { loose: curve(t, [0.15, 0], [0.45, 1], [1, 1]), body: [-0.22 * f, -0.06 * g - 0.66 * f, 0], turn: { cadera: [0, 0, 84 * f], ...spine(3 * g, 0, 1.5 * f), ...neck(10 * g + 6 * f, 5 * f, 4 * f), ...jaw(8 + 14 * f), ...ears(-10), ...tail((d) => [6 * g, 4 * f, 0]) }, feet: { di: { at: [-0.1 * f, 0.2 * g, 0.16 * f], bend: 45 * g }, dd: { at: [0, 0.12 * g, 0.26 * f], bend: 35 * g }, ti: { at: [-0.1 * f, 0.16 * g, 0.14 * f], bend: 35 * g }, td: { at: [0, 0.1 * g, 0.05 * f], bend: 30 * g } } }; }),
    clip('Sacudida', 1.2, (t) => { const s = sin(t, 7) * curve(t, [0.05, 0], [0.2, 1], [0.6, 1], [0.75, 0]); const o = curve(t, [0.6, 0], [0.75, 1], [0.95, 0.8], [1, 0]); return { body: [0, -0.07 + 0.02 * o, 0], turn: { cadera: [0, 0, s * 5], ...spine(-o * 2, 0, -s * 7), ...neck(8 - 14 * o, 0, s * 10, 4 - 14 * o), ...jaw(6 + 42 * o), ...ears(s * 25 - 20), ...tail((d) => [0, sin(t, 7, -d) * 12 * curve(t, [0.1, 0], [0.25, 1], [0.65, 1], [0.8, 0]), 0]) } }; }),
  ];
  const definition = {
    id: 'nevasca_cerro', name: 'Nevasca, la Que Baja del Cerro', universe: 'Copa de la Última Campana', voice: 'criatura', description: 'Cada invierno falta una oveja y nadie sube a preguntar. Este año bajó ella. Camina sin hacer ruido y donde pisa queda hielo hasta la primavera.',
    personality: 'salvaje', ai_profile: 'berserker', fighting_style: 'bestia', entrance: 'relampago', entrance_line: '...', traits: ['cazador', 'furia'], grapples: ['mordida'], finisher: 'r_mordida', finisher_name: 'Primera Nevada',
    stats: { health: 13000, mana: 3800, stamina: 9600, strength: 1020, speed: 960, defense: 800, agility: 930, intelligence: 760 }, combat: { aggression: 86, defensive_behavior: 30, preferred_distance: 'close', combat_intelligence: 64 },
    visual: { primaryColor: '#8fa3b8', secondaryColor: '#eef4f8', accentColor: '#c9f3ff', auraColor: '#7ff0ff', weapon: 'none', element: 'hielo', element2: 'cristal', bulk: 1.1 },
    transformations: [
      { id: 'viento_blanco', name: 'Viento Blanco', hpThreshold: 0.62, powerMultiplier: 1.26, speedMultiplier: 1.2, defenseMultiplier: 1.1, healPercent: 0.04, scaleBoost: 1.06, auraColor: '#a5f3fc', fx: { accesorios: [], aura: 'cristales', particulas: 'cristal:tormenta', entrada: 'cristal:estallido', pose: 'agazapado', colores: ['#a5f3fc', '#ffffff'] } },
      { id: 'noche_polar', name: 'Noche Polar', hpThreshold: 0.3, powerMultiplier: 1.54, speedMultiplier: 1.28, defenseMultiplier: 1.18, healPercent: 0.06, scaleBoost: 1.2, auraColor: '#6d83ff', trigger: 'furia', cost: 'consume', fx: { accesorios: [], aura: 'cristal:orbita', particulas: 'estrella:caida', entrada: 'cristal:pilar', pose: 'agazapado', colores: ['#6d83ff', '#c9f3ff'] } } ],
    abilities: [
      { id: 'zarpa_helada', name: 'Zarpa Helada', description: 'Se siente frío. Después se siente todo lo demás.', category: 'melee', damage: 700, damageType: 'ice', range: 5.4, cooldown: 3.4, mana_cost: 80, effects: [{ type: 'knockback', force: 11 }], visual: { animation: 'flying_knee', color: '#c9f3ff', fx: { forma: 'garras', impacto: 'cristales', elemento: 'hielo' } } },
      { id: 'carambanos', name: 'Carámbanos', description: 'Se sacude y salen volando.', category: 'projectile', damage: 620, damageType: 'ice', range: 20, cooldown: 4.4, mana_cost: 130, effects: [{ type: 'time_slow', duration: 1.4, multiplier: 0.7 }], visual: { animation: 'cast', color: '#7ff0ff', fx: { forma: 'cristal:abanico', impacto: 'cristales', elemento: 'cristal' } } },
      { id: 'pisada', name: 'Donde Pisa', description: 'El suelo se congela con el rival encima.', category: 'aoe', target: 'area', damage: 1060, damageType: 'ice', range: 7.5, radius: 6.5, cooldown: 10, mana_cost: 250, effects: [{ type: 'freeze', duration: 1.6, multiplier: 0.5 }], visual: { animation: 'slam', effect: 'frost_nova', color: '#a5f3fc', fx: { forma: 'espinas', carga: 'suelo', impacto: 'cristales', elemento: 'hielo' } } },
      { id: 'acecho', name: 'No Está', description: 'La nieve se levanta y ella ya no está ahí.', category: 'teleport', target: 'self', cooldown: 10, mana_cost: 150, condition: 'enemy_far', effects: [{ type: 'teleport' }, { type: 'invisibility', duration: 1.8 }], visual: { animation: 'vibrate', color: '#ffffff', fx: { elemento: 'hielo' } } },
      { id: 'aliento', name: 'Aliento de Cumbre', description: 'Lo que respira allá arriba no debería respirarse.', category: 'magic', damage: 1450, damageType: 'ice', range: 17, cooldown: 14, mana_cost: 420, powerScale: 1.36, minStage: 1, effects: [{ type: 'time_slow', duration: 2, multiplier: 0.55 }], visual: { animation: 'cast', gesto: 'rugido', color: '#a5f3fc', fx: { forma: 'serpiente', carga: 'succion', impacto: 'cristales', elemento: 'hielo' } } },
      { id: 'avalancha', name: 'La Montaña Completa', description: 'No bajó sola.', category: 'aoe', target: 'area', damage: 2050, damageType: 'ice', range: 16, radius: 8.5, cooldown: 23, mana_cost: 700, powerScale: 1.7, minStage: 2, effects: [{ type: 'knockback', force: 18 }], visual: { animation: 'slam', color: '#6d83ff', fx: { forma: 'escombros', carga: 'suelo', impacto: 'cristales', elemento: 'hielo' } } },
    ],
    model: { file: 'models/nevasca.glb', height: 1.78, animations: { reposo: 'Reposo', caminar: { clip: 'Trote', pace: 2.6 }, correr: { clip: 'Galope', pace: 8.4 }, saltar: 'Saltar', caer: 'Caer', aterrizar: 'Aterrizar', esquivar: 'Esquiva', bloquear: 'Guardia', golpeado: 'Golpeado', ataque: 'Zarpazo derecho', tecnica: 'Rugido', transformar: 'Sacudida', agarre: 'Presa', victoria: 'Aullido', derrota: 'Derrota',
      'tecnica:zarpa_helada': 'Embestida', 'tecnica:carambanos': 'Sacudida', 'tecnica:pisada': 'Pisoton', 'tecnica:acecho': 'Esquiva', 'tecnica:avalancha': 'Pisoton', 'golpe:claw': 'Zarpazo derecho', 'golpe:double_claw': 'Zarpazo izquierdo', 'golpe:pounce': 'Embestida', 'golpe:headbutt': 'Cornada', 'golpe:tackle': 'Embestida', 'golpe:low_kick': 'Mordisco', 'golpe:haymaker': 'Coletazo', 'golpe:knee': 'Mordisco', 'golpe:coletazo': 'Coletazo', 'golpe:azote_cola': 'Coletazo', 'golpe:aguijon_cola': 'Coletazo', 'agarre:cola_azote': 'Coletazo' }, forms: { viento_blanco: { materials: { rayas: { emissive: '#4fd8f5', glow: 1.8 }, pelaje: { color: '#8ea6bd' } } }, noche_polar: { materials: { pelaje: { color: '#1c2447' }, vientre: { color: '#3a4a86' }, rayas: { emissive: '#8ea2ff', glow: 3 }, hielo: { color: '#8ea2ff', emissive: '#4a5cff', glow: 1.2 }, ojos: { emissive: '#ffffff', glow: 5 } } } } },
  };
  return pack(definition, { 'models/nevasca.glb': await glb(root, clips), 'voices/entrada.wav': growl(1.6, 84), 'voices/transformacion.wav': growl(1.8, 66), 'voices/golpeado.wav': growl(0.32, 190), 'voices/victoria.wav': growl(1.9, 104), 'voices/derrota.wav': growl(1.2, 58) });
}

// ---------- Carancho: ave de rapiña con la cara de hueso, piel continua y plumas gastadas ----------
async function carancho(): Promise<[string, Files]> {
  const rig = esqueleto();
  const [down, bone, feather, cover, tip, beak, eye, ruff, hole] = [mat('plumon', '#2e2622', 0.9, 0.02), mat('hueso', '#e4d9c0', 0.55, 0.05), mat('remera', '#1b1614', 0.7, 0.06), mat('cubierta', '#4a3a30', 0.8, 0.03), mat('punta', '#b9a27c', 0.7, 0), mat('pico', '#3a332e', 0.35, 0.3), mat('ojos', '#ff9a3c', 0.3, 0, 3.4), mat('gorguera', '#efe6d4', 0.9, 0), mat('cuenca', '#0c0908', 0.9, 0)];
  for (const m of [feather, cover, tip, ruff]) m.side = THREE.DoubleSide;
  const root = new THREE.Group(); root.add(rig.list[0]); root.updateMatrixWorld(true);
  const bound = new THREE.Skeleton(rig.list);
  const names = rig.list.map((b) => b.name);
  const skin = grow(rig, 0.023, carne(), [-2.3, 0, -2.0], [4.6, 2.3, 2.9]);
  for (const m of split(skin, { plumon: down, hueso: bone, pico: beak }, (p) => (p.y > 1.74 && Math.abs(p.x) < 0.2 && p.z > 0.3 ? 'hueso' : p.y < 0.4 && p.z > -0.5 && Math.abs(p.x) < 0.4 ? 'pico' : 'plumon'), bound)) root.add(m);
  const hard = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (m: THREE.Material, geo: THREE.BufferGeometry, at: V3, rot: V3, on: string) => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot.map((r) => r * rad) as V3))), new THREE.Vector3(1, 1, 1)));
    const n = g.attributes.position.count; const b = names.indexOf(on);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [b, 0, 0, 0]).flat(), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
    hard.set(m, [...(hard.get(m) ?? []), g]);
  };
  const hook = (r: number, len: number, curl: number) => { const g = new THREE.ConeGeometry(r, len, 10, 10).translate(0, len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) / len; p.setZ(i, p.getZ(i) + u * u * curl); } g.computeVertexNormals(); return g; };
  put(beak, hook(0.056, 0.3, 0.11).scale(0.8, 1, 1.05), [0, 2.075, 0.75], [92, 0, 0], 'craneo'); put(beak, hook(0.036, 0.2, -0.015).scale(0.85, 1, 0.7), [0, 2.005, 0.74], [92, 0, 0], 'quijada');
  for (const x of [-1, 1]) { put(hole, ball(0.042, 0.55, 0.95, 1.1), [0.074 * x, 2.112, 0.67], [6, x * 18, 0], 'craneo'); put(eye, ball(0.017, 0.7, 0.9, 1), [0.094 * x, 2.112, 0.678], [6, x * 18, 0], 'craneo'); put(hole, ball(0.013, 0.5, 0.7, 1.6), [0.036 * x, 2.088, 0.83], [8, x * 10, 0], 'craneo'); put(bone, hook(0.02, 0.17, 0.05), [0.05 * x, 2.16, 0.57], [-70, 0, -x * 12], 'craneo'); }
  // Costillas por fuera, vértebras a lo largo del cuello y placas en los hombros
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) put(bone, new THREE.TorusGeometry(0.215 - i * 0.012, 0.0125, 7, 18, 1.75).rotateY(Math.PI / 2), [0.03 * x, 1.37 - i * 0.032, 0.21 - i * 0.075], [-100 + i * 4, x * 22, x * 14], i < 3 ? 'torax' : 'lomo_a');
  put(bone, ball(0.034, 0.7, 3.4, 0.8), [0, 1.27, 0.345], [-24, 0, 0], 'torax');
  for (let i = 0; i < 6; i++) { const u = i / 5; put(bone, hook(0.02, 0.07 - i * 0.004, -0.02), [0, 1.72 + u * 0.33, 0.385 + u * 0.1], [-72, 0, 0], u < 0.35 ? 'cuello_b' : 'cuello_c'); }
  for (let i = 0; i < 7; i++) put(bone, hook(0.026 - i * 0.002, 0.13 - i * 0.012, -0.05), [0, 1.62 - i * 0.075, 0.05 - i * 0.1], [-52, 0, 0], i < 3 ? 'torax' : i < 5 ? 'lomo_a' : 'cadera');
  for (const [l, x] of LADOS) { put(bone, ball(0.1, 1.35, 0.5, 0.95), [0.24 * x, 1.63, 0.08], [0, 0, x * 14], `ala_a_${l}`); put(bone, new THREE.CapsuleGeometry(0.03, 0.34, 4, 10), [0.44 * x, 1.665, 0.04], [0, x * -16, 90 - x * 14], `ala_a_${l}`); put(bone, new THREE.CapsuleGeometry(0.024, 0.4, 4, 10), [0.88 * x, 1.735, 0.035], [0, x * 16, 90 - x * 10], `ala_b_${l}`); put(bone, hook(0.026, 0.2, 0.08), [1.14 * x, 1.77, 0.12], [40, 0, -x * 20], `ala_c_${l}`); }
  for (const [l, x] of LADOS) for (const [dx, dz, r] of [[-0.065, 0.105, 0], [0, 0.135, 0], [0.065, 0.105, 0], [0, -0.095, 180]] as const) put(beak, hook(0.022, 0.13, r ? 0.05 : -0.05), [(0.17 + dx) * x, 0.072, -0.18 + dz], [r ? -112 : 112, 0, 0], `garra_${l}`);
  const fur = plumaje(names);
  for (const [m, list] of [[feather, fur.remera], [cover, fur.cubierta], [tip, fur.punta], [ruff, fur.gorguera], ...hard] as Array<[THREE.Material, THREE.BufferGeometry[]]>) { const o = new THREE.SkinnedMesh(mergeGeometries(list)!, m); o.name = m.name; root.add(o); o.bind(bound, new THREE.Matrix4()); }

  // ---------- Animaciones ----------
  const clip = (name: string, seconds: number, pose: (t: number) => Gesto) => hornear(rig, name, seconds, pose);
  const UP = 0.5; // siempre va suspendida: las garras cuelgan a medio metro del suelo
  const neck = (x: number, y = 0, head = -x * 1.4): Record<string, V3> => ({ cuello_a: [x, y, 0], cuello_b: [x, y, 0], cuello_c: [x * 0.8, y, 0], craneo: [head, y, 0] });
  const jaw = (a: number): Record<string, V3> => ({ quijada: [a, 0, 0] });
  const hang = (t: number, s = 1) => patas([12 + sin(t, s) * 4, 0, 4], [18, 0, 0], [-14, 0, 0], [35 + sin(t, s, 0.2) * 8, 0, 0], sin(t, s, 0.3) * 4);
  const tuck = patas([62, 0, 2], [38, 0, 0], [-30, 0, 0], [58, 0, 0]);
  const strike = (k: number) => patas([12 - 88 * k, 0, 8 * k], [18 - 10 * k, 0, 0], [-14 + 20 * k, 0, 0], [35 - 75 * k, 0, 0], 10 * k);
  const trail = (t: number, s = 1, a = 6) => cola((d) => [4 + sin(t, s, -d) * a, sin(t, 1, -d * 1.4) * 3, 0]);
  const beat = (t: number, n: number, power = 1, lift = 6) => aleteo(t * n, power, lift);
  const clips = [
    clip('Suspendida', 1.7, (t) => ({ body: [0, UP + empuje(t * 2) * 0.055, 0], turn: { cadera: [-6 + sin(t, 2) * 1.5, 0, 0], ...neck(3 + sin(t, 2, 0.15) * 2, sin(t) * 3), ...jaw(4), ...beat(t, 2, 0.85), ...hang(t, 2), ...trail(t, 2) } })),
    clip('Avanza', 1.3, (t) => ({ body: [0, UP + empuje(t * 2) * 0.06, 0], turn: { cadera: [16 + sin(t, 2) * 2, 0, 0], ...neck(-5 + sin(t, 2, 0.15) * 2, 0, 2), ...jaw(6), ...beat(t, 2, 0.95), ...patas([34, 0, 3], [26, 0, 0], [-20, 0, 0], [45, 0, 0], sin(t, 2) * 3), ...trail(t, 2, 5) } })),
    clip('Vuelo rasante', 0.95, (t) => ({ body: [0, UP - 0.12 + empuje(t * 2) * 0.07, 0], turn: { cadera: [46 + sin(t, 2) * 2, 0, 0], ...neck(-15 + sin(t, 2, 0.15) * 2, 0, 6), ...jaw(8), ...beat(t, 2, 1.05, 2), ...tuck, ...trail(t, 2, 4) } })),
    clip('Vuelo alto', 1.9, (t) => ({ body: [0, UP - 0.3 + empuje(t * 2) * 0.09, 0], turn: { cadera: [30 + sin(t, 2) * 3, 0, 0], ...neck(-10 + sin(t, 2, 0.1) * 2, 0, 4), ...jaw(6), ...beat(t, 2, 1.1), ...patas([48, 0, 3], [32, 0, 0], [-26, 0, 0], [50, 0, 0], sin(t, 2) * 3), ...trail(t, 2, 6) } })),
    // Picada: alas recogidas, cuerpo recto y garras al frente en el último tramo
    clip('Picada', 0.9, (t) => { const k = curve(t, [0, 0], [0.25, 1], [0.72, 1], [1, 0.4]); const g = curve(t, [0.3, 0], [0.62, 1], [1, 1]); return { body: [0, UP - 0.2, 0], turn: { cadera: [30 + 32 * k - g * 40, 0, 0], ...neck(-14 * k + g * 6, 0, 8), ...jaw(8 + g * 26), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 16 + g * 30, 6 * g, -8 + g * 26, 0.62 * k * (1 - g * 0.75), -8))), ...strike(g), ...cola((d) => [-4 * k, 0, 0]) } }; }),
    // Garras: se echa atrás, junta las patas y las clava
    clip('Garras', 0.72, (t) => { const g = curve(t, [0, 0], [0.22, -0.35], [0.46, 1], [0.66, 0.85], [1, 0]); return { body: [0, UP + curve(t, [0, 0], [0.24, 0.28], [0.48, 0.12], [1, 0]), curve(t, [0, 0], [0.22, -0.22], [0.46, 0.38], [0.66, 0.3], [1, 0])], turn: { cadera: [curve(t, [0, -6], [0.24, 14], [0.46, -38], [0.66, -32], [1, -6]), 0, 0], ...neck(curve(t, [0, 3], [0.46, 16], [1, 3])), ...jaw(curve(t, [0, 4], [0.4, 34], [0.7, 26], [1, 4])), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, curve(t, [0, 10], [0.24, 58], [0.5, -4], [1, 10]), curve(t, [0, 0], [0.24, 14], [0.52, -14], [1, 0]), curve(t, [0, 0], [0.28, 20], [0.56, -20], [1, 0]), 0, -10))), ...strike(Math.max(-0.3, g)), ...cola((d) => [curve(t - d * 0.4, [0, 4], [0.3, -8], [0.6, 14], [1, 4]), 0, 0]) } }; }),
    // Aletazo: gira y cruza el ala entera
    ...LADOS.map(([w, x]) => clip(w === 'i' ? 'Aletazo izquierdo' : 'Aletazo derecho', 0.72, (t) => { const y = curve(t, [0, 0], [0.24, 38 * x], [0.5, -66 * x], [0.7, -48 * x], [1, 0]); const o = w === 'i' ? 'd' : 'i'; return { body: [0, UP + curve(t, [0, 0], [0.24, 0.08], [0.5, -0.12], [1, 0]), curve(t, [0, 0], [0.24, -0.15], [0.5, 0.36], [0.7, 0.28], [1, 0])], turn: { cadera: [6, y, curve(t, [0, 0], [0.5, 14 * x], [1, 0])], ...neck(4, -y * 0.2), ...jaw(18), ...ala(w, curve(t, [0, 8], [0.24, 32], [0.5, -12], [1, 8]), curve(t, [0, 0], [0.5, -6], [1, 0]), curve(t, [0, 0], [0.28, 16], [0.55, -14], [1, 0]), 0, 0, curve(t, [0, 0], [0.24, 42], [0.5, -58], [0.7, -46], [1, 0])), ...ala(o as 'i' | 'd', curve(t, [0, 8], [0.5, 34], [1, 8]), 6, 8, 0.25), ...hang(t), ...cola((d) => [4, curve(t - d * 0.5, [0, 0], [0.3, 10 * x], [0.6, -16 * x], [1, 0]), 0]) } }; })),
    clip('Picotazo', 0.55, (t) => ({ body: [0, UP + curve(t, [0, 0], [0.26, 0.1], [0.46, -0.16], [1, 0]), curve(t, [0, 0], [0.26, -0.12], [0.46, 0.34], [0.66, 0.24], [1, 0])], turn: { cadera: [curve(t, [0, -6], [0.26, -16], [0.46, 20], [1, -6]), 0, 0], ...neck(curve(t, [0, 3], [0.26, -26], [0.46, 28], [0.62, 20], [1, 3]), 0, curve(t, [0, -4], [0.26, 40], [0.46, -28], [1, -4])), ...jaw(curve(t, [0, 4], [0.3, 40], [0.46, 3], [1, 4])), ...beat(t, 1, 0.8), ...hang(t), ...trail(t) } })),
    clip('Latigo de cola', 0.8, (t) => { const a = curve(t, [0, 0], [0.18, -28], [0.52, 200], [0.84, 354], [1, 360]); const w = curve(t, [0, 0], [0.2, 10], [0.46, -16], [0.8, -10], [1, 0]); return { body: [0, UP + curve(t, [0, 0], [0.4, 0.14], [1, 0]), curve(t, [0, 0], [0.5, 0.3], [1, 0])], turn: { cadera: [6, a, 0], ...neck(4, w * 0.4), ...jaw(18), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 22, 8, 10, 0.35))), ...tuck, ...cola(() => [2, w, 0]) } }; }),
    // Vendaval: dos aletazos enormes hacia el frente
    clip('Vendaval', 1.1, (t) => { const f = curve(t, [0, 0], [0.2, 1], [0.4, -1], [0.6, 0.9], [0.8, -1], [1, 0]); return { body: [0, UP + 0.25 - f * 0.14, -0.14 * f], turn: { cadera: [-30 + f * 6, 0, 0], ...neck(12 - f * 5), ...jaw(curve(t, [0, 4], [0.38, 44], [0.85, 40], [1, 4])), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 14 + f * 34, f * 12, f * 20, 0, 0, -26 * (1 - f) * 0.7))), ...strike(0.35), ...cola((d) => [10 - f * 10, 0, 0]) } }; }),
    clip('Golpeada', 0.45, (t) => { const h = curve(t, [0, 0], [0.18, 1], [0.5, 0.5], [1, 0]); return { body: [0, UP - 0.12 * h, -0.24 * h], turn: { cadera: [-20 * h, 10 * h, 14 * h], ...neck(-14 * h, 16 * h, 10 * h), ...jaw(34 * h), ...Object.assign({}, ...LADOS.map(([l], i) => ala(l, 10 + (i ? 40 : 18) * h, 14 * h, 20 * h, 0.2 * h))), ...patas([-10 * h, 0, 10 * h], [30 * h, 0, 0], [0, 0, 0], [20, 0, 0], 20 * h), ...cola((d) => [0, 16 * curve(t - d * 0.6, [0, 0], [0.22, 1], [1, 0]), 0]) } }; }),
    // Guardia: se envuelve en las alas
    clip('Manto de alas', 1.6, (t) => ({ body: [0, UP - 0.22 + sin(t) * 0.02, -0.06], turn: { cadera: [6, 0, 0], ...neck(-8, 0, 26), ...jaw(4), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, -16 + sin(t) * 2, -8, -6, 0.12, 0, -78))), ...patas([30, 0, 2], [40, 0, 0], [-40, 0, 0], [30, 0, 0]), ...trail(t) } })),
    // Esquiva: tonel completo
    clip('Tonel', 0.46, (t) => ({ body: [0, UP + curve(t, [0, 0], [0.5, 0.3], [1, 0]), 0], turn: { cadera: [22, 0, curve(t, [0, 0], [0.5, 180], [1, 360])], ...neck(-6), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 6, 0, 0, curve(t, [0, 0], [0.3, 0.8], [0.7, 0.8], [1, 0])))), ...tuck, ...cola(() => [0, 0, 0]) } })),
    clip('Sube', 0.7, (t) => ({ body: [0, UP - 0.1 + empuje(t * 2) * 0.1, 0], turn: { cadera: [-16, 0, 0], ...neck(-4), ...jaw(10), ...beat(t, 2, 1.3), ...hang(t), ...trail(t, 1, 10) } })),
    clip('Cae', 0.9, (t) => ({ body: [0, UP - 0.1, 0], turn: { cadera: [14, sin(t) * 6, sin(t, 1, 0.2) * 10], ...neck(-10, sin(t, 1, 0.3) * 8), ...jaw(24), ...Object.assign({}, ...LADOS.map(([l], i) => ala(l, 48 + sin(t, 2, i * 0.3) * 14, 14, 22, 0.15))), ...patas([-8, 0, 14], [24, 0, 0], [0, 0, 0], [20, 0, 0], sin(t, 2) * 16), ...trail(t, 2, 14) } })),
    clip('Posa', 0.36, (t) => { const h = curve(t, [0, 0.7], [0.35, 1], [1, 0]); return { body: [0, UP - 0.32 * h, 0], turn: { cadera: [-14 * h - 6, 0, 0], ...neck(4), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 40 * h + 6, 10 * h, 16 * h))), ...hang(t), ...trail(t) } }; }),
    // Rapto: clava las garras, sube con el rival colgando y lo suelta
    clip('Rapto', 2.6, (t) => { const g = curve(t, [0, 0], [0.12, 1], [0.6, 1], [0.66, 0], [1, 0]); return { body: [0, UP + empuje(t * 6) * 0.1, 0], turn: { cadera: [curve(t, [0, -6], [0.1, -24], [0.2, -4], [0.6, 6], [0.7, 26], [1, -6]), 0, 0], ...neck(curve(t, [0, 3], [0.14, 16], [0.6, 14], [0.7, 26], [1, 3])), ...jaw(curve(t, [0, 4], [0.1, 40], [0.2, 14], [0.62, 12], [0.7, 42], [1, 4])), ...beat(t, 6, 1.35), ...patas([12 - 20 * g, 0, 6 * g], [18 - 16 * g, 0, 0], [-14 + 14 * g, 0, 0], [35 - 25 * g, 0, 0]), ...trail(t, 6, 8) } }; }),
    clip('Sentencia', 3.2, (t) => { const g = curve(t, [0, 0], [0.1, 1], [0.44, 1], [0.48, 0], [0.62, 0], [0.76, 1.2], [0.9, 1], [1, 1]); const dive = curve(t, [0.56, 0], [0.64, 1], [0.76, 1], [0.82, 0]); return { body: [0, UP - 0.1 * dive, 0], turn: { cadera: [curve(t, [0, -6], [0.1, -24], [0.44, 4], [0.56, 30], [0.66, 74], [0.78, -30], [1, -14]), 0, 0], ...neck(curve(t, [0, 3], [0.14, 16], [0.5, 18], [0.66, -20], [0.8, 14], [1, 20])), ...jaw(curve(t, [0, 4], [0.1, 40], [0.2, 12], [0.7, 12], [0.8, 46], [1, 30])), ...(t > 0.54 && t < 0.8 ? Object.assign({}, ...LADOS.map(([l]) => ala(l, 20 + 20 * (1 - dive), 6, 10, 0.62 * dive))) : beat(t, 7, 1.3)), ...strike(Math.min(1, g * (t > 0.6 ? 1 : 0.25))), ...trail(t, 5, 6) } }; }),
    clip('Grito', 2.4, (t) => { const c = curve(t, [0.1, 0], [0.25, 1], [0.75, 1], [0.9, 0]); return { body: [0, UP + 0.2 * c + empuje(t * 3) * 0.05, 0], turn: { cadera: [-20 * c - 6, 0, 0], ...neck(-9 * c, sin(t, 2) * 5 * c, 4 - 12 * c), ...jaw(4 + 40 * c + sin(t, 12) * 3 * c), ...beat(t, 3, 0.7 + 0.5 * c, 6 + 14 * c), ...strike(0.3 * c), ...trail(t, 3, 8) } }; }),
    // Tormenta: se encoge y estalla con las alas abiertas
    clip('Tormenta', 1.2, (t) => { const c = curve(t, [0, 0], [0.36, 1], [0.5, 0], [1, 0]); const o = curve(t, [0.4, 0], [0.54, 1], [0.85, 0.9], [1, 0]); return { body: [0, UP - 0.12 * c + 0.36 * o, 0], turn: { cadera: [16 * c - 26 * o, 0, 0], ...neck(12 * c - 8 * o, 0, 14 * c - 10 * o), ...jaw(4 + 44 * o), ...Object.assign({}, ...LADOS.map(([l]) => ala(l, 6 - 20 * c + (46 + sin(t, 16) * 3) * o, 10 * o, 16 * o, 0.3 * c, 0, -58 * c - 10 * o))), ...patas([40 * c - 24 * o + 10, 0, 10 * o], [40 * c, 0, 0], [-30 * c, 0, 0], [20, 0, 0]), ...cola((d) => [10 * o - 6 * c, sin(t, 4, -d) * 6 * o, 0]) } }; }),
    // Derrota: pierde el aire, cae y las alas quedan tendidas
    clip('Derrota', 1.6, (t) => { const f = curve(t, [0, 0], [0.22, 0.1], [0.5, 1], [1, 1]); const b = curve(t, [0.46, 0], [0.56, 1], [0.7, 0]); return { body: [0, UP * (1 - f) - 0.86 * f + 0.1 * b, 0], turn: { cadera: [58 * f, 0, 16 * f], ...neck(8 * f, 14 * f, 12 * f), ...jaw(6 + 20 * f), ...ala('i', 8 + 40 * curve(t, [0, 0], [0.3, 1], [0.55, 0]) - 26 * f + 8 * b, -4 * f, -10 * f, 0.12 * f), ...ala('d', 8 + 52 * curve(t, [0, 0], [0.3, 1], [0.6, 0]) + 4 * f, -8 * f, -12 * f, 0.4 * f), ...patas([50 * f, 0, 12 * f], [30, 0, 0], [-20, 0, 0], [40, 0, 0], 12 * f), ...cola((d) => [-9 * f, 5 * f, 0]) } }; }),
  ];
  const definition = {
    id: 'carancho_juez', name: 'Carancho, Juez de los Huesos', universe: 'Copa de la Última Campana', voice: 'criatura', description: 'Llega antes que la muerte y se queda después. Nunca ha empezado una pelea: solo baja cuando ya sabe cómo termina. Que esté inscrito en el torneo tiene preocupados a todos.',
    personality: 'frio', ai_profile: 'tactical', fighting_style: 'rapaz', entrance: 'descenso', entrance_line: 'Todo lo que cae es mío. Tú ya vienes cayendo.', traits: ['alado', 'cazador'], grapples: ['rapto'], finisher: 'r_rapto', finisher_name: 'Veredicto', hate_lines: ['Ya te conté los huesos.', 'Paciencia. Siempre se cansan.'],
    stats: { health: 11600, mana: 5200, stamina: 9800, strength: 910, speed: 930, defense: 660, agility: 940, intelligence: 910 }, combat: { aggression: 72, defensive_behavior: 46, preferred_distance: 'medium', combat_intelligence: 88 },
    flight: { enabled: true, maxAltitude: 11, hoverAltitude: 2, verticalSpeed: 11, energyCostPerSecond: 10, aura: 'torbellino' },
    visual: { primaryColor: '#2e2622', secondaryColor: '#1b1614', accentColor: '#e4d9c0', auraColor: '#ff9a3c', weapon: 'none', element: 'hueso', element2: 'viento' },
    transformations: [
      { id: 'hora_flaca', name: 'La Hora Flaca', hpThreshold: 0.6, powerMultiplier: 1.28, speedMultiplier: 1.18, defenseMultiplier: 1.1, healPercent: 0.04, scaleBoost: 1.06, auraColor: '#ffb86b', fx: { accesorios: [], aura: 'hueso:orbita', particulas: 'pluma:caida', entrada: 'pluma:helice', pose: 'elevacion', colores: ['#ffb86b', '#1b1614'] } },
      { id: 'ultimo_techo', name: 'Sombra sobre el Llano', hpThreshold: 0.3, powerMultiplier: 1.52, speedMultiplier: 1.26, defenseMultiplier: 1.16, healPercent: 0.06, scaleBoost: 1.18, auraColor: '#b7f36b', cost: 'agota', fx: { accesorios: [], aura: 'hueso:tormenta', particulas: 'craneo:ascenso', entrada: 'hueso:pilar', pose: 'rugido', colores: ['#b7f36b', '#e4d9c0'] } } ],
    abilities: [
      { id: 'astilla', name: 'Astilla', description: 'De quién era, no se pregunta.', category: 'projectile', damage: 560, damageType: 'physical', range: 24, cooldown: 3.4, mana_cost: 90, effects: [], visual: { animation: 'cast', color: '#e4d9c0', fx: { forma: 'hueso:recto', impacto: 'huesos', elemento: 'hueso' } } },
      { id: 'plumas', name: 'Plumas de Luto', description: 'Caen despacio hasta que dejan de caer despacio.', category: 'projectile', damage: 920, damageType: 'physical', range: 20, cooldown: 8.5, mana_cost: 210, effects: [{ type: 'time_slow', duration: 1.8, multiplier: 0.7 }], visual: { animation: 'cast', color: '#b9a27c', fx: { forma: 'pluma:lluvia', impacto: 'tajos', elemento: 'viento' } } },
      { id: 'golpe_alas', name: 'Aire de Tumba', description: 'Dos aletazos y se apagan las velas.', category: 'magic', damage: 560, damageType: 'arcane', range: 13, cooldown: 8, mana_cost: 150, effects: [{ type: 'knockback', force: 15 }], visual: { animation: 'cast', color: '#b9a27c', fx: { forma: 'aletazo', elemento: 'viento' } } },
      { id: 'osario', name: 'Se Levanta la Sesión', description: 'Los que perdieron antes que tú salen a mirar.', category: 'aoe', target: 'area', damage: 1180, damageType: 'dark', range: 12, radius: 7, cooldown: 10.5, mana_cost: 300, effects: [{ type: 'bind', duration: 1.2 }], visual: { animation: 'clap', color: '#e4d9c0', fx: { forma: 'manos', carga: 'suelo', impacto: 'huesos', elemento: 'hueso' } } },
      { id: 'corriente', name: 'Corriente Caliente', description: 'Sube en círculos y espera su momento.', category: 'buff', target: 'self', cooldown: 15, mana_cost: 180, effects: [{ type: 'increase_damage', duration: 8, multiplier: 1.22 }, { type: 'regeneration', duration: 6, healPerSecond: 90 }], visual: { animation: 'cast', color: '#ff9a3c', fx: { forma: 'anillos', elemento: 'viento' } } },
      { id: 'crias_tornado', name: 'Embudo de Polvo', description: 'Dos remolinos que salen a buscar.', category: 'magic', damage: 980, damageType: 'arcane', range: 24, cooldown: 14, mana_cost: 320, minStage: 1, effects: [{ type: 'knockback', force: 8 }], visual: { animation: 'cast', color: '#b9a27c', fx: { forma: 'tornado', elemento: 'viento' } } },
      { id: 'sentencia', name: 'Sentencia Firme', description: 'Un costillar entero cae del cielo y se cierra.', category: 'magic', damage: 2100, damageType: 'dark', range: 20, cooldown: 22, mana_cost: 700, powerScale: 1.7, minStage: 2, effects: [{ type: 'curse', duration: 4, ratio: 0.25 }], visual: { animation: 'cast', color: '#b7f36b', fx: { forma: 'hueso:lluvia', carga: 'runas', impacto: 'huesos', elemento: 'hueso' } } },
    ],
    model: { file: 'models/carancho.glb', height: 2.4, drive: 'clips', hands: false, animations: { reposo: 'Suspendida', caminar: { clip: 'Avanza', pace: 4 }, correr: { clip: 'Vuelo rasante', pace: 10 }, volar: 'Vuelo alto', saltar: 'Sube', caer: 'Cae', aterrizar: 'Posa', esquivar: 'Tonel', bloquear: 'Manto de alas', golpeado: 'Golpeada', ataque: 'Garras', tecnica: 'Vendaval', definitiva: 'Tormenta', transformar: 'Tormenta', agarre: 'Rapto', victoria: 'Grito', derrota: 'Derrota',
      'agarre:r_rapto': 'Sentencia', 'golpe:picada': 'Picada', 'golpe:garras': 'Garras', 'golpe:aletazo': 'Aletazo derecho', 'golpe:revez_ala': 'Aletazo izquierdo', 'golpe:picotazo': 'Picotazo', 'golpe:latigo_cola': 'Latigo de cola', 'golpe:coletazo': 'Latigo de cola', 'golpe:azote_cola': 'Latigo de cola', 'golpe:aguijon_cola': 'Latigo de cola' }, forms: { hora_flaca: { materials: { punta: { emissive: '#ff9a3c', glow: 1.4 } } }, ultimo_techo: { materials: { punta: { emissive: '#b7f36b', glow: 3 }, ojos: { emissive: '#d9ff9e', glow: 5 }, hueso: { color: '#dff2c0', emissive: '#6b8f3a', glow: 0.35 }, cubierta: { color: '#1f1a18' } } } } },
  };
  return pack(definition, { 'models/carancho.glb': await glb(root, clips), 'voices/entrada.wav': growl(1.5, 260), 'voices/transformacion.wav': growl(1.8, 180), 'voices/golpeado.wav': growl(0.3, 430), 'voices/victoria.wav': growl(1.7, 300), 'voices/derrota.wav': growl(1.1, 160) });
}

function pack(raw: Record<string, unknown>, files: Files): [string, Files] {
  const r = validateAndNormalizeCharacter(raw);
  if (!r.data) throw new Error(`${raw.id as string}: ${r.errors.join('; ')}`);
  // Los sonidos se reconocen por el nombre del archivo: se anotan antes de empaquetar
  const sounds = Object.fromEntries(Object.keys(files).filter((p) => p.endsWith('.wav')).map((p) => [p.split('/')[1].slice(0, -4), p]));
  const zip = writePackage({ ...r.data, sounds }, files, { author: 'Ultimate Battle Arena', license: 'Original del juego: se puede usar y modificar' });
  const report = readPackage(zip);
  console.log(`\n${r.data.name} · ${(zip.length / 1024).toFixed(0)} KB · ${report.model?.triangles} triángulos`);
  for (const f of report.findings) console.log(`  [${f.level}] ${f.text}`);
  if (!report.ok) throw new Error('El paquete no es válido');
  return [`competidores/${r.data.id}.uba`, { zip }];
}

for (const make of [anselmo, nevasca, carancho]) { const [path, { zip }] = await make(); writeFileSync(path, zip); }
