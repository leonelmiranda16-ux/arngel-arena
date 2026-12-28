/** Efectos de habilidad armados por piezas: carga + forma + partículas del elemento + impacto. */
import * as THREE from 'three';
import { PATH_EFFECTS, PIECES, parts, placePath } from './FxLibrary';

export const FX_FORMAS = ['media_luna', 'cruz', 'balas', 'punos', 'garras', 'lanzas', 'orbe', 'serpiente', 'anillos', 'columna', 'lluvia', 'explosion', 'muro', 'espiral', 'meteoros', 'cadenas'] as const;
export const FX_CARGAS = ['esfera', 'anillos', 'runas', 'succion', 'chispas', 'suelo', 'orbitas', 'destello'] as const;
export const FX_IMPACTOS = ['estallido', 'cristales', 'rayos', 'humo', 'ondas', 'tajos', 'crater', 'salpicadura', 'sello', 'pilar'] as const;
export const FX_ELEMENTOS = ['fuego', 'hielo', 'rayo', 'sombra', 'agua', 'viento', 'tierra', 'sangre', 'luz', 'veneno', 'arcano', 'acero'] as const;

type Forma = (typeof FX_FORMAS)[number];
type Carga = (typeof FX_CARGAS)[number];
type Impacto = (typeof FX_IMPACTOS)[number];
type Elemento = (typeof FX_ELEMENTOS)[number];

export interface AbilityFxSpec {
  forma?: Forma | (string & {});
  carga?: Carga;
  impacto?: Impacto;
  elemento?: Elemento;
  colores?: string[];
}

const COLORS: Record<Elemento, [string, string]> = {
  fuego: ['#ff6a00', '#ffd54a'], hielo: ['#7dd3fc', '#f0f9ff'], rayo: ['#fde047', '#93c5fd'], sombra: ['#7c3aed', '#1e1035'],
  agua: ['#0ea5e9', '#a5f3fc'], viento: ['#a7f3d0', '#f0fdf4'], tierra: ['#a16207', '#d6b98c'], sangre: ['#dc2626', '#7f1d1d'],
  luz: ['#fef9c3', '#fbbf24'], veneno: ['#84cc16', '#4d7c0f'], arcano: ['#c084fc', '#38bdf8'], acero: ['#e2e8f0', '#94a3b8'],
};

