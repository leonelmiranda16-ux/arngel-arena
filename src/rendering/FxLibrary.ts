/** Biblioteca de efectos por piezas: cualquier "pieza:movimiento" es un efecto distinto. */
import * as THREE from 'three';

const star = () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.09 : 0.22;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
};
const bolt = () => {
  const s = new THREE.Shape();
  s.moveTo(0.04, 0.3); s.lineTo(-0.1, -0.02); s.lineTo(0, -0.02); s.lineTo(-0.05, -0.3); s.lineTo(0.11, 0.05); s.lineTo(0.01, 0.05);
  return new THREE.ShapeGeometry(s);
};

export const PIECES = {
  espada: () => new THREE.ConeGeometry(0.07, 0.8, 4).scale(1, 1, 0.3),
  cristal: () => new THREE.OctahedronGeometry(0.16).scale(0.6, 1.9, 0.6),
  orbe: () => new THREE.IcosahedronGeometry(0.14, 1),
  anillo: () => new THREE.TorusGeometry(0.17, 0.025, 8, 24),
  llama: () => new THREE.ConeGeometry(0.13, 0.5, 7, 1, true),
  hoja: () => new THREE.CircleGeometry(0.15, 5).scale(0.5, 1.4, 1),
  hueso: () => new THREE.CapsuleGeometry(0.045, 0.34, 3, 8),
  lanza: () => new THREE.CylinderGeometry(0.004, 0.05, 0.85, 6),
  engranaje: () => new THREE.TorusGeometry(0.15, 0.055, 4, 8),
  pergamino: () => new THREE.PlaneGeometry(0.17, 0.36),
  escudo: () => new THREE.CircleGeometry(0.22, 6),
  pluma: () => new THREE.ConeGeometry(0.08, 0.55, 3).scale(1, 1, 0.15),
  roca: () => new THREE.DodecahedronGeometry(0.15),
  estrella: star,
  ojo: () => new THREE.SphereGeometry(0.13, 14, 8).scale(1.5, 0.7, 0.5),
  rayo: bolt,
} satisfies Record<string, () => THREE.BufferGeometry>;

export type Piece = keyof typeof PIECES;
export const MOTIONS = ['orbita', 'ascenso', 'caida', 'helice', 'pulso', 'abanico', 'cinturon', 'tormenta', 'suelo', 'cupula'] as const;
export const LAYOUTS = ['abanico', 'orbita', 'corona', 'hombros', 'brazos', 'halo', 'cola', 'circulo'] as const;
export const PATHS = ['recto', 'arco', 'helice', 'boomerang', 'lluvia', 'estallido', 'convergencia', 'pilar', 'orbita', 'zigzag'] as const;
export const POSES = ['rugido', 'meditar', 'brazos_al_cielo', 'punos_cruzados', 'rodilla', 'desafio', 'alzar_arma', 'encorvado', 'cruz', 'saludo', 'agazapado', 'elevacion'] as const;

const names = Object.keys(PIECES) as Piece[];
const combine = (second: readonly string[]) => names.flatMap((p) => second.map((s) => `${p}:${s}`));
export const AURA_EFFECTS = combine(MOTIONS);
export const ACCESSORIES = ['alas', ...combine(LAYOUTS)];
export const PATH_EFFECTS = combine(PATHS);

export function parts(effect: string): [Piece, string] {
  const [p, m] = effect.split(':');
  return [(p in PIECES ? p : 'orbe') as Piece, m];
}

const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const TAU = Math.PI * 2;

