/** Escenario procedural con instancing: miles de piezas en pocas llamadas de dibujo. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArenaDefinition, ArenaPillarRuntime } from '../types/schema';
import type { PropRuntime } from '../core/Props';

type Piece = [THREE.BufferGeometry, string, number?, number?, number?]; // geometría, color, x, y, z

/** Une varias piezas en una sola geometría con color por vértice */
function kit(...pieces: Piece[]): THREE.BufferGeometry {
  const parts = pieces.map(([geo, color, x = 0, y = 0, z = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const data = new Float32Array(g.getAttribute('position').count * 3);
    for (let i = 0; i < data.length; i += 3) data.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(data, 3));
    return g;
  });
  return mergeGeometries(parts)!;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cone = (r: number, h: number, s = 7) => new THREE.ConeGeometry(r, h, s);
const cyl = (a: number, b: number, h: number, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
const rock = (r: number) => new THREE.DodecahedronGeometry(r, 0);

function tower(wall: string, glass: string, broken = false): THREE.BufferGeometry {
  const pieces: Piece[] = [[box(4, 12, 4), wall, 0, 6]];
  for (let f = 0; f < 6; f++) pieces.push([box(4.08, 0.7, 2.8), glass, 0, 1.5 + f * 1.8], [box(2.8, 0.7, 4.08), glass, 0, 1.5 + f * 1.8]);
  if (broken) for (let i = 0; i < 4; i++) pieces.push([cone(1.3, 2 + i, 4), wall, (i % 2 ? 1 : -1) * 1.1, 12 + i * 0.4, (i < 2 ? 1 : -1) * 1.1]);
  else pieces.push([box(2, 1, 2), wall, 0, 12.5], [cyl(0.08, 0.08, 3), wall, 0, 14.5]);
  return kit(...pieces);
}

const MODELS: Record<string, () => THREE.BufferGeometry> = {
  torre: () => tower('#596273', '#8fb7d9'),
  ruina: () => tower('#6b6560', '#2a2c31', true),
  neon: () => tower('#141a2e', '#3df2ff'),
  neon_rosa: () => tower('#1c1430', '#ff4fd8'),
  pino: () => kit([cyl(0.3, 0.4, 2), '#5b3a22', 0, 1], [cone(2, 3.2), '#1f5130', 0, 3], [cone(1.5, 2.8), '#27663a', 0, 4.6], [cone(1, 2.2), '#2f7a45', 0, 6]),
  arbol: () => kit([cyl(0.3, 0.45, 2.6), '#6b4423', 0, 1.3], [rock(1.8), '#3f7d3a', 0, 3.8], [rock(1.2), '#4f9444', 1, 3.2], [rock(1.1), '#356b32', -1, 3.4]),
  meseta: () => kit([cyl(2.6, 3.4, 4, 7), '#b4693c', 0, 2], [cyl(1.8, 2.4, 3, 7), '#c67c48', 0, 5.5]),
  cactus: () => kit([cyl(0.4, 0.4, 3.4), '#3e7a4a', 0, 1.7], [cyl(0.25, 0.25, 1.4), '#3e7a4a', 0.8, 2.4], [box(0.9, 0.35, 0.35), '#3e7a4a', 0.45, 1.8]),
  aguja: () => kit([cone(1.6, 7, 5), '#241a1c', 0, 3.5], [cone(0.9, 4, 5), '#3a2224', 1.3, 2], [rock(0.6), '#ff5a1f', -0.9, 0.3]),
  cristal: () => kit([new THREE.OctahedronGeometry(1).scale(0.8, 3.6, 0.8), '#c43d5c', 0, 3], [new THREE.OctahedronGeometry(0.7).scale(0.7, 2.4, 0.7), '#7a2a52', 1.2, 1.4]),
  roca: () => kit([rock(1), '#6f6a66', 0, 0.6]),
  antorcha: () => kit([cyl(0.12, 0.18, 3), '#4a3626', 0, 1.5], [cone(0.35, 0.8), '#ffb020', 0, 3.4]),
  estandarte: () => kit([cyl(0.1, 0.1, 6), '#8a8f99', 0, 3], [box(1.6, 2.4, 0.08), '#b91c3c', 0.9, 4.6], [rock(0.25), '#fbbf24', 0, 6.1]),
  grada: () => kit([box(3.4, 1.2, 2), '#8d8578', 0, 0.6], [box(3.4, 1.2, 1), '#7d766b', 0, 1.8, -0.5]),
  publico: () => kit([cyl(0.22, 0.3, 0.7), '#ffffff', 0, 0.35], [new THREE.IcosahedronGeometry(0.2, 0), '#e8b990', 0, 0.9]),
  hierba: () => kit([cone(0.07, 0.45, 3), '#5c8a3e', 0, 0.2], [cone(0.06, 0.35, 3), '#77a64f', 0.14, 0.16], [cone(0.06, 0.3, 3), '#4d7535', -0.1, 0.13, 0.1]),
  guijarro: () => kit([rock(0.13), '#8b857c', 0, 0.05]),
  baldosa: () => kit([box(0.7, 0.04, 0.5), '#5a5f6b', 0, 0.02]),
  brasa: () => kit([rock(0.11), '#ff6a1a', 0, 0.04]),
  luz: () => kit([box(0.9, 0.04, 0.12), '#3df2ff', 0, 0.03]),
  cerezo: () => kit([cyl(0.28, 0.44, 2.8), '#51372c', 0, 1.4], [rock(1.9), '#f9a8d4', 0, 4.1], [rock(1.3), '#f472b6', 1.1, 3.6], [rock(1.15), '#fbcfe8', -1.0, 3.8]),
  torii: () => kit([cyl(0.22, 0.26, 4.8), '#b91c1c', -1.6, 2.4], [cyl(0.22, 0.26, 4.8), '#b91c1c', 1.6, 2.4], [box(4.8, 0.48, 0.48), '#b91c1c', 0, 4.7], [box(5.2, 0.22, 0.7), '#1c1917', 0, 5.05], [box(3.8, 0.28, 0.3), '#b91c1c', 0, 3.6]),
  farol: () => kit([box(0.5, 0.9, 0.5), '#57534e', 0, 0.45], [cyl(0.18, 0.22, 1.4), '#78716c', 0, 1.5], [box(0.46, 0.46, 0.46), '#fde68a', 0, 2.45], [cone(0.55, 0.5, 4), '#44403c', 0, 2.95]),
  hielo: () => kit([new THREE.OctahedronGeometry(1).scale(0.85, 3.2, 0.85), '#bae6fd', 0, 2.7], [new THREE.OctahedronGeometry(0.65).scale(0.65, 2.1, 0.65), '#38bdf8', 1.1, 1.4]),
  aurora: () => kit([box(0.5, 0.05, 0.5), '#7dd3fc', 0, 0.03]),
  nube_pilar: () => kit([cyl(0.6, 0.85, 7, 8), '#e6dfd3', 0, 3.5], [box(1.7, 0.45, 1.7), '#eab308', 0, 7.1]),
  petalo: () => kit([box(0.16, 0.02, 0.12), '#fbcfe8', 0, 0.02]),
};

/** nombre del modelo, cantidad, distancia desde el borde (mínima, máxima), escala mínima y máxima */
type Layer = [keyof typeof MODELS, number, number, number, number, number];

const THEMES: Record<ArenaDefinition['theme'], { outer: Layer[]; floor: Layer[] }> = {
  colosseum: { outer: [['grada', 130, 8, 14, 1, 1.15], ['publico', 700, 8, 14, 0.9, 1.2], ['antorcha', 28, 7, 8, 1, 1.3], ['estandarte', 24, 17, 20, 1, 1.4], ['meseta', 30, 30, 55, 1, 2]], floor: [['guijarro', 500, 0, 0, 0.5, 1.3]] },
  tournament: { outer: [['grada', 150, 8, 16, 1, 1.15], ['publico', 1100, 8, 16, 0.9, 1.2], ['estandarte', 36, 7, 22, 1, 1.5], ['arbol', 70, 26, 55, 1, 1.8]], floor: [['guijarro', 150, 0, 0, 0.4, 0.8]] },
  ruined_city: { outer: [['ruina', 90, 14, 48, 0.6, 1.4], ['roca', 200, 7, 30, 0.6, 2.2]], floor: [['guijarro', 1100, 0, 0, 0.6, 2], ['baldosa', 350, 0, 0, 0.6, 1.6], ['hierba', 200, 0, 0, 0.5, 1]] },
  night_city: { outer: [['torre', 70, 14, 50, 0.7, 1.7], ['neon', 30, 18, 45, 0.7, 1.5], ['neon_rosa', 20, 18, 45, 0.7, 1.4]], floor: [['baldosa', 300, 0, 0, 0.5, 1.2], ['luz', 90, 0, 0, 1, 2]] },
  futuristic: { outer: [['neon', 75, 14, 50, 0.6, 2], ['neon_rosa', 45, 14, 50, 0.6, 1.8], ['cristal', 40, 8, 20, 0.5, 1]], floor: [['luz', 420, 0, 0, 0.7, 2.2]] },
  forest: { outer: [['pino', 360, 8, 45, 0.7, 1.7], ['arbol', 190, 8, 45, 0.7, 1.6], ['roca', 90, 6, 20, 0.6, 1.6]], floor: [['hierba', 2200, 0, 0, 0.6, 1.5], ['guijarro', 250, 0, 0, 0.6, 1.4]] },
  desert: { outer: [['meseta', 55, 16, 55, 0.7, 2], ['cactus', 90, 7, 30, 0.6, 1.4], ['roca', 140, 6, 35, 0.5, 2]], floor: [['guijarro', 700, 0, 0, 0.4, 1.4], ['hierba', 120, 0, 0, 0.4, 0.8]] },
  inferno: { outer: [['aguja', 140, 9, 48, 0.6, 1.9], ['roca', 160, 6, 30, 0.6, 2]], floor: [['brasa', 650, 0, 0, 0.5, 1.6], ['guijarro', 400, 0, 0, 0.6, 1.5]] },
  collapsing_planet: { outer: [['cristal', 110, 9, 48, 0.6, 2], ['aguja', 60, 14, 50, 0.6, 1.6], ['roca', 200, 6, 40, 0.8, 3]], floor: [['guijarro', 600, 0, 0, 0.6, 2], ['brasa', 200, 0, 0, 0.6, 1.4]] },
  sky_citadel: { outer: [['nube_pilar', 36, 9, 34, 0.7, 1.6], ['estandarte', 28, 7, 16, 1, 1.4], ['antorcha', 24, 6, 9, 1, 1.2]], floor: [['baldosa', 380, 0, 0, 0.6, 1.4], ['guijarro', 180, 0, 0, 0.4, 0.9]] },
  frozen_abyss: { outer: [['hielo', 120, 8, 42, 0.7, 1.9], ['roca', 140, 6, 28, 0.6, 2.0]], floor: [['aurora', 240, 0, 0, 0.6, 1.7], ['guijarro', 360, 0, 0, 0.5, 1.3]] },
  dojo_temple: { outer: [['cerezo', 130, 8, 36, 0.75, 1.65], ['torii', 16, 12, 24, 0.9, 1.2], ['farol', 28, 6, 10, 0.95, 1.2], ['pino', 90, 22, 48, 0.8, 1.6]], floor: [['petalo', 750, 0, 0, 0.7, 1.6], ['baldosa', 260, 0, 0, 0.6, 1.4]] },
};

/** Las piezas pegadas a la cámara se encogen para no taparla */
function material(glow: number, radius: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 origin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      transformed *= smoothstep(9.0, 16.0, length(origin.xz - cameraPosition.xz));
      // Del lado de la cámara, el escenario de fuera se achata para dejar ver la pelea
      float front = dot(normalize(cameraPosition.xz + vec2(0.001)), origin.xz);
      transformed.y *= mix(1.0, 0.18, smoothstep(${(radius * 0.7).toFixed(1)}, ${(radius + 4).toFixed(1)}, front));`);
    // Los colores brillantes (ventanas, fuego, neón) emiten algo de luz propia
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.55, 0.95, max(max(vColor.r, vColor.g), vColor.b)) * ${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `scatter${glow}:${radius}`;
  return m;
}

const MAX_DEBRIS = 1400;
interface Chunk { p: THREE.Vector3; v: THREE.Vector3; spin: number; size: number; resting: boolean }

export class ArenaScatter {
  private group = new THREE.Group();
  private debris: THREE.InstancedMesh;
  private chunks: Chunk[] = [];
  private next = 0;
  private broken = new Set<string>();
  private dummy = new THREE.Object3D();

  constructor(private scene: THREE.Scene, private arena: ArenaDefinition) {
    let seed = 11;
    for (const c of arena.id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const theme = THEMES[arena.theme] ?? THEMES.colosseum;
    const night = ['night_city', 'futuristic', 'inferno', 'collapsing_planet', 'frozen_abyss', 'dojo_temple'].includes(arena.theme);
    const glow = night ? 0.9 : 0.15;
    const shirts = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f8fafc'];

    for (const [layers, inside] of [[theme.outer, false], [theme.floor, true]] as const) {
      for (const [name, count, from, to, min, max] of layers) {
        const mesh = new THREE.InstancedMesh(MODELS[name](), material(inside && arena.theme !== 'inferno' && name !== 'luz' ? 0 : glow, arena.radius), count);
        const seated = name === 'publico' || name === 'grada';
        const rows = Math.max(1, Math.round((to - from) / 2.4));
        for (let i = 0; i < count; i++) {
          let angle = rand() * Math.PI * 2;
          let r = inside ? Math.sqrt(rand()) * (arena.radius - 1) : arena.radius + from + rand() * (to - from);
          let y = 0;
          if (seated) {
            // Gradas en filas escalonadas, con el público encima
            const row = i % rows;
            const perRow = Math.ceil(count / rows);
            angle = (Math.floor(i / rows) / perRow) * Math.PI * 2 + (name === 'publico' ? rand() * 0.02 : row * 0.01);
            r = arena.radius + from + row * 2.4;
            y = row * 1.3 + (name === 'publico' ? 1.2 : 0);
          }
          this.dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
          this.dummy.rotation.set(0, seated ? -angle - Math.PI / 2 : rand() * Math.PI * 2, 0);
          this.dummy.scale.setScalar(min + rand() * (max - min));
          this.dummy.updateMatrix();
          mesh.setMatrixAt(i, this.dummy.matrix);
          if (name === 'publico') mesh.setColorAt(i, new THREE.Color(shirts[Math.floor(rand() * shirts.length)]));
        }
        mesh.receiveShadow = inside;
        mesh.computeBoundingSphere();
        this.group.add(mesh);
      }
    }

    this.debris = new THREE.InstancedMesh(rock(1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), MAX_DEBRIS);
    this.debris.count = 0;
    this.debris.frustumCulled = false;
    this.debris.castShadow = true;
    this.debris.setColorAt(0, new THREE.Color('#777777'));
    this.group.add(this.debris);
    scene.add(this.group);
  }

  private shatter(x: number, z: number, radius: number, height: number, amount: number): void {
    const color = new THREE.Color();
    for (let n = 0; n < amount; n++) {
      const i = this.next++ % MAX_DEBRIS;
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * radius;
      this.chunks[i] = {
        p: new THREE.Vector3(x + Math.cos(a) * d, Math.random() * height, z + Math.sin(a) * d),
        v: new THREE.Vector3(Math.cos(a) * (1 + Math.random() * 7), 2 + Math.random() * 8, Math.sin(a) * (1 + Math.random() * 7)),
        spin: Math.random() * 6,
        size: 0.07 + Math.random() ** 2 * 0.34,
        resting: false,
      };
      color.set(this.arena.groundColor).offsetHSL(0, 0, (Math.random() - 0.35) * 0.3);
      this.debris.setColorAt(i, color);
    }
    this.debris.count = Math.min(this.next, MAX_DEBRIS);
    this.debris.instanceColor!.needsUpdate = true;
  }

  update(props: PropRuntime[], pillars: ArenaPillarRuntime[], dt: number): void {
    for (const p of props) {
      const key = `o${p.id}`;
      if (p.state === 'destroyed' && !this.broken.has(key)) {
        this.broken.add(key);
        this.shatter(p.x, p.z, p.radius, p.height, Math.round(20 + p.radius * p.height * 6));
      } else if (p.state !== 'destroyed') this.broken.delete(key);
    }
    pillars.forEach((p, i) => {
      const key = `p${i}`;
      if (p.destroyed && !this.broken.has(key)) {
        this.broken.add(key);
        this.shatter(p.x, p.z, p.radius, 5, 90);
      } else if (!p.destroyed) this.broken.delete(key);
    });

    let moved = false;
    this.chunks.forEach((c, i) => {
      if (c.resting) return;
      moved = true;
      c.v.y -= 22 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < c.size * 0.6) {
        c.p.y = c.size * 0.6;
        c.v.multiplyScalar(0.45);
        c.v.y = Math.abs(c.v.y);
        c.resting = c.v.length() < 1.2;
      }
      this.dummy.position.copy(c.p);
      this.dummy.rotation.set(c.spin + c.p.x * 2, c.spin, c.spin + c.p.z * 2);
      this.dummy.scale.setScalar(c.size);
      this.dummy.updateMatrix();
      this.debris.setMatrixAt(i, this.dummy.matrix);
    });
    if (moved) this.debris.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    });
  }
}