// El motor "entiende" la habilidad leyendo su nombre y descripción
const ELEMENT_WORDS: Array<[Elemento, RegExp]> = [
  ['fuego', /fuego|llama|lava|magma|brasa|igne|solar|infern|ardi|quem/], ['hielo', /hielo|escarcha|glaci|nieve|frio|cristal/],
  ['rayo', /relampag|trueno|electr|voltio|tormenta/], ['agua', /agua|marea|ola\b|oceano|abisal|lluvia/], ['viento', /viento|aire|tornado|ciclon|vendaval/],
  ['tierra', /tierra|roca|piedra|madera|temblor|sismo/], ['sangre', /sangre|carmesi|colmillo|vampir/], ['veneno', /veneno|toxic|acido|plaga/],
  ['sombra', /sombra|oscur|vacio|tinta|demoni|abismo|niebla|negr/], ['luz', /\bluz|sagrad|celest|divin|aurora|estrell/],
];
const SHAPE_WORDS: Array<[Forma, RegExp]> = [
  ['balas', /disparo|bala|pistol|rafaga de tiros|canon|fusil/], ['punos', /puno|golpe|combo|patada|kumite|yunque/], ['garras', /garra|zarpa|colmillo|mordisco/],
  ['cruz', /cruz|cruzad|doble|jujisho/], ['media_luna', /corte|tajo|espada|filo|hoja|cuchill|daga|katana|guadana/], ['lanzas', /lanzas?\b|arpon|estocada|flecha|aguja/],
  ['meteoros', /meteor|cometa|bomba|astro|caida/], ['lluvia', /lluvia|granizo|bandada|enjambre/], ['serpiente', /dragon|serpiente|latigo|bestia|leviatan/],
  ['cadenas', /cadena|prision|atadura|grillete|red\b/], ['columna', /columna|pilar|geiser|erupcion|torre/], ['muro', /muro|escudo|barrera|coraza|temple/],
  ['espiral', /remolino|espiral|tornado|ciclon|giro|vortice/], ['anillos', /onda|eco|canto|grito|pulso|aplauso/], ['explosion', /explo|estallid|nova|detona|temblor/],
  ['orbe', /orbe|esfera|bola/],
];

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function resolveAbilityFx(
  ability: { id: string; name: string; description?: string; category: string; damageType?: string; visual?: { color?: string; fx?: AbilityFxSpec } },
  weapon = 'none'
): Required<AbilityFxSpec> {
  const custom = ability.visual?.fx ?? {};
  const clean = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const title = clean(`${ability.name} ${ability.id}`);
  const all = `${title} ${clean(ability.description ?? '')}`;
  const h = hash(ability.id + ability.name);
  const byType: Record<string, Elemento> = { fire: 'fuego', ice: 'hielo', lightning: 'rayo', dark: 'sombra', holy: 'luz', arcane: 'arcano', poison: 'veneno', physical: 'acero', true: 'arcano' };
  const elemento = custom.elemento ?? ELEMENT_WORDS.find(([, r]) => r.test(title))?.[0] ?? ELEMENT_WORDS.find(([, r]) => r.test(all))?.[0] ?? byType[ability.damageType ?? 'physical'] ?? 'arcano';
  const meleeByWeapon: Record<string, Forma> = { pistols: 'balas', gauntlets: 'punos', none: 'punos', spear: 'lanzas', staff: 'anillos', daggers: 'garras' };
  const byCategory: Record<string, Forma> = { beam: 'espiral', meteor: 'meteoros', aoe: 'explosion', defense: 'muro', counter: 'muro', control: 'cadenas', summon: 'columna', environment: 'columna', regeneration: 'anillos', buff: 'anillos', transformation: 'columna', teleport: 'cruz' };
  const forma = custom.forma ?? SHAPE_WORDS.find(([, r]) => r.test(title))?.[0] ?? byCategory[ability.category] ??
    (ability.category === 'melee' || ability.category === 'physical' ? meleeByWeapon[weapon] ?? 'media_luna' : SHAPE_WORDS.find(([, r]) => r.test(all))?.[0] ?? 'orbe');
  const byElement: Record<Elemento, Impacto> = { fuego: 'estallido', hielo: 'cristales', rayo: 'rayos', sombra: 'humo', agua: 'salpicadura', viento: 'ondas', tierra: 'crater', sangre: 'tajos', luz: 'pilar', veneno: 'humo', arcano: 'sello', acero: 'tajos' };
  return {
    elemento,
    forma,
    carga: custom.carga ?? FX_CARGAS[h % FX_CARGAS.length],
    impacto: custom.impacto ?? byElement[elemento],
    colores: custom.colores?.length ? custom.colores : [ability.visual?.color ?? COLORS[elemento][0], COLORS[elemento][1]],
  };
}

interface Part { obj: THREE.Mesh; mat: THREE.MeshBasicMaterial; start: number; life: number; move: (t: number) => void }
type V = THREE.Vector3;

function geometry(kind: string): THREE.BufferGeometry {
  switch (kind) {
    case 'arc': return new THREE.RingGeometry(0.75, 1.15, 24, 1, -1.1, 2.2);
    case 'ring': return new THREE.TorusGeometry(1, 0.05, 6, 40);
    case 'ball': return new THREE.IcosahedronGeometry(0.3, 1);
    case 'shard': return new THREE.OctahedronGeometry(0.18, 0).scale(0.5, 0.5, 2.4);
    case 'spike': return new THREE.ConeGeometry(0.22, 1.4, 6);
    case 'streak': return new THREE.CylinderGeometry(0.03, 0.03, 1, 5).rotateX(Math.PI / 2);
    case 'rock': return new THREE.DodecahedronGeometry(0.28, 0);
    case 'link': return new THREE.TorusGeometry(0.16, 0.045, 6, 14);
    case 'tube': return new THREE.CylinderGeometry(0.8, 0.8, 6, 20, 1, true);
    case 'panel': return new THREE.PlaneGeometry(0.8, 2);
    case 'seal': return new THREE.RingGeometry(0.7, 1, 6);
    case 'drop': return new THREE.SphereGeometry(0.09, 8, 6).scale(1, 1.6, 1);
    case 'leaf': return new THREE.CircleGeometry(0.14, 3);
    default: return new THREE.BoxGeometry(0.12, 0.12, 0.12);
  }
}