/** Coloca la copia i de n para un movimiento de aura (se repite sin fin). */
export function placeMotion(o: THREE.Object3D, motion: string, i: number, n: number, time: number): void {
  const a = (i / n) * TAU;
  const t = (time * (0.3 + rnd(i, 1) * 0.3) + rnd(i, 2)) % 1;
  o.rotation.set(0, -a, 0);
  o.scale.setScalar(1);
  const ring = (r: number, y: number, spin: number) => o.position.set(Math.cos(a + time * spin) * r, y, Math.sin(a + time * spin) * r);
  switch (motion) {
    case 'orbita': ring(1.15, 1.2 + Math.sin(time * 2 + i) * 0.35, 1.3); break;
    case 'ascenso': ring(0.4 + rnd(i, 3) * 0.8, t * 3, 0.2); o.scale.setScalar(Math.sin(t * Math.PI) * 1.2); break;
    case 'caida': ring(0.5 + rnd(i, 3) * 1.3, (1 - t) * 3.4, 1); o.rotation.set(time * 2 + i, time + i, 0); o.scale.setScalar(Math.sin(t * Math.PI)); break;
    case 'helice': o.position.set(Math.cos(a * 3 + time * 3) * 0.8, (i / n) * 2.8, Math.sin(a * 3 + time * 3) * 0.8); o.rotation.z = 0.5; break;
    case 'pulso': ring(0.3 + t * 1.7, 0.4 + rnd(i, 4) * 1.6, 0); o.scale.setScalar((1 - t) * 1.3); o.rotation.z = -Math.PI / 2; break;
    case 'abanico': o.position.set(Math.cos(Math.PI * (i / (n - 1))) * 1.3, 1.3 + Math.sin(Math.PI * (i / (n - 1))) * 1.1, -0.55); o.rotation.set(0, 0, Math.PI * (i / (n - 1)) - Math.PI / 2 + Math.sin(time * 2) * 0.08); break;
    case 'cinturon': ring(0.95 + (i % 2) * 0.2, 0.95 + (i % 3) * 0.08, -2.4); o.rotation.z = Math.PI / 2.4; break;
    case 'tormenta': o.position.set((rnd(i, Math.floor(time * 7)) - 0.5) * 2.6, rnd(i + 9, Math.floor(time * 7)) * 2.8, (rnd(i + 3, Math.floor(time * 7)) - 0.5) * 2.6); o.rotation.set(i, time * 5, i); break;
    case 'suelo': ring(0.5 + (i % 4) * 0.45, 0.08, i % 2 ? 0.8 : -0.8); o.rotation.set(-Math.PI / 2, 0, a + time); break;
    default: {
      const y = rnd(i, 5);
      const r = Math.sqrt(1 - y * y) * 1.6;
      o.position.set(Math.cos(a + time * 0.6) * r, 0.2 + y * 2.6, Math.sin(a + time * 0.6) * r);
      o.lookAt(0, 1.2, 0);
    }
  }
}

/** Piezas fijas al cuerpo: el reemplazo de las alas. */
export function placeLayout(o: THREE.Object3D, layout: string, i: number, n: number, time: number): void {
  const k = n > 1 ? i / (n - 1) : 0.5;
  const side = i % 2 ? 1 : -1;
  const row = Math.floor(i / 2);
  const bob = Math.sin(time * 2.4 + i * 0.7) * 0.06;
  o.rotation.set(0, 0, 0);
  o.scale.setScalar(1);
  switch (layout) {
    case 'abanico': o.position.set(side * (0.45 + row * 0.22), 1.95 - row * 0.28 + bob, -0.45); o.rotation.z = -side * (0.5 + row * 0.35); o.scale.setScalar(1.35 - row * 0.12); break;
    case 'orbita': { const a = (i / n) * TAU + time * 1.6; o.position.set(Math.cos(a) * 0.9, 1.15 + bob, Math.sin(a) * 0.9); o.rotation.y = -a; break; }
    case 'corona': { const a = (i / n) * TAU + time * 0.7; o.position.set(Math.cos(a) * 0.34, 2.42 + bob, Math.sin(a) * 0.34); o.rotation.y = -a; o.scale.setScalar(0.55); break; }
    case 'hombros': o.position.set(side * (0.55 + row * 0.11), 1.9 + row * 0.2, -0.05); o.rotation.z = -side * (0.35 + row * 0.25); o.scale.setScalar(0.9 - row * 0.1); break;
    case 'brazos': o.position.set(side * (1.0 + (row % 2) * 0.2), 0.8 + row * 0.42 + bob * 3, 0.25); o.rotation.set(0.3, side * 0.5, side * 0.2); o.scale.setScalar(1.15); break;
    case 'halo': { const a = (i / n) * TAU + time * 0.5; o.position.set(Math.cos(a) * 0.95, 1.75 + Math.sin(a) * 0.95, -0.5); o.rotation.z = a - Math.PI / 2; break; }
    case 'cola': o.position.set(Math.sin(time * 3 - i * 0.5) * 0.06 * i, 0.95 - i * 0.07 + Math.sin(time * 2 + i) * 0.03, -0.35 - i * 0.19); o.rotation.x = -1.9; o.scale.setScalar(1 - k * 0.55); break;
    default: { const a = (i / n) * TAU - time * 0.6; o.position.set(Math.cos(a) * 1.25, 0.3 + bob, Math.sin(a) * 1.25); o.rotation.y = -a; }
  }
}

