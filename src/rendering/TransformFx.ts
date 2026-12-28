/** Aura, partículas, accesorios y entrada de cada evolución (bloque "fx" del JSON). */
import * as THREE from 'three';
import type { FighterRig } from './CharacterRenderer';
import type { FighterRuntime } from '../types/schema';
import { hashId } from './ModelKit';
import { AURA_EFFECTS, ACCESSORIES, PATH_EFFECTS, PIECES, parts, placeLayout, placeMotion, placePath } from './FxLibrary';

export const FX_AURAS = ['llamas', 'liquida', 'sombras', 'rayos', 'cristales', 'petalos'] as const;
export const FX_PARTICLES = ['chispas', 'burbujas', 'brasas', 'papel', 'hojas', 'esquirlas'] as const;
export const FX_ENTRANCES = ['columna', 'erupcion', 'implosion', 'torbellino', 'lluvia', 'sello'] as const;

const ALIASES: Record<string, string> = {
  llamas: 'llama:ascenso', liquida: 'anillo:helice', sombras: 'orbe:tormenta', rayos: 'rayo:cinturon', cristales: 'cristal:orbita', petalos: 'hoja:helice',
  chispas: 'rayo:ascenso', burbujas: 'anillo:ascenso', brasas: 'roca:ascenso', papel: 'pergamino:caida', hojas: 'hoja:caida', esquirlas: 'cristal:tormenta',
  columna: 'lanza:pilar', erupcion: 'roca:estallido', implosion: 'anillo:convergencia', torbellino: 'hoja:helice', lluvia: 'lanza:lluvia', sello: 'engranaje:orbita',
};

export interface TransformationFx {
  aura?: string;       // nombre clásico o "pieza:movimiento"
  aura2?: string;
  particulas?: string; // nombre clásico o "pieza:movimiento"
  accesorios?: string[]; // "pieza:disposicion" o "alas"
  entrada?: string;    // nombre clásico o "pieza:trayectoria"
  pose?: string;
  colores?: string[];
}

interface Layer { mesh: THREE.InstancedMesh; kind: 'motion' | 'layout'; how: string; size: number }
const ENTRY = 1.6;

export class TransformFx {
  private group = new THREE.Group();
  private layers: Layer[] = [];
  private entry?: { mesh: THREE.InstancedMesh; path: string };
  private formId = '';
  private age = 0;
  private dummy = new THREE.Object3D();

  constructor(private scene: THREE.Scene, private rig: FighterRig) {
    scene.add(this.group);
  }

  private instances(effect: string, count: number, colors: string[], glow: boolean): THREE.InstancedMesh {
    const [piece] = parts(effect);
    const mesh = new THREE.InstancedMesh(PIECES[piece](), new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    }), count);
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) mesh.setColorAt(i, new THREE.Color(colors[i % 3 === 2 ? colors.length - 1 : 0]));
    this.group.add(mesh);
    return mesh;
  }

  private clear(): void {
    for (const o of [...this.group.children] as THREE.InstancedMesh[]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
      o.dispose();
      this.group.remove(o);
    }
    this.layers = [];
    this.entry = undefined;
  }

  private build(f: FighterRuntime): void {
    this.clear();
    const form = f.activeForm!;
    const fx = form.fx ?? {};
    const stage = Math.max(1, f.transformStage);
    const h = hashId(`${f.definition.id}:${form.id}`);
    const pick = (list: readonly string[], n: number) => list[(h >>> n) % list.length];
    const name = (v: string | undefined, fallback: string) => (v ? ALIASES[v] ?? v : fallback);
    const colors = fx.colores?.length ? fx.colores : [form.auraColor, form.accentColor ?? '#ffffff'];
    const dark = fx.aura === 'sombras';

    // Cada evolución suma capas: aura, segunda aura, partículas y más accesorios
    const aura = name(fx.aura, pick(AURA_EFFECTS, 0));
    this.layers.push({ mesh: this.instances(aura, 16, colors, !dark), kind: 'motion', how: parts(aura)[1], size: 1 });
    if (fx.aura2 || stage >= 3) {
      const second = name(fx.aura2, pick(AURA_EFFECTS, 5));
      this.layers.push({ mesh: this.instances(second, 14, [...colors].reverse(), true), kind: 'motion', how: parts(second)[1], size: 0.8 });
    }
    const sparks = name(fx.particulas, pick(AURA_EFFECTS, 9));
    this.layers.push({ mesh: this.instances(sparks, Math.min(90, 30 + stage * 12), colors, true), kind: 'motion', how: parts(sparks)[1], size: 0.35 });

    const chosen = fx.accesorios ?? Array.from({ length: Math.min(3, stage) }, (_, i) => ACCESSORIES[1 + ((h >>> (i * 7)) + i * 37) % (ACCESSORIES.length - 1)]);
    chosen.filter((a) => a !== 'alas').slice(0, 4).forEach((a, i) => {
      const layout = parts(a)[1];
      const count = layout === 'cola' || layout === 'corona' || layout === 'halo' ? 10 : 6;
      this.layers.push({ mesh: this.instances(a, count, i % 2 ? [...colors].reverse() : colors, false), kind: 'layout', how: layout, size: 1 });
    });

    const entrance = name(fx.entrada, pick(PATH_EFFECTS, 3));
    this.entry = { mesh: this.instances(entrance, Math.min(70, 24 + stage * 8), colors, true), path: parts(entrance)[1] };
    this.age = 0;
  }

  update(f: FighterRuntime, dt: number, elapsed: number, intense: boolean): void {
    const form = f.activeForm;
    const active = Boolean(form) && f.hp > 0;
    this.group.visible = active;
    this.rig.auraShell.visible = this.rig.auraInner.visible = !active;
    if (active) this.rig.orbitShards.visible = false;
    if (!active) return;
    if (form!.id !== this.formId) {
      this.formId = form!.id;
      this.build(f);
    }
    this.age += dt;
    this.group.position.set(f.x, f.y, f.z);
    this.group.rotation.y = this.rig.smoothFacing;
    this.group.scale.setScalar(this.rig.baseScale);

    for (const layer of this.layers) {
      const max = layer.mesh.instanceMatrix.count;
      layer.mesh.count = intense || layer.kind === 'layout' ? max : Math.ceil(max / 3);
      for (let i = 0; i < layer.mesh.count; i++) {
        if (layer.kind === 'motion') placeMotion(this.dummy, layer.how, i, max, elapsed);
        else placeLayout(this.dummy, layer.how, i, max, elapsed);
        this.dummy.scale.multiplyScalar(layer.size);
        this.dummy.updateMatrix();
        layer.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      layer.mesh.instanceMatrix.needsUpdate = true;
    }

    const entry = this.entry!;
    const t = this.age / ENTRY;
    entry.mesh.visible = t < 1;
    if (t >= 1) return;
    const from = new THREE.Vector3(0, 0.3, 0);
    const to = new THREE.Vector3(0, 1.2, 0);
    for (let i = 0; i < entry.mesh.count; i++) {
      placePath(this.dummy, entry.path, i, entry.mesh.count, t, from, to);
      this.dummy.scale.multiplyScalar(1.3);
      this.dummy.updateMatrix();
      entry.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    entry.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.group);
  }
}