const ELEMENT_PARTICLE: Record<Elemento, string> = { fuego: 'spike', hielo: 'shard', rayo: 'streak', sombra: 'ball', agua: 'drop', viento: 'link', tierra: 'rock', sangre: 'drop', luz: 'streak', veneno: 'ball', arcano: 'seal', acero: 'box' };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const FORWARD = new THREE.Vector3(0, 0, 1);

export class AbilityFx {
  private parts: Part[] = [];
  private clock = 0;

  constructor(private scene: THREE.Scene) {}

  private add(kind: string, color: string, start: number, life: number, move: (o: THREE.Mesh, t: number) => void, glow = true, make?: () => THREE.BufferGeometry): void {
    if (this.parts.length > 700) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
    const obj = new THREE.Mesh(make ? make() : geometry(kind), mat);
    obj.visible = false;
    this.scene.add(obj);
    this.parts.push({ obj, mat, start: this.clock + start, life, move: (t) => move(obj, t) });
  }

  spawn(spec: Required<AbilityFxSpec>, from: V, to: V, radius: number): void {
    const [a, b = a] = spec.colores;
    const solid = spec.elemento === 'sombra' || spec.elemento === 'tierra';
    const dir = to.clone().sub(from).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const face = new THREE.Quaternion().setFromUnitVectors(FORWARD, dir);
    // Los tajos se dibujan de perfil a la pelea, para que la cámara los vea de frente
    const sweep = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, new THREE.Vector3().crossVectors(side, dir), side));
    const hand = from.clone().addScaledVector(dir, 0.6).setY(from.y + 1.3);
    const target = to.clone().setY(to.y + 1.2);
    const onSelf = from.distanceTo(to) < 0.5;
    this.charge(spec.carga, hand, a, b);

    const T = 0.28; // fin de la carga
    const D = 0.35; // viaje
    const travel = (kind: string, color: string, delay: number, off: V, scale = 1, spin = 0, arc = 0) =>
      this.add(kind, color, T + delay, D, (o, t) => {
        o.position.lerpVectors(hand, target, t).add(off);
        o.position.y += Math.sin(t * Math.PI) * arc;
        o.quaternion.copy(face);
        o.rotateZ(spin * t);
        o.scale.setScalar(scale);
      }, !solid);
    const none = new THREE.Vector3();

    switch (spec.forma) {
      case 'media_luna':
        for (let i = 0; i < 3; i++) this.add('arc', i ? b : a, T + i * 0.05, D, (o, t) => {
          o.position.lerpVectors(hand, target, t);
          o.quaternion.copy(sweep);
          o.rotateZ(0.7 - t * 1.4);
          o.scale.setScalar(1.7 - i * 0.35);
        }, !solid);
        break;
      case 'cruz':
        for (const s of [-1, 1]) this.add('arc', s > 0 ? a : b, T, D, (o, t) => {
          o.position.lerpVectors(hand, target, t);
          o.quaternion.copy(sweep);
          o.rotateZ(s * 0.8);
          o.scale.set(1.8, 2.2, 1);
        });
        break;
      case 'balas':
        for (let i = 0; i < 9; i++) travel('streak', i % 2 ? a : b, i * 0.045, side.clone().multiplyScalar((i % 2 ? 0.25 : -0.25) + rand(-0.1, 0.1)), 1.1);
        break;
      case 'punos':
        for (let i = 0; i < 14; i++) {
          const p = target.clone().addScaledVector(side, rand(-0.8, 0.8));
          p.y += rand(-0.7, 0.8);
          this.add('rock', i % 3 ? a : b, T + i * 0.035, 0.14, (o, t) => {
            o.position.copy(p).addScaledVector(dir, -1.6 * (1 - t));
            o.scale.set(0.9, 0.9, 1.6);
            o.quaternion.copy(face);
          });
        }
        break;
      case 'garras':
        for (let i = -1; i <= 1; i++) this.add('streak', i ? a : b, T + D + Math.abs(i) * 0.03, 0.25, (o, t) => {
          o.position.copy(target).addScaledVector(side, i * 0.45);
          o.lookAt(o.position.clone().addScaledVector(side, 0.6).setY(o.position.y - 1));
          o.scale.set(2.5, 2.5, Math.min(1, t * 3) * 2.6);
        });
        break;
      case 'lanzas':
        for (let i = 0; i < 5; i++) travel('shard', i % 2 ? b : a, i * 0.06, side.clone().multiplyScalar((i - 2) * 0.35), 1.8);
        break;
      case 'orbe':
        travel('ball', a, 0, none, 2.2, 6, 0.6);
        for (let i = 0; i < 3; i++) travel('ring', b, i * 0.04, none, 0.7 + i * 0.15, 8, 0.6);
        break;
      case 'serpiente':
        for (let i = 0; i < 16; i++) this.add('ball', i % 3 ? a : b, T + i * 0.022, D + 0.1, (o, t) => {
          o.position.lerpVectors(hand, target, t).addScaledVector(side, Math.sin(t * 12 - i * 0.3) * 0.9 * (1 - t));
          o.position.y += Math.sin(t * 9) * 0.3;
          o.scale.setScalar(i === 0 ? 2 : 1.4 - i * 0.06);
        }, !solid);
        break;
      case 'anillos':
        for (let i = 0; i < 5; i++) this.add('ring', i % 2 ? b : a, T + i * 0.08, 0.45, (o, t) => {
          o.position.lerpVectors(hand, target, onSelf ? 0 : t * 0.8);
          o.quaternion.copy(face);
          o.scale.setScalar(0.3 + t * 2.2);
        });
        break;
      case 'columna':
        for (let i = 0; i < 3; i++) this.add('tube', i % 2 ? b : a, T + i * 0.07, 0.7, (o, t) => {
          o.position.copy(to).setY(3);
          o.scale.set((1 + i * 0.5) * (1 - t * 0.5), Math.min(1, t * 4), (1 + i * 0.5) * (1 - t * 0.5));
        });
        break;
      case 'lluvia':
        for (let i = 0; i < 28; i++) {
          const x = rand(-2.6, 2.6);
          const z = rand(-2.6, 2.6);
          this.add('shard', i % 2 ? a : b, T + rand(0, 0.45), 0.3, (o, t) => {
            o.position.set(to.x + x, (1 - t) * 8, to.z + z);
            o.rotation.x = Math.PI / 2;
          }, !solid);
        }
        break;
      case 'explosion':
        for (let i = 0; i < 26; i++) {
          const v = new THREE.Vector3().randomDirection();
          v.y = Math.abs(v.y);
          this.add(i % 2 ? 'ball' : 'spike', i % 3 ? a : b, T, 0.55, (o, t) => {
            o.position.copy(to).setY(to.y + 0.3).addScaledVector(v, radius * Math.sqrt(t));
            o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
            o.scale.setScalar(1.6 * (1 - t));
          }, !solid);
        }
        break;
      case 'muro':
        for (let i = 0; i < 8; i++) this.add('panel', i % 2 ? b : a, T, 0.9, (o, t) => {
          const ang = (i / 8) * Math.PI * 2 + t * 2;
          o.position.set(from.x + Math.cos(ang) * 1.5, from.y + Math.min(1.1, t * 6), from.z + Math.sin(ang) * 1.5);
          o.lookAt(from.x, o.position.y, from.z);
        });
        break;
      case 'espiral':
        for (let i = 0; i < 24; i++) this.add('link', i % 2 ? b : a, T + i * 0.02, D, (o, t) => {
          const ang = i * 0.8 + t * 14;
          o.position.lerpVectors(hand, target, t).addScaledVector(side, Math.cos(ang) * 0.8);
          o.position.y += Math.sin(ang) * 0.8;
          o.quaternion.copy(face);
          o.scale.setScalar(2);
        });
        break;
      case 'meteoros':
        for (let i = 0; i < 6; i++) {
          const x = i ? rand(-2.5, 2.5) : 0;
          const z = i ? rand(-2.5, 2.5) : 0;
          this.add('rock', i % 2 ? b : a, T + i * 0.07, D, (o, t) => {
            o.position.set(to.x + x + (1 - t) * 5, (1 - t) * 11, to.z + z);
            o.rotation.set(t * 8, t * 6, 0);
            o.scale.setScalar(i ? 1.4 : 3);
          }, false);
        }
        break;
      case 'cadenas':
        for (let i = 0; i < 24; i++) this.add('link', i % 2 ? b : a, T + i * 0.012, 0.8, (o, t) => {
          const ang = i * 0.55 + t * 5;
          const r = 1.9 - Math.min(1, t * 2.5) * 1.1;
          o.position.set(to.x + Math.cos(ang) * r, to.y + 0.2 + i * 0.09, to.z + Math.sin(ang) * r);
          o.rotation.set(i % 2 ? Math.PI / 2 : 0, -ang, 0);
          o.scale.setScalar(1.6);
        }, false);
        break;
    }
    // Capa por piezas: la pedida en "forma" o una propia de la habilidad
    const combo = spec.forma.includes(':') ? spec.forma : PATH_EFFECTS[hash(`${spec.forma}${spec.carga}${spec.elemento}${a}`) % PATH_EFFECTS.length];
    const [piece, path] = parts(combo);
    const count = spec.forma.includes(':') ? 22 : 9;
    for (let i = 0; i < count; i++) {
      this.add('box', i % 2 ? b : a, T, D + 0.3, (o, t) => placePath(o, path, i, count, t, hand, target), !solid, PIECES[piece]);
    }

    if (spec.forma !== 'muro') this.impact(spec.impacto, spec.elemento, onSelf ? from : to, T + D, a, b, side);
  }

  private charge(kind: Carga, at: V, a: string, b: string): void {
    const n = kind === 'esfera' || kind === 'destello' ? 3 : 10;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const geo = { esfera: 'ball', anillos: 'ring', runas: 'seal', succion: 'streak', chispas: 'box', suelo: 'ring', orbitas: 'ball', destello: 'streak' }[kind];
      this.add(geo, i % 2 ? b : a, 0, 0.34, (o, t) => {
        o.position.copy(at);
        o.rotation.set(0, 0, 0);
        if (kind === 'esfera') o.scale.setScalar(t * (1 + i * 0.5));
        else if (kind === 'anillos') { o.rotation.set(ang + t * 6, ang, 0); o.scale.setScalar(0.9 * (1 - t) + 0.15); }
        else if (kind === 'runas') { o.position.x += Math.cos(ang + t * 3); o.position.y += Math.sin(ang + t * 3); o.scale.setScalar(0.22); }
        else if (kind === 'succion') { const d = new THREE.Vector3(Math.cos(ang), Math.sin(i * 2), Math.sin(ang)); o.position.addScaledVector(d, 2.2 * (1 - t)); o.lookAt(at); o.scale.setScalar(0.8); }
        else if (kind === 'chispas') { o.position.x += rand(-0.6, 0.6); o.position.y += rand(-0.6, 0.6); o.position.z += rand(-0.6, 0.6); }
        else if (kind === 'suelo') { o.position.y = 0.1; o.rotation.x = Math.PI / 2; o.scale.setScalar((1 - t) * (1 + i * 0.3)); }
        else if (kind === 'orbitas') { o.position.x += Math.cos(ang + t * 12) * (1 - t); o.position.z += Math.sin(ang + t * 12) * (1 - t); o.scale.setScalar(0.45); }
        else { o.rotation.set(ang, i * 2, 0); o.scale.set(2, 2, 0.2 + t * 3); }
      });
    }
  }

  private impact(kind: Impacto, element: Elemento, to: V, start: number, a: string, b: string, side: V): void {
    const mid = to.clone().setY(to.y + 1.2);
    const soft = kind === 'humo' || kind === 'crater';
    // Partículas propias del elemento
    for (let i = 0; i < 18; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(1.2, 3.2));
      const gravity = element === 'agua' || element === 'tierra' || element === 'sangre' || element === 'acero' ? 5 : element === 'fuego' || element === 'veneno' || element === 'sombra' ? -2 : 0;
      this.add(ELEMENT_PARTICLE[element], i % 2 ? a : b, start, rand(0.4, 0.75), (o, t) => {
        o.position.copy(mid).addScaledVector(v, t);
        o.position.y -= gravity * t * t;
        o.lookAt(mid);
        o.scale.setScalar(0.9 * (1 - t));
      }, element !== 'sombra' && element !== 'tierra');
    }
    const count = { estallido: 4, cristales: 9, rayos: 7, humo: 10, ondas: 4, tajos: 6, crater: 12, salpicadura: 14, sello: 4, pilar: 3 }[kind];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const geo = { estallido: 'ball', cristales: 'spike', rayos: 'streak', humo: 'ball', ondas: 'ring', tajos: 'streak', crater: 'rock', salpicadura: 'drop', sello: 'seal', pilar: 'tube' }[kind];
      const tilt = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1));
      this.add(geo, i % 2 ? b : a, start + (kind === 'ondas' || kind === 'sello' ? i * 0.06 : 0), soft ? 0.8 : 0.4, (o, t) => {
        o.position.copy(mid);
        if (kind === 'estallido') o.scale.setScalar(1 + t * (3 + i * 1.5));
        else if (kind === 'cristales') { o.position.set(to.x + Math.cos(ang) * 1.3, to.y + Math.min(0.8, t * 5), to.z + Math.sin(ang) * 1.3); o.rotation.set(Math.sin(ang) * 0.5, 0, -Math.cos(ang) * 0.5); o.scale.setScalar(1.3); }
        else if (kind === 'rayos') { o.position.y += rand(-0.3, 3); o.position.addScaledVector(side, rand(-0.6, 0.6)); o.rotation.set(rand(0, 6), rand(0, 6), 0); o.scale.set(1.5, 1.5, rand(0.8, 2.6)); }
        else if (kind === 'humo') { o.position.x += Math.cos(ang) * t * 2; o.position.z += Math.sin(ang) * t * 2; o.position.y += t * (i % 3); o.scale.setScalar(1 + t * 2.5); }
        else if (kind === 'ondas') { o.position.y = to.y + 0.15 + i * 0.3; o.rotation.set(Math.PI / 2, 0, 0); o.scale.setScalar(0.4 + t * 4); }
        else if (kind === 'tajos') { o.lookAt(mid.clone().add(tilt)); o.scale.set(1.6, 1.6, Math.sin(t * Math.PI) * 4); }
        else if (kind === 'crater') { o.position.set(to.x + Math.cos(ang) * t * 3, Math.sin(t * Math.PI) * 1.5, to.z + Math.sin(ang) * t * 3); o.rotation.set(t * 7, i, 0); }
        else if (kind === 'salpicadura') { o.position.x += Math.cos(ang) * t * 2.4; o.position.z += Math.sin(ang) * t * 2.4; o.position.y += Math.sin(t * Math.PI) * 1.4 - 1; o.scale.setScalar(1.8); }
        else if (kind === 'sello') { o.position.y = to.y + 0.1 + i * 0.03; o.rotation.set(-Math.PI / 2, 0, t * (i % 2 ? 3 : -3)); o.scale.setScalar(1 + i * 0.6); }
        else { o.position.y = 3; o.scale.set((0.4 + i * 0.35) * (1 - t), 1, (0.4 + i * 0.35) * (1 - t)); }
      }, !soft);
    }
  }

  update(dt: number): void {
    this.clock += dt;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      const t = (this.clock - p.start) / p.life;
      if (t < 0) continue;
      if (t >= 1) {
        this.remove(p);
        this.parts.splice(i, 1);
        continue;
      }
      p.obj.visible = true;
      p.mat.opacity = 0.9 * (1 - t * t);
      p.move(t);
    }
  }

  private remove(p: Part): void {
    this.scene.remove(p.obj);
    p.obj.geometry.dispose();
    p.mat.dispose();
  }

  dispose(): void {
    this.parts.forEach((p) => this.remove(p));
    this.parts = [];
  }
}