/** Trayectoria de una pieza en t (0..1) desde "from" hasta "to". */
export function placePath(o: THREE.Object3D, path: string, i: number, n: number, t: number, from: THREE.Vector3, to: THREE.Vector3): void {
  const a = (i / n) * TAU;
  const lag = Math.max(0, Math.min(1, t * 1.4 - (i / n) * 0.4));
  o.position.lerpVectors(from, to, lag);
  o.rotation.set(t * 6 + i, i, t * 4);
  o.scale.setScalar(1.4 * (1 - t * 0.5));
  switch (path) {
    case 'recto': o.position.x += Math.cos(a) * 0.3; o.position.y += Math.sin(a) * 0.3; o.lookAt(to); break;
    case 'arco': o.position.y += Math.sin(lag * Math.PI) * (1.2 + (i % 4) * 0.5); break;
    case 'helice': o.position.x += Math.cos(a + lag * 12) * 0.8; o.position.y += Math.sin(a + lag * 12) * 0.8; break;
    case 'boomerang': o.position.lerpVectors(from, to, Math.sin(lag * Math.PI)); o.position.x += Math.cos(lag * TAU) * (i % 2 ? 1.2 : -1.2); break;
    case 'lluvia': o.position.set(to.x + (rnd(i, 1) - 0.5) * 4, to.y + 6 * (1 - lag), to.z + (rnd(i, 2) - 0.5) * 4); o.rotation.set(Math.PI, 0, 0); break;
    case 'estallido': o.position.set(to.x + Math.cos(a) * t * 3.4, to.y + Math.sin(t * Math.PI) * (0.6 + rnd(i, 3) * 1.6), to.z + Math.sin(a) * t * 3.4); break;
    case 'convergencia': o.position.set(to.x + Math.cos(a) * (1 - lag) * 4, to.y + (rnd(i, 3) - 0.5) * 3 * (1 - lag), to.z + Math.sin(a) * (1 - lag) * 4); o.lookAt(to); break;
    case 'pilar': o.position.set(to.x + Math.cos(a * 3) * 0.5, to.y - 1 + lag * 5, to.z + Math.sin(a * 3) * 0.5); o.rotation.set(0, a, 0); break;
    case 'orbita': o.position.set(to.x + Math.cos(a + t * 9) * (2.2 - t * 1.6), to.y, to.z + Math.sin(a + t * 9) * (2.2 - t * 1.6)); break;
    default: o.position.x += (Math.floor(lag * 8 + i) % 2 ? 0.7 : -0.7) * (1 - lag); o.position.z += (i % 3 - 1) * 0.4; break;
  }
}

type Pose = Partial<Record<'bodyY' | 'torsoX' | 'torsoY' | 'headX' | 'lax' | 'laz' | 'lex' | 'rax' | 'raz' | 'rex' | 'llx' | 'lkx' | 'rlx' | 'rkx' | 'llz', number>>;
export const POSE_DATA: Record<(typeof POSES)[number], Pose> = {
  rugido: { torsoX: -0.35, headX: -0.55, lax: 0.35, rax: 0.35, laz: 1.1, raz: -1.1, lex: -1.2, rex: -1.2, llx: -0.3, rlx: 0.3, llz: 0.25 },
  meditar: { bodyY: -0.45, torsoX: 0.05, headX: 0.2, lax: -0.6, rax: -0.6, lex: -1.7, rex: -1.7, laz: -0.3, raz: 0.3, llx: -1.45, lkx: 2.1, rlx: -1.45, rkx: 2.1 },
  brazos_al_cielo: { torsoX: -0.2, headX: -0.45, lax: -2.85, rax: -2.85, laz: 0.45, raz: -0.45, lex: -0.15, rex: -0.15 },
  punos_cruzados: { torsoX: 0.25, headX: 0.15, lax: -1.45, rax: -1.45, laz: -0.75, raz: 0.75, lex: -1.5, rex: -1.5, bodyY: -0.1, lkx: 0.35, rkx: 0.35 },
  rodilla: { bodyY: -0.4, torsoX: 0.45, headX: 0.35, rax: -0.2, rex: -0.2, lax: -0.9, lex: -1.1, llx: -1.35, lkx: 1.45, rlx: 0.25, rkx: 1.55 },
  desafio: { torsoY: -0.45, headX: -0.15, rax: -1.55, rex: -0.05, lax: 0.2, laz: 0.55, lex: -1.5, llx: -0.45, rlx: 0.4, lkx: 0.3 },
  alzar_arma: { torsoX: -0.25, headX: -0.35, rax: -3.05, raz: -0.1, rex: -0.05, lax: -0.3, laz: 0.6, lex: -0.8 },
  encorvado: { bodyY: -0.2, torsoX: 0.75, headX: -0.55, lax: -0.4, rax: -0.4, laz: 0.7, raz: -0.7, lex: -1.0, rex: -1.0, lkx: 0.7, rkx: 0.7, llx: -0.5, rlx: -0.3 },
  cruz: { headX: -0.3, laz: 1.55, raz: -1.55, lex: -0.05, rex: -0.05 },
  saludo: { torsoX: 0.4, headX: 0.3, rax: -0.9, raz: 0.55, rex: -1.7, lax: 0.35, lex: -0.5 },
  agazapado: { bodyY: -0.34, torsoX: 0.4, headX: -0.35, lax: 0.5, rax: 0.5, laz: 0.6, raz: -0.6, lex: -0.9, rex: -0.9, llx: -1.0, lkx: 1.55, rlx: 0.35, rkx: 0.9 },
  elevacion: { bodyY: 0.45, torsoX: -0.3, headX: -0.3, lax: 0.25, rax: 0.25, laz: 0.55, raz: -0.55, lex: -0.25, rex: -0.25, rlx: -0.5, rkx: 1.1 },
};
