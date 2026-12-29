import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  ArenaDefinition,
  BattleSnapshot,
  CameraMode,
  CharacterDefinition,
  VFXTrigger,
} from '../types/schema';
import { ArenaScatter } from './ArenaScatter';
import { PropRenderer } from './PropRenderer';
import { buildArenaScene, damageFloorSlabs, deformFloorMesh, syncArenaPillars, type BuiltArena } from './ArenaBuilder';
import { Ragdoll } from './Ragdoll';
import { AbilityFx } from './AbilityFx';
import { TransformFx } from './TransformFx';
import { CombatFx } from './CombatFx';
import { buildFighterRig, updateFighterRig, type FighterRig } from './CharacterRenderer';
import { GpuParticleSystem } from './GpuParticleSystem';
import { createCinematicPass, type CinematicPass } from './CinematicPass';

interface ActiveParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  grow?: number;
  rotSpeed?: number;
  gravity?: number;
  isRing?: boolean;
  isPillar?: boolean;
  isSpike?: boolean;
  spikeTargetY?: number;
  bounce?: boolean;
  shrink?: boolean;
}

interface ActiveLine {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface DetachedPartVisual {
  group: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  bleedTimer: number;
  settled: boolean;
}

export interface ProjectedLabel {
  x: number;
  y: number;
  visible: boolean;
}

// Reutilizar vectores a nivel de módulo para evitar GC en el bucle de renderizado
const _tmpMid = new THREE.Vector3();
const _tmpCamGoal = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();
const _tmpStart = new THREE.Vector3();
const _tmpEnd = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpPerp = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tmpActionFocus = new THREE.Vector3();
const _tmpActionTarget = new THREE.Vector3();
const _tmpActionSide = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Ajusta aquí la cámara dinámica: súbelos para verla más lejos. */
const CAMERA_MIN_DISTANCE = 18;
const CAMERA_ZOOM_OUT = 1.3;

export class SceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private energyLightA: THREE.PointLight;
  private energyLightB: THREE.PointLight;
  private clashLight: THREE.PointLight;
  private isSoftwareGl: boolean;
  private intenseEffects = true;
  private abilityFx: AbilityFx | null = null;
  private ragdolls = new WeakMap<FighterRig, Ragdoll>();
  private formFx = new WeakMap<FighterRig, TransformFx>();
  private combatFx = new WeakMap<FighterRig, CombatFx>();
  private builtArena: BuiltArena | null = null;
  private baseSkyTop = new THREE.Color('#283448');
  private baseSkyHorizon = new THREE.Color('#3a3430');
  private baseFogColor = new THREE.Color('#3a3430');
  private baseKeyIntensity = 2.5;
  private domainDomeGroup: THREE.Group | null = null;
  private domainDomeMat: THREE.MeshBasicMaterial | null = null;
  private domainRingA: THREE.Mesh | null = null;
  private domainRingB: THREE.Mesh | null = null;
  private fighterRigs: Array<FighterRig | null> = [];
  private projectileMeshes = new Map<string, THREE.Group>();
  private beamGroups = new Map<string, THREE.Group>();
  private clashGroup: THREE.Group | null = null;
  private meteorGroups = new Map<string, { rock: THREE.Mesh; ring: THREE.Mesh }>();
  private craterMeshes = new Map<number, THREE.Group>();
  private decalMeshes = new Map<number, THREE.Mesh>();
  private summonMeshes = new Map<string, THREE.Group>();
  private particles: ActiveParticle[] = [];
  private activeLines: ActiveLine[] = [];
  private detachedParts: DetachedPartVisual[] = [];
  private cameraMode: CameraMode = 'dynamic';
  private camYaw = 0;
  private orbitalAngle = 0.65;
  private actionFocusIdx = 0;
  private actionFocusTimer = 0;
  private propRenderer: PropRenderer | null = null;
  private scatter: ArenaScatter | null = null;
  private shakeIntensity = 0;
  private shakeTime = 0;
  private dutchTilt = 0;
  private trailTimer = 0;
  private fighterTrailTimer = 0;
  private stormTimer = 4.2;
  private lightningFlash = 0;
  private onThunder?: () => void;
  private resizeObserver: ResizeObserver;
  private frameId = 0;
  private disposed = false;
  // Motor Gráfico 2.0: partículas GPU agrupadas + pase cinematográfico
  private gpuParticles: GpuParticleSystem | null = null;
  private cinematicPass: CinematicPass | null = null;
  private cinematicTime = 0;
  /** 0..1 Intensidad del desenfoque radial de velocidad (speed rush). */
  private speedRush = 0;
  /** 0..1 Fuerza del tinte azul de cámara lenta. */
  private slowmoTint = 0;
  /** 0..1 Profundidad extra de viñeta en KO / remates. */
  private dramaVignette = 0;
  /** 0..1 Pulso de aberración cromática ligado a impactos. */
  private impactAberration = 0;
  private sharedSphereGeo = new THREE.SphereGeometry(0.18, 8, 8);
  private sharedDropletGeo = new THREE.SphereGeometry(0.14, 7, 7);
  private sharedDebrisGeo = new THREE.DodecahedronGeometry(0.32, 0);
  private sharedRingGeo = new THREE.RingGeometry(0.6, 1.0, 32);
  private sharedTorusGeo = new THREE.TorusGeometry(1.0, 0.085, 8, 28);
  private sharedBeamGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
  private sharedSlashGeo = new THREE.TorusGeometry(1.0, 0.085, 6, 24, Math.PI * 0.85);
  private sharedDecalGeo = new THREE.PlaneGeometry(2, 2);
  private sharedSpikeGeo = new THREE.ConeGeometry(0.34, 2.35, 5);
  private sharedDustGeo = new THREE.SphereGeometry(0.55, 7, 7);

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || 1280;
    const initH = container.clientHeight || 720;
    this.renderer.setSize(initW, initH);
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#161c28');
    this.scene.fog = new THREE.FogExp2('#161c28', 0.012);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, initW / initH, 0.2, 260);
    this.camera.position.set(0, 8.5, 21);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 42;
    this.controls.target.set(0, 1.4, 0);

    // Iluminación de 3 puntos cinematográfica cálida/fría
    this.hemiLight = new THREE.HemisphereLight('#8fa9cc', '#443528', 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffd49b', 2.7);
    this.keyLight.position.set(16, 26, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 120;
    this.keyLight.shadow.camera.left = -40;
    this.keyLight.shadow.camera.right = 40;
    this.keyLight.shadow.camera.top = 40;
    this.keyLight.shadow.camera.bottom = -40;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#7cb7e8', 1.25);
    this.rimLight.position.set(-18, 12, -16);
    this.scene.add(this.rimLight);

    // Luces puntuales dinámicas para auras, rayos, meteoros y transformaciones
    this.energyLightA = new THREE.PointLight('#ef4444', 0, 16, 1.6);
    this.energyLightB = new THREE.PointLight('#38bdf8', 0, 16, 1.6);
    this.clashLight = new THREE.PointLight('#ffffff', 0, 28, 1.3);
    this.scene.add(this.energyLightA, this.energyLightB, this.clashLight);

    // Post-procesado con bloom fino y controlado solo en GPUs reales
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.14, 0.28, 0.94);
      this.composer.addPass(this.bloomPass);
      // Motor Gráfico 2.0: desenfoque radial + aberración + viñeta + grano + tinte
      this.cinematicPass = createCinematicPass();
      this.composer.addPass(this.cinematicPass);
      this.composer.addPass(new OutputPass());
    }

    // Motor Gráfico 2.0: sistema de partículas GPU agrupadas (siempre activo,
    // también en GL por software: un único draw call para miles de chispas).
    this.gpuParticles = new GpuParticleSystem(this.scene, 4500);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  public isSoftwareRenderer(): boolean {
    return this.isSoftwareGl;
  }

  public setIntenseEffects(enabled: boolean): void {
    this.intenseEffects = enabled;
    for (const m of this.decalMeshes.values()) {
      if (m.userData.kind === 'crimson') m.visible = enabled;
    }
  }

  public setOnThunder(cb: () => void): void {
    this.onThunder = cb;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.controls.enabled = mode === 'free';
  }

  public loadArena(arena: ArenaDefinition): void {
    this.clearDynamicEntities();
    this.abilityFx?.dispose();
    this.abilityFx = null;
    this.propRenderer?.dispose();
    this.propRenderer = null;
    this.scatter?.dispose();
    this.scatter = null;
    if (this.builtArena) {
      this.scene.remove(this.builtArena.group);
      this.builtArena.dispose();
    }
    this.scene.background = new THREE.Color(arena.skyColor);
    this.scene.fog = new THREE.FogExp2(arena.fogColor, arena.fogDensity);
    this.hemiLight.color.set(arena.ambientLightColor);
    this.hemiLight.groundColor.set(arena.groundLightColor);
    this.keyLight.color.set(arena.keyLightColor);
    this.keyLight.intensity = arena.keyLightIntensity;
    this.baseFogColor.set(arena.fogColor);
    this.baseKeyIntensity = arena.keyLightIntensity;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.builtArena = buildArenaScene(arena, maxAniso);
    if (this.builtArena.skyUniforms) {
      this.baseSkyTop.copy(this.builtArena.skyUniforms.topColor.value);
      this.baseSkyHorizon.copy(this.builtArena.skyUniforms.horizonColor.value);
    }
    this.scene.add(this.builtArena.group);
    this.scatter = new ArenaScatter(this.scene, arena);
    this.ensureDomainDome(arena.radius);
  }

  public renderIdle(elapsed: number): void {
    const angle = elapsed * 0.14;
    this.camera.position.set(Math.sin(angle) * 34, 13.5 + Math.sin(elapsed * 0.35) * 1.4, Math.cos(angle) * 34);
    this.camera.lookAt(0, 2.2, 0);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private ensureDomainDome(arenaRadius: number): void {
    if (this.domainDomeGroup) {
      this.scene.remove(this.domainDomeGroup);
      this.disposeGroup(this.domainDomeGroup);
      this.domainDomeGroup = null;
    }
    const g = new THREE.Group();
    const domeGeo = new THREE.SphereGeometry(arenaRadius + 3.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    this.domainDomeMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const domeShell = new THREE.Mesh(domeGeo, this.domainDomeMat);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.domainRingA = new THREE.Mesh(new THREE.TorusGeometry(arenaRadius + 1.8, 0.22, 8, 56), ringMatA);
    this.domainRingA.rotation.x = Math.PI / 2;
    this.domainRingA.position.y = 4.5;
    this.domainRingB = new THREE.Mesh(new THREE.TorusGeometry(arenaRadius * 0.85, 0.16, 8, 48), ringMatB);
    this.domainRingB.position.y = 8.2;
    g.add(domeShell, this.domainRingA, this.domainRingB);
    g.visible = false;
    this.domainDomeGroup = g;
    this.scene.add(g);
  }

  public loadFighters(
    charA: CharacterDefinition,
    charB: CharacterDefinition,
    extraFighters?: CharacterDefinition[]
  ): void {
    for (const rig of this.fighterRigs) {
      if (rig) {
        this.scene.remove(rig.root);
        rig.dispose();
      }
    }
    this.fighterRigs = [];
    this.clearDynamicEntities();
    if (!this.builtArena) return;
    const shadowTex = this.builtArena.textures.contactShadow;
    const auraFlameTex = this.builtArena.textures.auraFlame;
    const list = extraFighters && extraFighters.length > 0 ? [charA, charB, ...extraFighters] : [charA, charB];
    for (const ch of list) {
      const rig = buildFighterRig(ch, shadowTex, auraFlameTex);
      const fx = new CombatFx(this.scene, rig);
      this.combatFx.set(rig, fx);
      const formFx = new TransformFx(this.scene, rig);
      this.formFx.set(rig, formFx);
      this.ragdolls.set(rig, new Ragdoll(rig));
      const disposeRig = rig.dispose;
      rig.dispose = () => {
        fx.dispose();
        formFx.dispose();
        disposeRig();
      };
      this.fighterRigs.push(rig);
      this.scene.add(rig.root);
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private disposeGroup(group: THREE.Group): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (
          obj.geometry !== this.sharedBeamGeo &&
          obj.geometry !== this.sharedRingGeo &&
          obj.geometry !== this.sharedTorusGeo &&
          obj.geometry !== this.sharedSphereGeo &&
          obj.geometry !== this.sharedDropletGeo &&
          obj.geometry !== this.sharedDebrisGeo &&
          obj.geometry !== this.sharedSlashGeo &&
          obj.geometry !== this.sharedDecalGeo &&
          obj.geometry !== this.sharedSpikeGeo &&
          obj.geometry !== this.sharedDustGeo
        ) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) mat.dispose();
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  private clearDynamicEntities(): void {
    for (const g of this.projectileMeshes.values()) {
      this.scene.remove(g);
      this.disposeGroup(g);
    }
    this.projectileMeshes.clear();

    for (const g of this.beamGroups.values()) {
      this.scene.remove(g);
      this.disposeGroup(g);
    }
    this.beamGroups.clear();

    if (this.clashGroup) {
      this.scene.remove(this.clashGroup);
      this.disposeGroup(this.clashGroup);
      this.clashGroup = null;
    }

    for (const entry of this.meteorGroups.values()) {
      this.scene.remove(entry.rock);
      this.scene.remove(entry.ring);
      entry.rock.geometry.dispose();
      (entry.rock.material as THREE.Material).dispose();
      (entry.ring.material as THREE.Material).dispose();
    }
    this.meteorGroups.clear();

    for (const c of this.craterMeshes.values()) {
      this.scene.remove(c);
      this.disposeGroup(c);
    }
    this.craterMeshes.clear();

    for (const d of this.decalMeshes.values()) {
      this.scene.remove(d);
      (d.material as THREE.Material).dispose();
    }
    this.decalMeshes.clear();

    for (const g of this.summonMeshes.values()) {
      this.scene.remove(g);
      this.disposeGroup(g);
    }
    this.summonMeshes.clear();

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];

    for (const l of this.activeLines) {
      this.scene.remove(l.line);
      l.line.geometry.dispose();
      (l.line.material as THREE.Material).dispose();
    }
    this.activeLines = [];

    for (const dp of this.detachedParts) {
      this.scene.remove(dp.group);
      this.disposeGroup(dp.group);
    }
    this.detachedParts = [];

    // Motor Gráfico 2.0: limpiar partículas GPU y estados cinematográficos
    this.gpuParticles?.clear();
    this.speedRush = 0;
    this.slowmoTint = 0;
    this.impactAberration = 0;
    this.dramaVignette = 0;
  }

  public spawnVfx(trigger: VFXTrigger): void {
    if (trigger.kind === 'ability_fx') {
      if (trigger.abilityFx) {
        this.abilityFx ??= new AbilityFx(this.scene);
        this.abilityFx.spawn(
          trigger.abilityFx,
          new THREE.Vector3(trigger.x, trigger.y, trigger.z),
          new THREE.Vector3(trigger.targetX ?? trigger.x, trigger.targetY ?? trigger.y, trigger.targetZ ?? trigger.z),
          trigger.radius ?? 3.5
        );
      }
      return;
    }
    const col = new THREE.Color(trigger.color);

    // Salpicaduras carmesí estilizadas
    if (trigger.kind === 'crimson_splatter') {
      if (!this.intenseEffects) return;
      const scale = trigger.radius ?? 1.0;
      const count = Math.round(11 * scale);
      const dx = trigger.dirX ?? 0;
      const dz = trigger.dirZ ?? 0;
      for (let i = 0; i < count; i++) {
        const isDark = i % 3 === 0;
        const mat = new THREE.MeshBasicMaterial({
          color: isDark ? '#5c0710' : '#dc2626',
          transparent: true,
          opacity: 0.94,
        });
        const drop = new THREE.Mesh(this.sharedDropletGeo, mat);
        drop.position.set(trigger.x, trigger.y, trigger.z);
        drop.scale.setScalar(0.6 + Math.random() * 0.9 * Math.min(1.4, scale));
        const spread = 0.85;
        const vx = dx * (4 + Math.random() * 6) + (Math.random() - 0.5) * 6 * spread;
        const vz = dz * (4 + Math.random() * 6) + (Math.random() - 0.5) * 6 * spread;
        const vy = 2.5 + Math.random() * 5.2;
        this.scene.add(drop);
        this.particles.push({
          mesh: drop,
          vx,
          vy,
          vz,
          life: 0.65 + Math.random() * 0.3,
          maxLife: 0.95,
          gravity: 16,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.14 * scale);
      return;
    }

    // Polvo volumétrico persistente al impactar suelo, muros, pilares o transformaciones
    if (trigger.kind === 'dust_plume') {
      const r = trigger.radius ?? 3.5;
      const count = 10;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(trigger.color).lerp(new THREE.Color('#c8bfb2'), 0.45),
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(this.sharedDustGeo, mat);
        puff.position.set(
          trigger.x + Math.cos(a) * r * 0.25,
          Math.max(0.25, trigger.y),
          trigger.z + Math.sin(a) * r * 0.25
        );
        puff.scale.setScalar(0.85 + Math.random() * 0.75);
        this.scene.add(puff);
        this.particles.push({
          mesh: puff,
          vx: Math.cos(a) * (1.4 + Math.random() * 2.0),
          vy: 0.85 + Math.random() * 1.6,
          vz: Math.sin(a) * (1.4 + Math.random() * 2.0),
          life: 1.9 + Math.random() * 0.9,
          maxLife: 2.8,
          grow: 2.9,
          isRing: true,
        });
      }
      return;
    }

    // Choque cuerpo a cuerpo con estrella de chispas radiales
    if (trigger.kind === 'melee_clash') {
      const count = 14;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ffffff' : (trigger.secondaryColor ?? '#fde047'),
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spark = new THREE.Mesh(this.sharedSphereGeo, mat);
        spark.position.set(trigger.x, trigger.y, trigger.z);
        spark.scale.set(0.6, 0.6, 2.2);
        const a = (i / count) * Math.PI * 2;
        const elev = (Math.random() - 0.5) * 0.8;
        const spd = 7.5 + Math.random() * 8.5;
        this.scene.add(spark);
        this.particles.push({
          mesh: spark,
          vx: Math.cos(a) * spd,
          vy: elev * spd + 1.5,
          vz: Math.sin(a) * spd,
          life: 0.32 + Math.random() * 0.14,
          maxLife: 0.46,
          shrink: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.52);
      return;
    }

    // Apertura de dominio / remate final
    if (trigger.kind === 'domain_open' || trigger.kind === 'finisher_burst') {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.sharedRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(trigger.x, Math.max(0.2, trigger.y), trigger.z);
      this.scene.add(ring);
      this.particles.push({
        mesh: ring,
        vx: 0,
        vy: trigger.kind === 'domain_open' ? 2.2 : 0.8,
        vz: 0,
        life: 0.95,
        maxLife: 0.95,
        grow: (trigger.radius ?? 14) * 2.2,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, trigger.kind === 'finisher_burst' ? 1.05 : 0.68);
      return;
    }

    // Vórtice de fuego
    if (trigger.kind === 'fire_vortex') {
      const r = trigger.radius ?? 2.6;
      for (let i = 0; i < 4; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? col : '#fde047',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedTorusGeo, mat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(trigger.x, trigger.y + 0.35 + i * 0.72, trigger.z);
        ring.scale.setScalar(r * (0.45 + i * 0.16));
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: 3.4 + i * 0.8,
          vz: 0,
          life: 0.58 + i * 0.08,
          maxLife: 0.72,
          grow: 1.4,
          rotSpeed: 8 + i * 2,
          isRing: true,
        });
      }
      for (let i = 0; i < 10; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#fb923c' : '#fef08a',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ember = new THREE.Mesh(this.sharedSphereGeo, mat);
        ember.position.set(trigger.x, trigger.y + 0.3, trigger.z);
        const a = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 4.0;
        this.scene.add(ember);
        this.particles.push({
          mesh: ember,
          vx: Math.cos(a) * spd,
          vy: 4.5 + Math.random() * 5.5,
          vz: Math.sin(a) * spd,
          life: 0.65,
          maxLife: 0.65,
          gravity: 4,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      return;
    }

    // Picos de hielo emergiendo del suelo
    if (trigger.kind === 'ice_spikes') {
      const r = trigger.radius ?? 2.6;
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dist = 0.6 + Math.random() * r * 0.65;
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: '#38bdf8',
          emissiveIntensity: 0.8,
          transparent: true,
          opacity: 0.88,
          roughness: 0.12,
          metalness: 0.25,
        });
        const spike = new THREE.Mesh(this.sharedSpikeGeo, mat);
        const hScale = 0.75 + Math.random() * 0.75;
        spike.scale.set(0.85, hScale, 0.85);
        spike.position.set(trigger.x + Math.cos(a) * dist, -0.9, trigger.z + Math.sin(a) * dist);
        spike.rotation.z = (Math.random() - 0.5) * 0.38;
        spike.rotation.x = (Math.random() - 0.5) * 0.38;
        this.scene.add(spike);
        this.particles.push({
          mesh: spike,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 1.05,
          maxLife: 1.05,
          isSpike: true,
          spikeTargetY: 0.7 * hScale,
          isRing: true,
        });
      }
      return;
    }

    // Rayo eléctrico 3D dentado
    if (trigger.kind === 'lightning_arc') {
      const tx = trigger.targetX ?? trigger.x;
      const ty = trigger.targetY ?? 0.6;
      const tz = trigger.targetZ ?? trigger.z;
      const segments = 12;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const jitter = i === 0 || i === segments ? 0 : 0.85;
        pts.push(
          new THREE.Vector3(
            THREE.MathUtils.lerp(trigger.x, tx, t) + (Math.random() - 0.5) * jitter,
            THREE.MathUtils.lerp(trigger.y, ty, t) + (Math.random() - 0.5) * jitter * 0.5,
            THREE.MathUtils.lerp(trigger.z, tz, t) + (Math.random() - 0.5) * jitter
          )
        );
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 1,
      });
      const line = new THREE.Line(geo, mat);
      this.scene.add(line);
      this.activeLines.push({ line, life: 0.24, maxLife: 0.24 });

      const flashRing = new THREE.Mesh(
        this.sharedRingGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      flashRing.rotation.x = -Math.PI / 2;
      flashRing.position.set(tx, Math.max(0.12, ty * 0.3), tz);
      this.scene.add(flashRing);
      this.particles.push({
        mesh: flashRing,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.36,
        maxLife: 0.36,
        grow: 3.4,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
      return;
    }

    // Implosión oscura / arcana
    if (trigger.kind === 'void_implosion') {
      const r = trigger.radius ?? 2.4;
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#0b0614',
        transparent: true,
        opacity: 0.92,
      });
      const core = new THREE.Mesh(this.sharedSphereGeo, coreMat);
      core.position.set(trigger.x, trigger.y, trigger.z);
      core.scale.setScalar(r * 2.2);
      core.userData.baseScale = r * 2.2;
      this.scene.add(core);
      this.particles.push({
        mesh: core,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.42,
        maxLife: 0.42,
        shrink: true,
        isRing: true,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.sharedTorusGeo, ringMat);
      ring.position.set(trigger.x, trigger.y, trigger.z);
      ring.scale.setScalar(r * 1.35);
      this.scene.add(ring);
      this.particles.push({
        mesh: ring,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.48,
        maxLife: 0.48,
        rotSpeed: 9,
        grow: 1.8,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      return;
    }

    // Lanza celestial sagrada descendiendo del cielo
    if (trigger.kind === 'holy_lance') {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fef9c3',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const lance = new THREE.Mesh(this.sharedBeamGeo, mat);
      lance.position.set(trigger.x, 12, trigger.z);
      lance.scale.set(0.65, 24, 0.65);
      this.scene.add(lance);
      this.particles.push({
        mesh: lance,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.56,
        maxLife: 0.56,
        isPillar: true,
        isRing: true,
      });
      for (let i = 0; i < 2; i++) {
        const halo = new THREE.Mesh(
          this.sharedRingGeo,
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.set(trigger.x, 0.22 + i * 1.8, trigger.z);
        this.scene.add(halo);
        this.particles.push({
          mesh: halo,
          vx: 0,
          vy: i * 1.4,
          vz: 0,
          life: 0.52,
          maxLife: 0.52,
          grow: 4.5,
          isRing: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
      return;
    }

    // Nube venenosa
    if (trigger.kind === 'poison_cloud') {
      const r = trigger.radius ?? 2.4;
      for (let i = 0; i < 8; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#10b981' : '#4ade80',
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(this.sharedDustGeo, mat);
        const a = Math.random() * Math.PI * 2;
        puff.position.set(trigger.x + Math.cos(a) * 0.8, trigger.y + 0.3, trigger.z + Math.sin(a) * 0.8);
        this.scene.add(puff);
        this.particles.push({
          mesh: puff,
          vx: Math.cos(a) * (1.0 + Math.random() * r * 0.4),
          vy: 0.6 + Math.random() * 1.4,
          vz: Math.sin(a) * (1.0 + Math.random() * r * 0.4),
          life: 1.05,
          maxLife: 1.05,
          grow: 1.7,
          isRing: true,
        });
      }
      return;
    }

    // Estallido progresivo de evolución / transformación
    if (trigger.kind === 'evolution_burst') {
      const r = trigger.radius ?? 6;
      const col2 = trigger.secondaryColor ?? '#ffffff';
      for (let i = 0; i < 2; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i === 0 ? col : col2,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedTorusGeo, mat);
        ring.rotation.x = i === 0 ? Math.PI / 2 : 0.45;
        ring.position.set(trigger.x, trigger.y, trigger.z);
        ring.scale.setScalar(0.9 + i * 0.5);
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: i * 1.2,
          vz: 0,
          life: 0.82,
          maxLife: 0.82,
          grow: r * 1.35,
          rotSpeed: i === 0 ? 4 : -6,
          isRing: true,
        });
      }
      this.dutchTilt = 0.045;
      return;
    }

    // Onda expansiva mortal de KO
    if (trigger.kind === 'death_shockwave') {
      const r = trigger.radius ?? 10;
      for (let i = 0; i < 2; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i === 0 ? col : '#ef4444',
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedRingGeo, mat);
        ring.rotation.x = i === 0 ? -Math.PI / 2 : 0;
        ring.position.set(trigger.x, trigger.y, trigger.z);
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 1.05,
          maxLife: 1.05,
          grow: r * 1.9,
          isRing: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 1.05);
      this.dutchTilt = 0.068;
      return;
    }

    // Desmembramiento estilizado con partes 3D físicas que rebotan en el suelo
    if (trigger.kind === 'dismember_burst') {
      const part = trigger.part ?? 'weapon';
      if (part !== 'weapon' && !this.intenseEffects) return;
      const group = new THREE.Group();
      const primMat = new THREE.MeshStandardMaterial({
        color: trigger.color,
        roughness: 0.45,
        metalness: 0.4,
      });
      const accMat = new THREE.MeshStandardMaterial({
        color: trigger.secondaryColor ?? '#e2e8f0',
        roughness: 0.28,
        metalness: 0.78,
      });
      if (part === 'leftArm' || part === 'rightArm') {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 8), primMat);
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), accMat);
        glove.position.y = -0.38;
        group.add(seg, glove);
      } else if (part === 'leftWing' || part === 'rightWing') {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.08), accMat);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.1), primMat);
        trim.position.y = -0.22;
        group.add(blade, trim);
      } else if (part === 'horns') {
        const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 7), accMat);
        h1.position.x = -0.14;
        h1.rotation.z = 0.45;
        const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 7), accMat);
        h2.position.x = 0.14;
        h2.rotation.z = -0.45;
        group.add(h1, h2);
      } else if (part === 'crown') {
        const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 6, 1, true), accMat);
        group.add(cr);
      } else {
        // Arma desprendida
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.05), accMat);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.12), primMat);
        guard.position.y = -0.48;
        group.add(blade, guard);
      }
      group.position.set(trigger.x, trigger.y, trigger.z);
      this.scene.add(group);
      this.detachedParts.push({
        group,
        vx: (trigger.dirX ?? 0) * (5 + Math.random() * 4.5),
        vy: 5.5 + (trigger.dirY ?? 0.5) * 4.2,
        vz: (trigger.dirZ ?? 0) * (5 + Math.random() * 4.5),
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 14,
        life: 16,
        bleedTimer: part === 'weapon' ? 99 : 0.05,
        settled: false,
      });
      return;
    }

    // Arco brillante de corte (melee anime)
    if (trigger.kind === 'slash_arc') {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const arc = new THREE.Mesh(this.sharedSlashGeo, mat);
      arc.position.set(trigger.x, trigger.y, trigger.z);
      arc.rotation.y = Math.atan2(trigger.dirX ?? 0, trigger.dirZ ?? 1) + Math.PI * 0.5;
      arc.rotation.x = Math.PI * 0.35 + (Math.random() - 0.5) * 0.9;
      arc.scale.setScalar(trigger.radius ?? 2.2);
      this.scene.add(arc);
      this.particles.push({
        mesh: arc,
        vx: (trigger.dirX ?? 0) * 3,
        vy: 0,
        vz: (trigger.dirZ ?? 0) * 3,
        life: 0.24,
        maxLife: 0.24,
        grow: 0.9,
        rotSpeed: 8,
        isRing: true,
      });
      return;
    }

    // Columna de energía épica para transformaciones anime
    if (trigger.kind === 'transform_pillar') {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        map: this.builtArena?.textures.auraFlame,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const pillar = new THREE.Mesh(this.sharedBeamGeo, mat);
      pillar.position.set(trigger.x, 16, trigger.z);
      pillar.scale.set(trigger.radius ?? 4.2, 34, trigger.radius ?? 4.2);
      this.scene.add(pillar);
      this.particles.push({
        mesh: pillar,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 1.25,
        maxLife: 1.25,
        isPillar: true,
        isRing: true,
        rotSpeed: 5.5,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const core = new THREE.Mesh(this.sharedBeamGeo, coreMat);
      core.position.set(trigger.x, 16, trigger.z);
      core.scale.set((trigger.radius ?? 4.2) * 0.42, 34, (trigger.radius ?? 4.2) * 0.42);
      this.scene.add(core);
      this.particles.push({
        mesh: core,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.85,
        maxLife: 0.85,
        isPillar: true,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
      return;
    }

    // Estela / imagen fantasma en esquivas y teletransportes
    if (trigger.kind === 'afterimage') {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ghost = new THREE.Mesh(this.sharedBeamGeo, mat);
      ghost.position.set(trigger.x, trigger.y + 1.0, trigger.z);
      ghost.scale.set(0.42, 2.0, 0.42);
      this.scene.add(ghost);
      this.particles.push({
        mesh: ghost,
        vx: 0,
        vy: 0.4,
        vz: 0,
        life: 0.28,
        maxLife: 0.28,
        isRing: true,
      });
      return;
    }

    // ==================== NUEVOS VFX DEL SISTEMA EXTENDIDO ====================

    // Líneas de velocidad supersónica alrededor del lanzador
    if (trigger.kind === 'speed_lines') {
      this.speedRush = Math.max(this.speedRush, 0.5);
      const r = trigger.radius ?? 2.2;
      const count = 14;
      const dx = trigger.dirX ?? 0;
      const dz = trigger.dirZ ?? 0;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#ffffff' : col,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const streak = new THREE.Mesh(this.sharedSphereGeo, mat);
        const a = Math.random() * Math.PI * 2;
        const rr = r * (0.7 + Math.random() * 1.1);
        streak.position.set(
          trigger.x + Math.cos(a) * rr,
          trigger.y + 0.3 + Math.random() * 2.2,
          trigger.z + Math.sin(a) * rr
        );
        streak.scale.set(0.5, 0.5, 3.2 + Math.random() * 3.5);
        if (dx !== 0 || dz !== 0) streak.lookAt(trigger.x - dx * 8, streak.position.y, trigger.z - dz * 8);
        this.scene.add(streak);
        this.particles.push({
          mesh: streak,
          vx: -dx * (9 + Math.random() * 8),
          vy: 0,
          vz: -dz * (9 + Math.random() * 8),
          life: 0.3,
          maxLife: 0.3,
        });
      }
      return;
    }

    // Abanico de imágenes fantasma a lo largo del arranque
    if (trigger.kind === 'speed_clones') {
      const tx = trigger.targetX ?? trigger.x + (trigger.dirX ?? 1) * 6;
      const tz = trigger.targetZ ?? trigger.z + (trigger.dirZ ?? 0) * 6;
      const count = 7;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.42 - t * 0.26,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ghost = new THREE.Mesh(this.sharedBeamGeo, mat);
        ghost.position.set(
          THREE.MathUtils.lerp(trigger.x, tx, t),
          trigger.y + 1.0,
          THREE.MathUtils.lerp(trigger.z, tz, t)
        );
        ghost.scale.set(0.42, 2.0, 0.42);
        this.scene.add(ghost);
        this.particles.push({
          mesh: ghost,
          vx: 0,
          vy: 0.25,
          vz: 0,
          life: 0.3 + (1 - t) * 0.35,
          maxLife: 0.65,
          isRing: true,
        });
      }
      return;
    }

    // Túnel de warp: anillos que pasan hacia delante a gran velocidad
    if (trigger.kind === 'speed_tunnel') {
      this.speedRush = Math.max(this.speedRush, 0.68);
      const dx = trigger.dirX ?? 0;
      const dz = trigger.dirZ ?? 0;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dx / len;
      const nz = dz / len;
      const count = 9;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? col : '#ffffff',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedRingGeo, mat);
        ring.position.set(
          trigger.x - nx * i * 0.9,
          trigger.y + 1.1,
          trigger.z - nz * i * 0.9
        );
        ring.lookAt(trigger.x + nx * 10, trigger.y + 1.1, trigger.z + nz * 10);
        ring.scale.setScalar(1.6 + i * 0.5);
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: nx * 16,
          vy: 0,
          vz: nz * 16,
          life: 0.38,
          maxLife: 0.38,
          grow: 0.8,
          isRing: true,
        });
      }
      return;
    }

    // Nova de relámpagos radiales con núcleo incandescente
    if (trigger.kind === 'lightning_nova') {
      const count = 10;
      const r = trigger.radius ?? 4.5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const tx = trigger.x + Math.cos(a) * r;
        const tz = trigger.z + Math.sin(a) * r;
        const pts: THREE.Vector3[] = [];
        const segments = 7;
        for (let s = 0; s <= segments; s++) {
          const t = s / segments;
          const jit = s === 0 || s === segments ? 0 : 1.1;
          pts.push(
            new THREE.Vector3(
              THREE.MathUtils.lerp(trigger.x, tx, t) + (Math.random() - 0.5) * jit,
              trigger.y + (Math.random() - 0.5) * jit * 0.6 + Math.sin(t * Math.PI) * 0.5,
              THREE.MathUtils.lerp(trigger.z, tz, t) + (Math.random() - 0.5) * jit
            )
          );
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: i % 3 === 0 ? '#fef08a' : col,
          transparent: true,
          opacity: 1,
        });
        const line = new THREE.Line(geo, mat);
        this.scene.add(line);
        this.activeLines.push({ line, life: 0.3, maxLife: 0.3 });
      }
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const core = new THREE.Mesh(this.sharedSphereGeo, coreMat);
      core.position.set(trigger.x, trigger.y, trigger.z);
      core.scale.setScalar(r * 1.6);
      core.userData.baseScale = r * 1.6;
      this.scene.add(core);
      this.particles.push({
        mesh: core,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.4,
        maxLife: 0.4,
        shrink: true,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
      this.lightningFlash = Math.max(this.lightningFlash, 0.55);
      return;
    }

    // Rayo colosal descendiendo del cielo sobre el objetivo
    if (trigger.kind === 'sky_lightning') {
      const tx = trigger.targetX ?? trigger.x;
      const tz = trigger.targetZ ?? trigger.z;
      const topY = 26;
      for (let b = 0; b < 2; b++) {
        const pts: THREE.Vector3[] = [];
        const segments = 14;
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const jit = i === 0 || i === segments ? 0 : 1.8 - b * 0.5;
          pts.push(
            new THREE.Vector3(
              THREE.MathUtils.lerp(trigger.x, tx, t) + (Math.random() - 0.5) * jit,
              THREE.MathUtils.lerp(topY, trigger.y, t),
              THREE.MathUtils.lerp(trigger.z, tz, t) + (Math.random() - 0.5) * jit
            )
          );
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: b === 0 ? '#ffffff' : col,
          transparent: true,
          opacity: b === 0 ? 1 : 0.6,
        });
        const line = new THREE.Line(geo, mat);
        this.scene.add(line);
        this.activeLines.push({ line, life: 0.36, maxLife: 0.36 });
      }
      const impactMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const impactRing = new THREE.Mesh(this.sharedRingGeo, impactMat);
      impactRing.rotation.x = -Math.PI / 2;
      impactRing.position.set(tx, Math.max(0.14, trigger.y), tz);
      this.scene.add(impactRing);
      this.particles.push({
        mesh: impactRing,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.5,
        maxLife: 0.5,
        grow: (trigger.radius ?? 6) * 2.4,
        isRing: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      this.lightningFlash = Math.max(this.lightningFlash, 0.9);
      return;
    }

    // Anillo sónico expansivo de alta velocidad (aplauso / onda de choque supersónica)
    if (trigger.kind === 'sonic_ring') {
      const r = trigger.radius ?? 8;
      for (let i = 0; i < 2; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i === 0 ? '#ffffff' : col,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedRingGeo, mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(trigger.x, Math.max(0.18, trigger.y - i * 0.6), trigger.z);
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0.5,
          maxLife: 0.5,
          grow: r * 2.6,
          isRing: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.62);
      return;
    }

    // Burbuja persistente de distorsión temporal con anillos orbitales
    if (trigger.kind === 'time_distortion') {
      this.slowmoTint = Math.max(this.slowmoTint, 0.8);
      const r = trigger.radius ?? 4;
      const bubbleMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const bubble = new THREE.Mesh(this.sharedSphereGeo, bubbleMat);
      bubble.position.set(trigger.x, trigger.y + 1.0, trigger.z);
      bubble.scale.setScalar(r * 5);
      this.scene.add(bubble);
      this.particles.push({
        mesh: bubble,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 1.5,
        maxLife: 1.5,
        isRing: true,
      });
      for (let i = 0; i < 3; i++) {
        const rmat = new THREE.MeshBasicMaterial({
          color: i % 2 ? '#ffffff' : col,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.sharedTorusGeo, rmat);
        ring.position.set(trigger.x, trigger.y + 1.0, trigger.z);
        ring.rotation.x = Math.PI / 2 + (i - 1) * 0.5;
        ring.rotation.z = i * 1.1;
        ring.scale.setScalar(r * (0.8 + i * 0.35));
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: 0,
          vz: 0,
          life: 1.4,
          maxLife: 1.4,
          rotSpeed: i % 2 ? 4 : -3,
          grow: 0.5,
          isRing: true,
        });
      }
      this.dutchTilt = 0.03;
      return;
    }

    // Torbellino ascendente de anillos giratorios
    if (trigger.kind === 'tornado') {
      const r = trigger.radius ?? 2.8;
      const count = 8;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#ffffff' : col,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(this.sharedTorusGeo, mat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(trigger.x, 0.4 + i * 0.85, trigger.z);
        ring.scale.setScalar(r * (0.5 + i * 0.22));
        this.scene.add(ring);
        this.particles.push({
          mesh: ring,
          vx: 0,
          vy: 2.6 + i * 0.5,
          vz: 0,
          life: 0.6 + i * 0.06,
          maxLife: 1.05,
          rotSpeed: 10 + i * 2,
          grow: 0.8,
          isRing: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
      return;
    }

    // Orbe eléctrico con anillos orbitales y chispas
    if (trigger.kind === 'lightning_orb') {
      const r = trigger.radius ?? 1.6;
      const core = new THREE.Mesh(
        this.sharedSphereGeo,
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      core.position.set(trigger.x, trigger.y, trigger.z);
      core.scale.setScalar(r * 4);
      core.userData.baseScale = r * 4;
      this.scene.add(core);
      this.particles.push({
        mesh: core,
        vx: 0,
        vy: 0.2,
        vz: 0,
        life: 0.55,
        maxLife: 0.55,
        shrink: true,
        isRing: true,
      });
      for (let i = 0; i < 3; i++) {
        const omat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const oring = new THREE.Mesh(this.sharedTorusGeo, omat);
        oring.position.set(trigger.x, trigger.y, trigger.z);
        oring.scale.setScalar(r * (1.1 + i * 0.5));
        oring.rotation.x = Math.PI / 2 + i * 0.7;
        oring.rotation.y = i * 1.2;
        this.scene.add(oring);
        this.particles.push({
          mesh: oring,
          vx: 0,
          vy: 0.15,
          vz: 0,
          life: 0.6,
          maxLife: 0.6,
          rotSpeed: 6 + i * 3,
          grow: 0.6,
          isRing: true,
        });
      }
      for (let i = 0; i < 8; i++) {
        const smat = new THREE.MeshBasicMaterial({
          color: i % 2 ? '#fef08a' : col,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spark = new THREE.Mesh(this.sharedSphereGeo, smat);
        spark.position.set(trigger.x, trigger.y, trigger.z);
        const a = Math.random() * Math.PI * 2;
        const spd = 3.5 + Math.random() * 5.5;
        this.scene.add(spark);
        this.particles.push({
          mesh: spark,
          vx: Math.cos(a) * spd,
          vy: 1.2 + Math.random() * 3.4,
          vz: Math.sin(a) * spd,
          life: 0.4,
          maxLife: 0.4,
        });
      }
      return;
    }

    // Ráfaga de viento con líneas de corriente y polvo arrastrado
    if (trigger.kind === 'wind_gust') {
      const dx = trigger.dirX ?? 1;
      const dz = trigger.dirZ ?? 0;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dx / len;
      const nz = dz / len;
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 4 === 0 ? '#ffffff' : col,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const streak = new THREE.Mesh(this.sharedSphereGeo, mat);
        streak.position.set(
          trigger.x + (Math.random() - 0.5) * 3,
          trigger.y + Math.random() * 2.4,
          trigger.z + (Math.random() - 0.5) * 3
        );
        streak.scale.set(0.4, 0.4, 2.2 + Math.random() * 2.8);
        streak.lookAt(trigger.x + nx * 12, streak.position.y, trigger.z + nz * 12);
        this.scene.add(streak);
        this.particles.push({
          mesh: streak,
          vx: nx * (8 + Math.random() * 7),
          vy: 0.4,
          vz: nz * (8 + Math.random() * 7),
          life: 0.5,
          maxLife: 0.5,
        });
      }
      for (let i = 0; i < 6; i++) {
        const dmat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(trigger.color).lerp(new THREE.Color('#c8bfb2'), 0.5),
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(this.sharedDustGeo, dmat);
        puff.position.set(
          trigger.x + (Math.random() - 0.5) * 2,
          Math.max(0.2, trigger.y - 0.6),
          trigger.z + (Math.random() - 0.5) * 2
        );
        this.scene.add(puff);
        this.particles.push({
          mesh: puff,
          vx: nx * (5 + Math.random() * 4),
          vy: 0.5 + Math.random() * 1.2,
          vz: nz * (5 + Math.random() * 4),
          life: 0.8,
          maxLife: 0.8,
          grow: 1.4,
          isRing: true,
        });
      }
      return;
    }

    // Jaula de chispas eléctricas alrededor del usuario
    if (trigger.kind === 'electric_aura') {
      const count = 16;
      const r = (trigger.radius ?? 1.5) * 0.9;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const y = trigger.y + 0.2 + (i % 4) * 0.62;
        const pts = [
          new THREE.Vector3(trigger.x + Math.cos(a) * r, y, trigger.z + Math.sin(a) * r),
          new THREE.Vector3(trigger.x + Math.cos(a + 0.85) * r, y + 0.5, trigger.z + Math.sin(a + 0.85) * r),
        ];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: i % 2 ? col : '#fef08a',
          transparent: true,
          opacity: 0.95,
        });
        const line = new THREE.Line(geo, mat);
        this.scene.add(line);
        this.activeLines.push({ line, life: 0.16 + Math.random() * 0.12, maxLife: 0.28 });
      }
      return;
    }

    // Fantasmas del velocista golpeando al objetivo desde todos los ángulos
    if (trigger.kind === 'clone_flurry') {
      const tx = trigger.targetX ?? trigger.x;
      const tz = trigger.targetZ ?? trigger.z;
      const count = 8;
      const r = 2.6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ghost = new THREE.Mesh(this.sharedBeamGeo, mat);
        ghost.position.set(tx + Math.cos(a) * r, trigger.y + 1.0, tz + Math.sin(a) * r);
        ghost.scale.set(0.4, 1.9, 0.4);
        ghost.lookAt(tx, ghost.position.y, tz);
        this.scene.add(ghost);
        this.particles.push({
          mesh: ghost,
          vx: -Math.cos(a) * 3.5,
          vy: 0,
          vz: -Math.sin(a) * 3.5,
          life: 0.26 + Math.random() * 0.2,
          maxLife: 0.46,
          isRing: true,
        });
      }
      for (let i = 0; i < 3; i++) {
        const fmat = new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const flash = new THREE.Mesh(this.sharedSphereGeo, fmat);
        flash.position.set(
          tx + (Math.random() - 0.5) * 1.2,
          trigger.y + 1 + (Math.random() - 0.5) * 1.6,
          tz + (Math.random() - 0.5) * 1.2
        );
        flash.scale.setScalar(0.8 + Math.random() * 0.9);
        flash.userData.baseScale = flash.scale.x;
        this.scene.add(flash);
        this.particles.push({
          mesh: flash,
          vx: 0,
          vy: 0.6,
          vz: 0,
          life: 0.18,
          maxLife: 0.18,
          shrink: true,
          isRing: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
      return;
    }

    // ================== FIN NUEVOS VFX DEL SISTEMA EXTENDIDO ==================

    // ==================== MOTOR GRÁFICO 2.0 — VFX CON PARTÍCULAS GPU ====================

    // Domo de onda expansiva (masa infinita): cúpula + anillo + polvo radial GPU
    if (trigger.kind === 'shockwave_dome') {
      const r = trigger.radius ?? 2.8;
      const domeMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const dome = new THREE.Mesh(this.sharedSphereGeo, domeMat);
      dome.position.set(trigger.x, Math.max(0.3, trigger.y), trigger.z);
      dome.scale.set(r * 0.42, r * 0.3, r * 0.42);
      this.scene.add(dome);
      this.particles.push({ mesh: dome, vx: 0, vy: 0.9, vz: 0, life: 0.55, maxLife: 0.55, grow: r * 1.5, isRing: true });
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(this.sharedRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(trigger.x, 0.16, trigger.z);
      ring.scale.setScalar(r * 0.5);
      this.scene.add(ring);
      this.particles.push({ mesh: ring, vx: 0, vy: 0, vz: 0, life: 0.72, maxLife: 0.72, grow: r * 2.2, isRing: true });
      this.gpuRadial(trigger.x, 0.4, trigger.z, 54, 7.5, ['#ffffff', trigger.color, '#c8bfb2'], {
        lifeMin: 0.5,
        lifeMax: 1.1,
        gravity: 6,
        drag: 1.6,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      this.impactAberration = Math.max(this.impactAberration, 0.5);
      return;
    }

    // Fase molecular: vibración con ecos fantasma y chispas desincronizadas
    if (trigger.kind === 'molecular_phase') {
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? col : '#7dd3fc',
          transparent: true,
          opacity: 0.5 - i * 0.07,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ghost = new THREE.Mesh(this.sharedBeamGeo, mat);
        ghost.position.set(
          trigger.x + (Math.random() - 0.5) * 1.4,
          trigger.y + 1.0,
          trigger.z + (Math.random() - 0.5) * 1.4
        );
        ghost.scale.set(0.42, 2.0, 0.42);
        this.scene.add(ghost);
        this.particles.push({ mesh: ghost, vx: 0, vy: 0.3, vz: 0, life: 0.3 + i * 0.06, maxLife: 0.6, isRing: true });
      }
      this.gpuParticles?.emit({
        count: 60,
        x: trigger.x,
        y: trigger.y + 1.0,
        z: trigger.z,
        spread: 1.1,
        velSpread: 5.5,
        colors: ['#7dd3fc', '#a5f3fc', trigger.color, '#c4b5fd'],
        sizeMin: 0.06,
        sizeMax: 0.3,
        lifeMin: 0.25,
        lifeMax: 0.6,
        drag: 1.2,
        turbulence: 9,
      });
      this.impactAberration = Math.max(this.impactAberration, 0.45);
      return;
    }

    // Remanentes temporales: copias estáticas del velocista que se desvanecen
    if (trigger.kind === 'time_remnant') {
      const dx = trigger.dirX ?? 0;
      const dz = trigger.dirZ ?? 0;
      for (let i = 1; i <= 3; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.5 - i * 0.11,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const remnant = new THREE.Mesh(this.sharedBeamGeo, mat);
        remnant.position.set(trigger.x - dx * i * 1.5, trigger.y + 1.0, trigger.z - dz * i * 1.5);
        remnant.scale.set(0.42, 2.0, 0.42);
        this.scene.add(remnant);
        this.particles.push({ mesh: remnant, vx: 0, vy: 0.16, vz: 0, life: 1.1 + i * 0.25, maxLife: 2.0, isRing: true });
      }
      this.gpuParticles?.emit({
        count: 34,
        x: trigger.x,
        y: trigger.y + 0.4,
        z: trigger.z,
        spread: 1.3,
        vy: 1.4,
        velSpread: 0.7,
        colors: ['#fbbf24', '#fde68a', trigger.color],
        sizeMin: 0.05,
        sizeMax: 0.22,
        lifeMin: 0.9,
        lifeMax: 1.6,
        drag: 0.6,
        turbulence: 2.5,
      });
      this.slowmoTint = Math.max(this.slowmoTint, 0.45);
      return;
    }

    // Explosión ígnea: bola de fuego + brasas GPU con turbulencia y rebote
    if (trigger.kind === 'flame_burst') {
      const r = trigger.radius ?? 4.5;
      const fireMat = new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const fireball = new THREE.Mesh(this.sharedSphereGeo, fireMat);
      fireball.position.set(trigger.x, Math.max(0.6, trigger.y + 0.6), trigger.z);
      fireball.scale.setScalar(r * 0.22);
      this.scene.add(fireball);
      this.particles.push({ mesh: fireball, vx: 0, vy: 1.6, vz: 0, life: 0.5, maxLife: 0.5, grow: r * 0.85, isRing: true });
      const coreMat = new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      const core = new THREE.Mesh(this.sharedSphereGeo, coreMat);
      core.position.copy(fireball.position);
      core.scale.setScalar(r * 0.1);
      core.userData.baseScale = r * 0.1;
      this.scene.add(core);
      this.particles.push({ mesh: core, vx: 0, vy: 2.2, vz: 0, life: 0.32, maxLife: 0.32, shrink: true, isRing: true });
      this.gpuParticles?.emit({
        count: 110,
        x: trigger.x,
        y: Math.max(0.4, trigger.y + 0.5),
        z: trigger.z,
        spread: r * 0.22,
        vy: 7.5,
        velSpread: 6.5,
        colors: ['#ff9a3c', '#ffd166', '#ff5722', '#fef08a', '#f97316'],
        sizeMin: 0.1,
        sizeMax: 0.5,
        lifeMin: 0.7,
        lifeMax: 1.5,
        gravity: 3.2,
        drag: 0.9,
        turbulence: 7,
        groundBounce: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.5);
      this.impactAberration = Math.max(this.impactAberration, 0.6);
      return;
    }

    // Nova de escarcha: anillo gélido + picos de hielo + cristales GPU
    if (trigger.kind === 'frost_nova') {
      const r = trigger.radius ?? 4.2;
      const ringMat = new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(this.sharedRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(trigger.x, 0.14, trigger.z);
      ring.scale.setScalar(r * 0.45);
      this.scene.add(ring);
      this.particles.push({ mesh: ring, vx: 0, vy: 0, vz: 0, life: 0.8, maxLife: 0.8, grow: r * 1.9, isRing: true });
      const spikes = 9;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + Math.random() * 0.4;
        const d = r * (0.35 + Math.random() * 0.4);
        const mat = new THREE.MeshStandardMaterial({ color: '#a5f3fc', emissive: '#67e8f9', emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.95 });
        const spike = new THREE.Mesh(this.sharedSpikeGeo, mat);
        spike.position.set(trigger.x + Math.cos(a) * d, 0.1, trigger.z + Math.sin(a) * d);
        spike.rotation.y = Math.random() * Math.PI;
        spike.scale.setScalar(0.6 + Math.random() * 0.5);
        this.scene.add(spike);
        this.particles.push({ mesh: spike, vx: 0, vy: 0, vz: 0, life: 1.15, maxLife: 1.15, isSpike: true, spikeTargetY: 0.9 + Math.random() * 0.5 });
      }
      this.gpuRadial(trigger.x, 0.5, trigger.z, 64, 6.5, ['#a5f3fc', '#bae6fd', '#e0f2fe', trigger.color], {
        lifeMin: 0.5,
        lifeMax: 1.0,
        gravity: 8,
        drag: 1.9,
        sizeMax: 0.34,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
      return;
    }

    // Sigilo arcano: anillos contrarrotatorios + chispas en espiral
    if (trigger.kind === 'arcane_sigil') {
      const r = trigger.radius ?? 3.2;
      const ringMatA = new THREE.MeshBasicMaterial({ color: '#a78bfa', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const sigilA = new THREE.Mesh(this.sharedRingGeo, ringMatA);
      sigilA.rotation.x = -Math.PI / 2;
      sigilA.position.set(trigger.x, 0.12, trigger.z);
      sigilA.scale.setScalar(r * 0.55);
      this.scene.add(sigilA);
      this.particles.push({ mesh: sigilA, vx: 0, vy: 0, vz: 0, life: 1.6, maxLife: 1.6, grow: r * 0.6, rotSpeed: 3.4, isRing: true });
      const ringMatB = new THREE.MeshBasicMaterial({ color: trigger.color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
      const sigilB = new THREE.Mesh(this.sharedTorusGeo, ringMatB);
      sigilB.rotation.x = -Math.PI / 2;
      sigilB.position.set(trigger.x, 0.28, trigger.z);
      sigilB.scale.setScalar(r * 0.34);
      this.scene.add(sigilB);
      this.particles.push({ mesh: sigilB, vx: 0, vy: 0.6, vz: 0, life: 1.6, maxLife: 1.6, rotSpeed: -2.6, isRing: true });
      this.gpuParticles?.emit({
        count: 48,
        x: trigger.x,
        y: 0.3,
        z: trigger.z,
        spread: r * 0.4,
        vy: 2.2,
        velSpread: 1.6,
        colors: ['#a78bfa', '#c4b5fd', trigger.color, '#f5d0fe'],
        sizeMin: 0.06,
        sizeMax: 0.26,
        lifeMin: 0.8,
        lifeMax: 1.4,
        drag: 0.8,
        turbulence: 3.5,
      });
      return;
    }

    // Agujero negro: núcleo oscuro + disco de acreción + partículas GPU succionadas
    if (trigger.kind === 'black_hole') {
      const r = trigger.radius ?? 5.5;
      const cy = Math.max(1.1, trigger.y + 1.0);
      const coreMat = new THREE.MeshBasicMaterial({ color: '#0b0416', transparent: true, opacity: 0.96 });
      const core = new THREE.Mesh(this.sharedSphereGeo, coreMat);
      core.position.set(trigger.x, cy, trigger.z);
      core.scale.setScalar(r * 0.14);
      this.scene.add(core);
      this.particles.push({ mesh: core, vx: 0, vy: 0.25, vz: 0, life: 1.3, maxLife: 1.3, isRing: true });
      const diskMat = new THREE.MeshBasicMaterial({ color: '#7c3aed', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const disk = new THREE.Mesh(this.sharedTorusGeo, diskMat);
      disk.rotation.x = -Math.PI / 2 + 0.35;
      disk.position.set(trigger.x, cy, trigger.z);
      disk.scale.setScalar(r * 0.3);
      this.scene.add(disk);
      this.particles.push({ mesh: disk, vx: 0, vy: 0, vz: 0, life: 1.3, maxLife: 1.3, grow: r * 0.5, rotSpeed: 4.2, isRing: true });
      const gpu = this.gpuParticles;
      if (gpu) {
        const dirs = 14;
        for (let k = 0; k < dirs; k++) {
          const a = (k / dirs) * Math.PI * 2;
          const d = r * (0.9 + Math.random() * 0.5);
          gpu.emit({
            count: 12,
            x: trigger.x + Math.cos(a) * d,
            y: cy + (Math.random() - 0.5) * 2.2,
            z: trigger.z + Math.sin(a) * d,
            vx: -Math.sin(a) * 4.5,
            vy: -1.2,
            vz: Math.cos(a) * 4.5,
            velSpread: 1.8,
            colors: ['#a78bfa', '#7c3aed', '#e9d5ff', trigger.color],
            sizeMin: 0.07,
            sizeMax: 0.3,
            lifeMin: 1.0,
            lifeMax: 1.45,
            drag: 0.25,
            turbulence: 1.5,
            attract: { x: trigger.x, y: cy, z: trigger.z, strength: 30 },
          });
        }
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
      return;
    }

    // Destello solar colosal: esfera incandescente + chispas radiantes
    if (trigger.kind === 'solar_flare') {
      const r = trigger.radius ?? 9;
      const glowMat = new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
      const glow = new THREE.Mesh(this.sharedSphereGeo, glowMat);
      glow.position.set(trigger.x, Math.max(1.4, trigger.y + 1.2), trigger.z);
      glow.scale.setScalar(r * 0.12);
      this.scene.add(glow);
      this.particles.push({ mesh: glow, vx: 0, vy: 1.1, vz: 0, life: 0.6, maxLife: 0.6, grow: r * 0.95, isRing: true });
      const haloMat = new THREE.MeshBasicMaterial({ color: trigger.color, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
      const halo = new THREE.Mesh(this.sharedSphereGeo, haloMat);
      halo.position.copy(glow.position);
      halo.scale.setScalar(r * 0.2);
      this.scene.add(halo);
      this.particles.push({ mesh: halo, vx: 0, vy: 0.6, vz: 0, life: 0.85, maxLife: 0.85, grow: r * 1.15, isRing: true });
      this.gpuRadial(trigger.x, Math.max(1.0, trigger.y), trigger.z, 120, 12, ['#fff7c2', '#ffec99', '#ffd43b', trigger.color], {
        lifeMin: 0.5,
        lifeMax: 1.1,
        gravity: 4,
        drag: 1.1,
        sizeMax: 0.5,
        vy: 2.4,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
      this.impactAberration = 1.0;
      return;
    }

    // Relámpago encadenado: usuario -> rival -> alrededores
    if (trigger.kind === 'chain_lightning') {
      const tx = trigger.targetX ?? trigger.x + (trigger.dirX ?? 1) * 5;
      const tz = trigger.targetZ ?? trigger.z + (trigger.dirZ ?? 0) * 5;
      const ty = trigger.targetY ?? trigger.y;
      this.addBolt(trigger.x, trigger.y + 1.2, trigger.z, tx, ty + 1.1, tz, '#fef08a', 1.0);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = 2.6 + Math.random() * 2.6;
        this.addBolt(tx, ty + 1.1, tz, tx + Math.cos(a) * d, 0.6 + Math.random() * 1.6, tz + Math.sin(a) * d, col, 0.9);
      }
      this.gpuParticles?.emit({
        count: 55,
        x: tx,
        y: ty + 1.1,
        z: tz,
        spread: 0.8,
        velSpread: 7,
        colors: ['#fef08a', '#ffffff', trigger.color],
        sizeMin: 0.06,
        sizeMax: 0.3,
        lifeMin: 0.25,
        lifeMax: 0.6,
        drag: 2.2,
        turbulence: 8,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
      this.impactAberration = Math.max(this.impactAberration, 0.55);
      return;
    }

    // Tormenta de velocidad: rayos circulares + chispas eléctricas GPU
    if (trigger.kind === 'speed_storm') {
      const r = trigger.radius ?? 5.5;
      const bolts = 9;
      for (let i = 0; i < bolts; i++) {
        const a = (i / bolts) * Math.PI * 2 + Math.random() * 0.5;
        const bx = trigger.x + Math.cos(a) * r * (0.55 + Math.random() * 0.45);
        const bz = trigger.z + Math.sin(a) * r * (0.55 + Math.random() * 0.45);
        this.addBolt(bx, 12 + Math.random() * 3, bz, bx, 0.1, bz, i % 3 === 0 ? '#fef08a' : col, 1.3);
      }
      this.gpuParticles?.emit({
        count: 110,
        x: trigger.x,
        y: trigger.y + 0.8,
        z: trigger.z,
        spread: r * 0.55,
        vy: 2.2,
        velSpread: 6,
        colors: ['#fef08a', trigger.color, '#67e8f9', '#ffffff'],
        sizeMin: 0.05,
        sizeMax: 0.32,
        lifeMin: 0.3,
        lifeMax: 0.8,
        drag: 1.4,
        turbulence: 10,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      this.speedRush = Math.max(this.speedRush, 0.55);
      return;
    }

    // Ciclón de filos: cuchillas radiantes girando + rastro de chispas
    if (trigger.kind === 'blade_cyclone') {
      const blades = 12;
      for (let i = 0; i < blades; i++) {
        const a = (i / blades) * Math.PI * 2;
        const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.65, transparent: true, opacity: 0.95 });
        const blade = new THREE.Mesh(this.sharedSpikeGeo, mat);
        blade.position.set(trigger.x + Math.cos(a) * 1.15, trigger.y + 1.15 + (i % 3) * 0.28, trigger.z + Math.sin(a) * 1.15);
        blade.scale.setScalar(0.48 + Math.random() * 0.3);
        blade.rotation.order = 'YXZ';
        blade.rotation.set(Math.PI / 2, Math.PI / 2 - a, 0);
        this.scene.add(blade);
        this.particles.push({
          mesh: blade,
          vx: -Math.sin(a) * 6.5,
          vy: 1.5,
          vz: Math.cos(a) * 6.5,
          life: 0.85,
          maxLife: 0.85,
          rotSpeed: 13,
          isRing: true,
        });
      }
      this.gpuParticles?.emit({
        count: 70,
        x: trigger.x,
        y: trigger.y + 1.1,
        z: trigger.z,
        spread: 1.6,
        velSpread: 5,
        colors: [trigger.color, '#ffffff'],
        sizeMin: 0.05,
        sizeMax: 0.24,
        lifeMin: 0.35,
        lifeMax: 0.8,
        drag: 1.6,
        turbulence: 6,
      });
      this.speedRush = Math.max(this.speedRush, 0.45);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
      return;
    }

    // Géiser de energía: columna eruptiva + partículas ascendentes con gravedad
    if (trigger.kind === 'energy_geyser') {
      const r = trigger.radius ?? 2.5;
      const h = 8.5 + r;
      const pillarMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const pillar = new THREE.Mesh(this.sharedBeamGeo, pillarMat);
      pillar.position.set(trigger.x, h / 2, trigger.z);
      pillar.scale.set(r * 0.3, h, r * 0.3);
      this.scene.add(pillar);
      this.particles.push({ mesh: pillar, vx: 0, vy: 0, vz: 0, life: 0.85, maxLife: 0.85, isPillar: true, isRing: true });
      const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const core = new THREE.Mesh(this.sharedBeamGeo, coreMat);
      core.position.set(trigger.x, h / 2, trigger.z);
      core.scale.set(r * 0.12, h * 0.96, r * 0.12);
      this.scene.add(core);
      this.particles.push({ mesh: core, vx: 0, vy: 0, vz: 0, life: 0.55, maxLife: 0.55, isPillar: true, isRing: true });
      this.gpuParticles?.emit({
        count: 130,
        x: trigger.x,
        y: 0.3,
        z: trigger.z,
        spread: r * 0.35,
        vy: 15,
        velSpread: 4.5,
        colors: [trigger.color, '#ffffff', '#fde68a'],
        sizeMin: 0.08,
        sizeMax: 0.4,
        lifeMin: 0.9,
        lifeMax: 1.5,
        gravity: 15,
        drag: 0.35,
        turbulence: 5,
        groundBounce: true,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
      this.impactAberration = Math.max(this.impactAberration, 0.4);
      return;
    }

    // ================ FIN MOTOR GRÁFICO 2.0 — VFX PARTÍCULAS GPU ================

    // Escombros de piedra que rebotan por el suelo
    if (trigger.kind === 'rubble_burst') {
      const count = 10;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.88,
          metalness: 0.08,
          transparent: true,
          opacity: 1,
        });
        const rock = new THREE.Mesh(this.sharedDebrisGeo, mat);
        rock.position.set(trigger.x, Math.max(0.25, trigger.y), trigger.z);
        rock.scale.setScalar(0.55 + Math.random() * 0.9);
        const a = Math.random() * Math.PI * 2;
        const spd = 2.8 + Math.random() * 6.2;
        this.scene.add(rock);
        this.particles.push({
          mesh: rock,
          vx: Math.cos(a) * spd,
          vy: 4.5 + Math.random() * 7.5,
          vz: Math.sin(a) * spd,
          life: 1.45,
          maxLife: 1.45,
          gravity: 19,
          rotSpeed: (Math.random() - 0.5) * 12,
          bounce: true,
        });
      }
      return;
    }

    if (trigger.kind === 'shockwave' || trigger.kind === 'transform' || trigger.kind === 'meteor_impact') {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(this.sharedRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(trigger.x, trigger.kind === 'meteor_impact' ? 0.2 : Math.max(0.14, trigger.y), trigger.z);
      this.scene.add(ring);
      this.particles.push({
        mesh: ring,
        vx: 0,
        vy: trigger.kind === 'transform' ? 1.4 : 0,
        vz: 0,
        life: trigger.kind === 'meteor_impact' ? 0.82 : 0.58,
        maxLife: trigger.kind === 'meteor_impact' ? 0.82 : 0.58,
        grow: (trigger.radius ?? 5) * (trigger.kind === 'meteor_impact' ? 2.8 : 2.3),
        isRing: true,
      });
      this.shakeIntensity = Math.max(
        this.shakeIntensity,
        trigger.kind === 'meteor_impact' ? 0.95 : trigger.kind === 'transform' ? 0.48 : 0.28
      );
    }

    const count = trigger.kind === 'meteor_impact' ? 26 : trigger.kind === 'debris' ? 16 : trigger.kind === 'burst' ? 12 : 8;
    const isDebris = trigger.kind === 'debris' || trigger.kind === 'meteor_impact';
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isDebris ? 1 : 0.94,
      });
      const mesh = new THREE.Mesh(isDebris ? this.sharedDebrisGeo : this.sharedSphereGeo, mat);
      mesh.position.set(trigger.x, trigger.y, trigger.z);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = trigger.kind === 'meteor_impact' ? 5.5 + Math.random() * 10 : isDebris ? 3.5 + Math.random() * 5.5 : 2.5 + Math.random() * 6.5;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: trigger.kind === 'meteor_impact' ? 4.5 + Math.random() * 10 : trigger.kind === 'heal' ? 2.5 + Math.random() * 3.5 : 1.5 + Math.random() * 4.8,
        vz: Math.sin(a) * spd,
        life: isDebris ? 1.25 : 0.45 + Math.random() * 0.25,
        maxLife: isDebris ? 1.25 : 0.7,
        bounce: isDebris,
        rotSpeed: isDebris ? (Math.random() - 0.5) * 10 : 0,
      });
    }
    if (trigger.kind === 'burst' || trigger.kind === 'debris') {
      this.shakeIntensity = Math.max(this.shakeIntensity, isDebris ? 0.46 : 0.16);
    }
  }

  /** Emisión radial de partículas GPU en K direcciones alrededor de un punto. */
  private gpuRadial(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    colors: string[],
    opts: {
      lifeMin?: number;
      lifeMax?: number;
      gravity?: number;
      drag?: number;
      turbulence?: number;
      sizeMin?: number;
      sizeMax?: number;
      vy?: number;
      groundBounce?: boolean;
    } = {}
  ): void {
    const gpu = this.gpuParticles;
    if (!gpu) return;
    const dirs = 10;
    const per = Math.max(2, Math.round(count / dirs));
    for (let k = 0; k < dirs; k++) {
      const a = (k / dirs) * Math.PI * 2 + Math.random() * 0.4;
      gpu.emit({
        count: per,
        x: x + Math.cos(a) * 0.2,
        y,
        z: z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * speed,
        vy: opts.vy ?? 1.2,
        vz: Math.sin(a) * speed,
        velSpread: speed * 0.32,
        colors,
        sizeMin: opts.sizeMin ?? 0.12,
        sizeMax: opts.sizeMax ?? 0.42,
        lifeMin: opts.lifeMin ?? 0.45,
        lifeMax: opts.lifeMax ?? 0.95,
        gravity: opts.gravity ?? 7,
        drag: opts.drag ?? 1.5,
        turbulence: opts.turbulence ?? 0,
        groundBounce: opts.groundBounce ?? true,
      });
    }
  }

  /** Dibuja un rayo jagged 3D entre dos puntos y lo registra para desvanecerlo. */
  private addBolt(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: THREE.ColorRepresentation, jitter = 1.1): void {
    const pts: THREE.Vector3[] = [];
    const segments = 8;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const jit = s === 0 || s === segments ? 0 : jitter;
      pts.push(
        new THREE.Vector3(
          THREE.MathUtils.lerp(x1, x2, t) + (Math.random() - 0.5) * jit,
          THREE.MathUtils.lerp(y1, y2, t) + (Math.random() - 0.5) * jit * 0.6,
          THREE.MathUtils.lerp(z1, z2, t) + (Math.random() - 0.5) * jit
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.activeLines.push({ line, life: 0.3, maxLife: 0.3 });
  }

  public syncAndRender(snapshot: BattleSnapshot, elapsed: number, dt: number): void {
    if (this.disposed) return;

    if (this.builtArena) {
      syncArenaPillars(this.builtArena, snapshot.pillars);
      this.propRenderer ??= new PropRenderer(this.scene);
      this.propRenderer.sync(snapshot.props, snapshot.fighters, this.camera.position);
      this.scatter?.update(snapshot.props, snapshot.pillars, dt);
      damageFloorSlabs(this.builtArena, snapshot.craters);
      deformFloorMesh(this.builtArena, snapshot.craters);
      this.updateWeather(this.builtArena, dt, snapshot.arena.radius);
    }

    this.abilityFx?.update(dt);

    // Actualizar luchadores 3D (1v1, 2v2, FFA o Boss Raid) y estelas de velocidad
    this.fighterTrailTimer += dt;
    const emitMotionTrail = this.fighterTrailTimer >= 0.055;
    if (emitMotionTrail) this.fighterTrailTimer = 0;

    for (let i = 0; i < snapshot.fighters.length; i++) {
      const rig = this.fighterRigs[i];
      const f = snapshot.fighters[i];
      if (rig) {
        updateFighterRig(rig, f, elapsed, dt, this.intenseEffects);
        this.combatFx.get(rig)?.update(f, dt, this.intenseEffects);
        this.formFx.get(rig)?.update(f, dt, elapsed, this.intenseEffects);
        this.ragdolls.get(rig)?.update(f, dt, snapshot.arena, snapshot.props, snapshot.pillars);
      }
      if (emitMotionTrail && f.hp > 0 && this.particles.length < 210) {
        const spd = Math.hypot(f.vx, f.vy, f.vz);
        if (spd > 6.8 || f.dodgeRemaining > 0 || f.launched) {
          const trailCol = f.activeForm?.auraColor ?? f.definition.visual?.auraColor ?? '#38bdf8';
          const mat = new THREE.MeshBasicMaterial({
            color: trailCol,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const streak = new THREE.Mesh(this.sharedSphereGeo, mat);
          streak.position.set(f.x, f.y + 1.15, f.z);
          const len = Math.min(3.8, 0.8 + spd * 0.16);
          streak.scale.set(0.75, 1.35, len);
          streak.userData.baseScale = 1;
          streak.lookAt(f.x - f.vx, f.y + 1.15 - f.vy, f.z - f.vz);
          this.scene.add(streak);
          this.particles.push({
            mesh: streak,
            vx: 0,
            vy: 0,
            vz: 0,
            life: 0.22,
            maxLife: 0.22,
            shrink: true,
            isRing: true,
          });
        }
      }
    }

    const fA = snapshot.fighters[0];
    const fB = snapshot.fighters[1];
    if (fA) {
      const colA = fA.activeForm?.auraColor ?? fA.definition.visual?.auraColor ?? '#ef4444';
      this.energyLightA.color.set(colA);
      this.energyLightA.position.set(fA.x, fA.y + 1.8, fA.z);
      this.energyLightA.intensity = fA.transformed ? (fA.transformStage >= 2 ? 3.8 : 2.6) : fA.activeBeamId ? 3.2 : 0.55;
    }
    if (fB) {
      const colB = fB.activeForm?.auraColor ?? fB.definition.visual?.auraColor ?? '#38bdf8';
      this.energyLightB.color.set(colB);
      this.energyLightB.position.set(fB.x, fB.y + 1.8, fB.z);
      this.energyLightB.intensity = fB.transformed ? (fB.transformStage >= 2 ? 3.8 : 2.6) : fB.activeBeamId ? 3.2 : 0.55;
    }

    // Clima y cielo reactivo durante Fase 2, choques de rayos o Expansión de Dominio
    const domain = snapshot.domainExpansion;
    const anyPhase2 = snapshot.fighters.some((f) => f.transformStage >= 2 && f.hp > 0);
    const fogObj = this.scene.fog as THREE.FogExp2 | null;
    if (this.builtArena?.skyUniforms && fogObj) {
      const kSky = Math.min(1, dt * 2.2);
      if (domain) {
        const dTop = new THREE.Color(domain.secondaryColor).multiplyScalar(0.35);
        const dHor = new THREE.Color(domain.color).multiplyScalar(0.55);
        this.builtArena.skyUniforms.topColor.value.lerp(dTop, kSky);
        this.builtArena.skyUniforms.horizonColor.value.lerp(dHor, kSky);
        fogObj.color.lerp(dHor, kSky);
        this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, this.baseKeyIntensity * 0.55, kSky);
      } else if (anyPhase2 || snapshot.beamClash?.active) {
        const moodHex = snapshot.beamClash?.active ? snapshot.beamClash.colorA : '#450a0a';
        const stormTop = this.baseSkyTop.clone().multiplyScalar(0.45).lerp(new THREE.Color(moodHex), 0.35);
        const stormHor = this.baseSkyHorizon.clone().lerp(new THREE.Color(moodHex), 0.42);
        this.builtArena.skyUniforms.topColor.value.lerp(stormTop, kSky);
        this.builtArena.skyUniforms.horizonColor.value.lerp(stormHor, kSky);
        fogObj.color.lerp(stormHor, kSky);
        this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, this.baseKeyIntensity * 0.78, kSky);
      } else {
        this.builtArena.skyUniforms.topColor.value.lerp(this.baseSkyTop, kSky * 0.6);
        this.builtArena.skyUniforms.horizonColor.value.lerp(this.baseSkyHorizon, kSky * 0.6);
        fogObj.color.lerp(this.baseFogColor, kSky * 0.6);
        this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, this.baseKeyIntensity, kSky * 0.6);
      }
    }

    // Relámpagos de tormenta en arenas oscuras, lluvia, Fase 2 o Expansión de Dominio
    const isStormy =
      Boolean(domain) ||
      anyPhase2 ||
      snapshot.arena.weather === 'rain' ||
      snapshot.arena.theme === 'collapsing_planet';
    if (isStormy && snapshot.phase === 'FIGHTING') {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormTimer = 3.8 + Math.random() * 4.5;
        this.lightningFlash = 1.0;
        const a = Math.random() * Math.PI * 2;
        const r = snapshot.arena.radius * (0.45 + Math.random() * 0.5);
        const bx = Math.cos(a) * r;
        const bz = Math.sin(a) * r;
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const jit = i === 0 || i === 10 ? 0 : 1.6;
          pts.push(
            new THREE.Vector3(
              bx + (Math.random() - 0.5) * jit,
              28 * (1 - t),
              bz + (Math.random() - 0.5) * jit
            )
          );
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 1 });
        const bolt = new THREE.Line(geo, mat);
        this.scene.add(bolt);
        this.activeLines.push({ line: bolt, life: 0.28, maxLife: 0.28 });
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.onThunder?.();
      }
    }
    if (this.lightningFlash > 0.01) {
      this.keyLight.intensity += this.lightningFlash * 3.4;
      this.lightningFlash *= Math.exp(-9 * dt);
    }

    // Actualizar domo 3D de Expansión de Dominio
    if (this.domainDomeGroup && this.domainDomeMat && this.domainRingA && this.domainRingB) {
      if (domain) {
        this.domainDomeGroup.visible = true;
        const fade = Math.min(1, domain.remaining / 0.9) * Math.min(1, (domain.duration - domain.remaining) / 0.45);
        this.domainDomeMat.color.set(domain.color);
        this.domainDomeMat.opacity = 0.24 * fade;
        (this.domainRingA.material as THREE.MeshBasicMaterial).color.set(domain.color);
        (this.domainRingA.material as THREE.MeshBasicMaterial).opacity = 0.68 * fade;
        (this.domainRingB.material as THREE.MeshBasicMaterial).opacity = 0.45 * fade;
        this.domainRingA.rotation.z += dt * 0.85;
        this.domainRingB.rotation.x += dt * 0.55;
        this.domainRingB.rotation.y += dt * 0.7;
      } else {
        this.domainDomeGroup.visible = false;
      }
    }

    // Proyectiles 3D multicapa con anillos orbitales, estelas y chispas
    this.trailTimer += dt;
    const emitTrail = this.trailTimer >= 0.032;
    if (emitTrail) this.trailTimer = 0;

    const aliveProj = new Set<string>();
    for (const p of snapshot.projectiles) {
      aliveProj.add(p.id);
      let group = this.projectileMeshes.get(p.id);
      const rScale = Math.max(0.65, Math.min(1.65, (p.radius || 0.72) / 0.72));
      if (!group) {
        group = new THREE.Group();
        group.userData.style = p.style;
        const col = new THREE.Color(p.color);
        if (p.style === 'bolt') {
          const tipGeo = new THREE.ConeGeometry(0.24, 1.35, 8);
          tipGeo.rotateX(Math.PI / 2);
          const coreGeo = new THREE.ConeGeometry(0.11, 1.05, 8);
          coreGeo.rotateX(Math.PI / 2);
          const outer = new THREE.Mesh(
            tipGeo,
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.78,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          const core = new THREE.Mesh(
            coreGeo,
            new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false })
          );
          const finA = new THREE.Mesh(
            this.sharedTorusGeo,
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          finA.scale.setScalar(0.32);
          finA.position.z = -0.22;
          const finB = new THREE.Mesh(
            this.sharedTorusGeo,
            new THREE.MeshBasicMaterial({
              color: '#ffffff',
              transparent: true,
              opacity: 0.75,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          finB.scale.setScalar(0.22);
          finB.position.z = -0.58;
          group.add(outer, core, finA, finB);
        } else if (p.style === 'slash') {
          const blade = new THREE.Mesh(
            this.sharedSlashGeo,
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          blade.scale.set(1.25, 1.05, 0.7);
          blade.rotation.y = Math.PI * 0.5;
          blade.rotation.z = -Math.PI * 0.42;
          const edge = new THREE.Mesh(
            this.sharedSlashGeo,
            new THREE.MeshBasicMaterial({
              color: '#ffffff',
              transparent: true,
              opacity: 0.96,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          edge.scale.set(1.02, 0.86, 0.45);
          edge.position.z = 0.08;
          edge.rotation.y = Math.PI * 0.5;
          edge.rotation.z = -Math.PI * 0.42;
          const wake = new THREE.Mesh(
            this.sharedRingGeo,
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.48,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            })
          );
          wake.scale.set(0.95, 1.35, 1);
          wake.rotation.y = Math.PI * 0.5;
          group.add(blade, edge, wake);
        } else if (p.style === 'beam') {
          const capsule = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.22, 1.15, 6, 10),
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.82,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          capsule.rotation.x = Math.PI / 2;
          const inner = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.11, 0.95, 6, 8),
            new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false })
          );
          inner.rotation.x = Math.PI / 2;
          group.add(capsule, inner);
        } else {
          // 'orb': núcleo incandescente + corona translúcida + doble anillo orbital giratorio
          const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.32, 12, 12),
            new THREE.MeshBasicMaterial({ color: '#ffffff', depthWrite: false })
          );
          const shell = new THREE.Mesh(
            new THREE.SphereGeometry(0.56, 14, 14),
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.62,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          const ringA = new THREE.Mesh(
            this.sharedTorusGeo,
            new THREE.MeshBasicMaterial({
              color: col,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          ringA.scale.setScalar(0.68);
          ringA.rotation.x = Math.PI * 0.35;
          const ringB = new THREE.Mesh(
            this.sharedTorusGeo,
            new THREE.MeshBasicMaterial({
              color: '#ffffff',
              transparent: true,
              opacity: 0.78,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          ringB.scale.setScalar(0.76);
          ringB.rotation.y = Math.PI * 0.42;
          group.add(core, shell, ringA, ringB);
        }
        group.scale.setScalar(rScale);
        this.scene.add(group);
        this.projectileMeshes.set(p.id, group);
      }

      group.position.set(p.x, p.y, p.z);
      group.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      const pulse = rScale * (0.94 + Math.sin(elapsed * 26) * 0.08);
      group.scale.setScalar(pulse);
      if (p.style === 'orb') {
        const [, , ringA, ringB] = group.children;
        if (ringA) {
          ringA.rotation.z += dt * 9.5;
          ringA.rotation.x += dt * 4.2;
        }
        if (ringB) {
          ringB.rotation.y -= dt * 11;
          ringB.rotation.z -= dt * 5.0;
        }
      } else if (p.style === 'bolt') {
        const [, , finA, finB] = group.children;
        if (finA) finA.rotation.z += dt * 14;
        if (finB) finB.rotation.z -= dt * 18;
      } else if (p.style === 'slash') {
        group.rotateZ(Math.sin(elapsed * 12) * 0.14);
      }

      if (emitTrail && this.particles.length < 220) {
        const tMat = new THREE.MeshBasicMaterial({
          color: p.color,
          transparent: true,
          opacity: p.style === 'slash' ? 0.52 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tMesh = new THREE.Mesh(
          p.style === 'slash' ? this.sharedRingGeo : this.sharedSphereGeo,
          tMat
        );
        tMesh.position.set(p.x, p.y, p.z);
        if (p.style === 'slash') {
          tMesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
          tMesh.scale.setScalar(0.55 * rScale);
          tMesh.userData.baseScale = 0.55 * rScale;
        } else {
          tMesh.scale.setScalar(0.85 * rScale);
          tMesh.userData.baseScale = 0.85 * rScale;
        }
        this.scene.add(tMesh);
        this.particles.push({
          mesh: tMesh,
          vx: -p.vx * 0.08 + (Math.random() - 0.5) * 1.4,
          vy: -p.vy * 0.08 + (Math.random() - 0.5) * 1.4,
          vz: -p.vz * 0.08 + (Math.random() - 0.5) * 1.4,
          life: 0.26,
          maxLife: 0.26,
          shrink: true,
          isRing: true,
        });
      }
    }
    for (const [id, group] of this.projectileMeshes.entries()) {
      if (!aliveProj.has(id)) {
        this.scene.remove(group);
        this.disposeGroup(group);
        this.projectileMeshes.delete(id);
      }
    }

    // Rayos sostenidos (Beams) con boca luminosa y cono de impacto
    const aliveBeams = new Set<string>();
    for (const b of snapshot.beams) {
      aliveBeams.add(b.id);
      let g = this.beamGroups.get(b.id);
      if (!g) {
        g = new THREE.Group();
        const outerMat = new THREE.MeshBasicMaterial({
          color: b.color,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const coreMat = new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const outer = new THREE.Mesh(this.sharedBeamGeo, outerMat);
        const core = new THREE.Mesh(this.sharedBeamGeo, coreMat);
        core.scale.set(0.45, 1, 0.45);
        const flare = new THREE.Mesh(
          new THREE.SphereGeometry(1.0, 12, 12),
          new THREE.MeshBasicMaterial({ color: b.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        flare.name = 'flare';
        const impactSphere = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 12, 12),
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        impactSphere.name = 'impactSphere';
        const impactCone = new THREE.Mesh(
          new THREE.ConeGeometry(1.6, 2.2, 14, 1, true),
          new THREE.MeshBasicMaterial({
            color: b.color,
            transparent: true,
            opacity: 0.58,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        impactCone.name = 'impactCone';
        g.add(outer, core, flare, impactSphere, impactCone);
        // 3 anillos helicoidales de energía deslizándose a lo largo del rayo
        for (let hi = 0; hi < 3; hi++) {
          const helix = new THREE.Mesh(
            this.sharedTorusGeo,
            new THREE.MeshBasicMaterial({
              color: hi === 1 ? '#ffffff' : b.color,
              transparent: true,
              opacity: 0.88,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          helix.rotation.x = Math.PI / 2;
          g.add(helix);
        }
        this.scene.add(g);
        this.beamGroups.set(b.id, g);
      }
      _tmpStart.set(b.originX, b.originY, b.originZ);
      _tmpEnd.set(b.endX, b.endY, b.endZ);
      _tmpDir.subVectors(_tmpEnd, _tmpStart);
      const len = Math.max(0.5, _tmpDir.length());
      g.position.copy(_tmpStart).addScaledVector(_tmpDir, 0.5);
      _tmpDir.normalize();
      g.quaternion.setFromUnitVectors(_upVec, _tmpDir);
      const pulse = b.width * (0.9 + Math.sin(elapsed * 28) * 0.16);
      const [outer, core, flare, impactSphere, impactCone, h0, h1, h2] = g.children;
      outer.scale.set(pulse, len, pulse);
      core.scale.set(pulse * 0.44, len, pulse * 0.44);
      flare.position.set(0, -len * 0.5, 0);
      flare.scale.setScalar(pulse * 1.25);
      impactSphere.position.set(0, len * 0.5, 0);
      impactSphere.scale.setScalar(pulse * (1.05 + Math.sin(elapsed * 34) * 0.22));
      impactCone.position.set(0, len * 0.5 - 0.55, 0);
      impactCone.scale.set(pulse * 1.32, pulse * 1.15, pulse * 1.32);
      impactCone.rotation.y += dt * 9;
      [h0, h1, h2].forEach((h, idx) => {
        if (!h) return;
        const phase = ((elapsed * 2.4 + idx / 3) % 1) - 0.5;
        h.position.set(0, phase * len, 0);
        h.scale.setScalar(pulse * (1.28 + Math.sin(elapsed * 18 + idx) * 0.18));
      });
      if (emitTrail && this.particles.length < 220) {
        const sparkMat = new THREE.MeshBasicMaterial({
          color: Math.random() > 0.4 ? b.color : '#ffffff',
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spark = new THREE.Mesh(this.sharedSphereGeo, sparkMat);
        spark.position.set(b.endX, b.endY, b.endZ);
        spark.scale.setScalar(0.65);
        spark.userData.baseScale = 0.65;
        this.scene.add(spark);
        this.particles.push({
          mesh: spark,
          vx: (Math.random() - 0.5) * 14,
          vy: (Math.random() - 0.15) * 11,
          vz: (Math.random() - 0.5) * 14,
          life: 0.28,
          maxLife: 0.28,
          shrink: true,
        });
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
    }
    for (const [id, g] of this.beamGroups.entries()) {
      if (!aliveBeams.has(id)) {
        this.scene.remove(g);
        this.disposeGroup(g);
        this.beamGroups.delete(id);
      }
    }

    // Beam Clash sphere
    if (snapshot.beamClash && snapshot.beamClash.active) {
      const clash = snapshot.beamClash;
      if (!this.clashGroup) {
        this.clashGroup = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(1.9, 18, 18),
          new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.96, depthWrite: false })
        );
        const shellA = new THREE.Mesh(
          new THREE.TorusGeometry(2.7, 0.24, 10, 32),
          new THREE.MeshBasicMaterial({ color: clash.colorA, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92, depthWrite: false })
        );
        const shellB = new THREE.Mesh(
          new THREE.TorusGeometry(3.05, 0.22, 10, 32),
          new THREE.MeshBasicMaterial({ color: clash.colorB, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.92, depthWrite: false })
        );
        this.clashGroup.add(core, shellA, shellB);
        this.scene.add(this.clashGroup);
      }
      this.clashGroup.position.set(clash.x, clash.y, clash.z);
      this.clashLight.position.set(clash.x, clash.y, clash.z);
      this.clashLight.color.set('#fff5cc');
      this.clashLight.intensity = 6.5 + Math.sin(elapsed * 24) * 2;
      const s = 1.0 + Math.sin(elapsed * 22) * 0.22;
      this.clashGroup.scale.setScalar(s);
      this.clashGroup.children[1].rotation.x += dt * 7;
      this.clashGroup.children[1].rotation.y += dt * 5;
      this.clashGroup.children[2].rotation.x -= dt * 6;
      this.clashGroup.children[2].rotation.z += dt * 8;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    } else {
      if (this.clashGroup) {
        this.scene.remove(this.clashGroup);
        this.disposeGroup(this.clashGroup);
        this.clashGroup = null;
      }
      this.clashLight.intensity = THREE.MathUtils.lerp(this.clashLight.intensity, 0, Math.min(1, dt * 8));
    }

    // Meteoros colosales
    const aliveMeteors = new Set<string>();
    for (const m of snapshot.meteors) {
      aliveMeteors.add(m.id);
      let entry = this.meteorGroups.get(m.id);
      if (!entry) {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(m.radius, 1),
          new THREE.MeshStandardMaterial({
            color: '#2b1810',
            emissive: m.color,
            emissiveIntensity: 1.7,
            roughness: 0.58,
            metalness: 0.15,
          })
        );
        const ring = new THREE.Mesh(
          this.sharedRingGeo,
          new THREE.MeshBasicMaterial({
            color: m.color,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(m.targetX, 0.08, m.targetZ);
        ring.scale.setScalar(m.impactRadius);
        this.scene.add(rock, ring);
        entry = { rock, ring };
        this.meteorGroups.set(m.id, entry);
      }
      entry.rock.position.set(m.x, m.y, m.z);
      entry.rock.rotation.x += dt * 2.5;
      entry.rock.rotation.y += dt * 3.1;
      (entry.ring.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(elapsed * 18) * 0.25;
      this.clashLight.position.set(m.x, Math.max(2, m.y), m.z);
      this.clashLight.color.set(m.color);
      this.clashLight.intensity = 4.5;
      if (emitTrail && this.particles.length < 200) {
        const tail = new THREE.Mesh(
          this.sharedDustGeo,
          new THREE.MeshBasicMaterial({
            color: m.color,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        tail.position.set(m.x + (Math.random() - 0.5) * 0.8, m.y + m.radius * 0.6, m.z + (Math.random() - 0.5) * 0.8);
        tail.scale.setScalar(m.radius * 0.75);
        tail.userData.baseScale = m.radius * 0.75;
        this.scene.add(tail);
        this.particles.push({
          mesh: tail,
          vx: (Math.random() - 0.5) * 1.2,
          vy: 2.5,
          vz: (Math.random() - 0.5) * 1.2,
          life: 0.45,
          maxLife: 0.45,
          shrink: true,
          isRing: true,
        });
      }
    }
    for (const [id, entry] of this.meteorGroups.entries()) {
      if (!aliveMeteors.has(id)) {
        this.scene.remove(entry.rock);
        this.scene.remove(entry.ring);
        entry.rock.geometry.dispose();
        (entry.rock.material as THREE.Material).dispose();
        (entry.ring.material as THREE.Material).dispose();
        this.meteorGroups.delete(id);
      }
    }

    // Cráteres persistentes
    for (const c of snapshot.craters) {
      if (this.craterMeshes.has(c.id)) continue;
      const g = new THREE.Group();
      const pit = new THREE.Mesh(
        new THREE.CircleGeometry(c.radius * 0.85, 24),
        new THREE.MeshBasicMaterial({
          color: '#0c0908',
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      pit.rotation.x = -Math.PI / 2;
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(c.radius * 0.72, c.radius * 1.05, 24),
        new THREE.MeshBasicMaterial({
          color: c.color,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      rim.rotation.x = -Math.PI / 2;
      g.add(pit, rim);
      // Borde 3D dentado con bloques de roca alrededor del cráter
      const rockMat = new THREE.MeshStandardMaterial({
        color: this.builtArena ? new THREE.Color(snapshot.arena.groundColor).multiplyScalar(0.62) : '#3b332e',
        roughness: 0.92,
        metalness: 0.06,
      });
      const chunkCount = 8;
      for (let ri = 0; ri < chunkCount; ri++) {
        const ra = (ri / chunkCount) * Math.PI * 2 + (c.id * 0.4);
        const chunk = new THREE.Mesh(this.sharedDebrisGeo, rockMat);
        chunk.position.set(Math.cos(ra) * c.radius * 0.92, 0.14, Math.sin(ra) * c.radius * 0.92);
        const sc = 0.7 + ((ri * 17 + c.id) % 10) * 0.09;
        chunk.scale.set(sc * 1.3, sc * 0.65, sc);
        chunk.rotation.set(ri * 0.7, ra, (ri % 2 === 0 ? 1 : -1) * 0.35);
        g.add(chunk);
      }
      g.position.set(c.x, -Math.min(1.05, c.radius * 0.16) + 0.04, c.z);
      this.scene.add(g);
      this.craterMeshes.set(c.id, g);
    }

    // Decals persistentes: salpicaduras carmesí y grietas radiales
    if (this.builtArena) {
      const aliveDecals = new Set<number>();
      for (const d of snapshot.decals) {
        aliveDecals.add(d.id);
        if (this.decalMeshes.has(d.id)) continue;
        const map =
          d.kind === 'crimson'
            ? this.builtArena.textures.crimsonSplatter
            : this.builtArena.textures.groundCrack;
        const mat = new THREE.MeshBasicMaterial({
          map,
          color: d.kind === 'crimson' ? d.color : '#ffffff',
          transparent: true,
          opacity: d.opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: d.kind === 'crimson' ? -4 : -3,
          polygonOffsetUnits: -2,
        });
        let craterDep = 0;
        for (const c of snapshot.craters) {
          const dist = Math.hypot(d.x - c.x, d.z - c.z);
          if (dist < c.radius) {
            const t = dist / Math.max(0.1, c.radius);
            craterDep += (1 - t * t) * Math.min(1.1, c.radius * 0.22);
          }
        }
        const mesh = new THREE.Mesh(this.sharedDecalGeo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = d.rotation;
        mesh.scale.setScalar(d.radius);
        mesh.position.set(d.x, -Math.min(1.05, craterDep) + (d.kind === 'crimson' ? 0.065 : 0.055), d.z);
        mesh.userData.kind = d.kind;
        if (d.kind === 'crimson' && !this.intenseEffects) mesh.visible = false;
        this.scene.add(mesh);
        this.decalMeshes.set(d.id, mesh);
      }
      for (const [id, mesh] of this.decalMeshes.entries()) {
        if (!aliveDecals.has(id)) {
          this.scene.remove(mesh);
          (mesh.material as THREE.Material).dispose();
          this.decalMeshes.delete(id);
        }
      }
    }

    // Invocaciones autónomas
    const aliveSum = new Set<string>();
    for (const s of snapshot.summons) {
      aliveSum.add(s.id);
      let g = this.summonMeshes.get(s.id);
      if (!g) {
        g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({
          color: s.color,
          emissive: s.color,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.88,
          roughness: 0.25,
        });
        const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
        body.position.y = 1.2;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.05, 8, 20),
          new THREE.MeshBasicMaterial({ color: s.color })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 1.2;
        g.add(body, halo);
        this.scene.add(g);
        this.summonMeshes.set(s.id, g);
      }
      g.position.set(s.x, s.y + Math.sin(elapsed * 5) * 0.16, s.z);
      g.rotation.y += dt * 3.0;
    }
    for (const [id, g] of this.summonMeshes.entries()) {
      if (!aliveSum.has(id)) {
        this.scene.remove(g);
        this.disposeGroup(g);
        this.summonMeshes.delete(id);
      }
    }

    // Actualizar partículas, gotas, arcos de corte, pilares y escombros con rebote
    const nextParticles: ActiveParticle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.rotSpeed) {
        p.mesh.rotation.y += p.rotSpeed * dt;
        if (!p.isPillar && !p.isRing) p.mesh.rotation.x += p.rotSpeed * 0.7 * dt;
      }
      if (p.isSpike && p.spikeTargetY !== undefined) {
        const progress = 1 - p.life / p.maxLife;
        const yGoal = progress < 0.2 ? p.spikeTargetY : progress > 0.72 ? -1.1 : p.spikeTargetY;
        p.mesh.position.y = THREE.MathUtils.lerp(p.mesh.position.y, yGoal, Math.min(1, dt * 11));
      } else if (!p.isRing) {
        p.vy -= (p.gravity ?? 12) * dt;
        if (p.mesh.position.y < 0.14) {
          p.mesh.position.y = 0.14;
          if (p.bounce && p.vy < -1.5) {
            p.vy *= -0.38;
            p.vx *= 0.68;
            p.vz *= 0.68;
          } else {
            p.vy = 0;
            p.vx *= 0.85;
            p.vz *= 0.85;
          }
        }
      } else if (p.shrink) {
        const s = Math.max(0.05, p.life / p.maxLife);
        p.mesh.scale.setScalar(s * (p.mesh.userData.baseScale ?? 1));
      } else if (p.grow) {
        const s = 1 + (1 - p.life / p.maxLife) * p.grow;
        p.mesh.scale.set(s, s, p.isPillar ? 1 : s);
      }
      const alpha = Math.max(0, p.life / p.maxLife);
      const mat = p.mesh.material as THREE.Material & { opacity?: number };
      if (typeof mat.opacity === 'number') {
        mat.opacity = p.isPillar ? alpha * 0.86 : alpha * (p.mesh.geometry === this.sharedDustGeo ? 0.5 : 1);
      }
      nextParticles.push(p);
    }
    this.particles = nextParticles;

    // Líneas de rayos eléctricos 3D
    const nextLines: ActiveLine[] = [];
    for (const l of this.activeLines) {
      l.life -= dt;
      if (l.life <= 0) {
        this.scene.remove(l.line);
        l.line.geometry.dispose();
        (l.line.material as THREE.Material).dispose();
        continue;
      }
      (l.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, l.life / l.maxLife);
      nextLines.push(l);
    }
    this.activeLines = nextLines;

    // Partes 3D desmembradas que vuelan, sangran estilizado y rebotan hasta reposar
    const nextParts: DetachedPartVisual[] = [];
    for (const dp of this.detachedParts) {
      dp.life -= dt;
      if (dp.life <= 0) {
        this.scene.remove(dp.group);
        this.disposeGroup(dp.group);
        continue;
      }
      if (!dp.settled) {
        dp.vy -= 21 * dt;
        dp.group.position.x += dp.vx * dt;
        dp.group.position.y += dp.vy * dt;
        dp.group.position.z += dp.vz * dt;
        dp.group.rotation.x += dp.rx * dt;
        dp.group.rotation.y += dp.ry * dt;
        dp.group.rotation.z += dp.rz * dt;
        dp.bleedTimer -= dt;
        if (this.intenseEffects && dp.bleedTimer <= 0 && this.particles.length < 200) {
          dp.bleedTimer = 0.08;
          const drop = new THREE.Mesh(
            this.sharedDropletGeo,
            new THREE.MeshBasicMaterial({ color: '#991b1b', transparent: true, opacity: 0.9 })
          );
          drop.position.copy(dp.group.position);
          drop.scale.setScalar(0.55);
          this.scene.add(drop);
          this.particles.push({ mesh: drop, vx: 0, vy: 0.2, vz: 0, life: 0.45, maxLife: 0.45, gravity: 15 });
        }
        if (dp.group.position.y <= 0.16) {
          dp.group.position.y = 0.16;
          if (Math.abs(dp.vy) > 1.8) {
            dp.vy *= -0.34;
            dp.vx *= 0.62;
            dp.vz *= 0.62;
            dp.rx *= 0.55;
            dp.ry *= 0.55;
            dp.rz *= 0.55;
          } else {
            dp.settled = true;
            dp.vy = 0;
            dp.vx = 0;
            dp.vz = 0;
          }
        }
      }
      nextParts.push(dp);
    }
    this.detachedParts = nextParts;

    // Ajuste fino y controlado del bloom en momentos cumbre
    if (this.bloomPass) {
      const targetStrength = snapshot.transformCinematic || snapshot.beamClash
        ? 0.26
        : snapshot.beams.length > 0 || snapshot.meteors.length > 0
        ? 0.22
        : 0.14;
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, targetStrength, Math.min(1, dt * 6));
    }

    // Motor Gráfico 2.0: simulación de partículas GPU y pase cinematográfico
    this.gpuParticles?.update(dt);
    this.cinematicTime += dt;
    if (this.cinematicPass) {
      const u = this.cinematicPass.uniforms;
      u.uTime.value = this.cinematicTime;
      // Relajación exponencial de los pulsos de velocidad e impacto
      this.speedRush = Math.max(0, this.speedRush - dt * 2.4);
      this.impactAberration = Math.max(0, this.impactAberration - dt * 2.0);
      this.slowmoTint = Math.max(0, this.slowmoTint - dt * 1.8);
      // El fotograma de impacto y los remates sostienen el tinte de cámara lenta
      if (snapshot.impactFrame || snapshot.finisherCinematic) {
        this.slowmoTint = Math.max(this.slowmoTint, 0.8);
      }
      const koActive = snapshot.phase === 'FINISHED' || !!snapshot.finisherCinematic;
      this.dramaVignette = THREE.MathUtils.lerp(this.dramaVignette, koActive ? 0.5 : 0, Math.min(1, dt * 2.2));
      const shakeMag = Math.min(1, this.shakeIntensity * 1.8);
      u.uRadial.value = THREE.MathUtils.clamp(this.speedRush, 0, 1);
      u.uAberration.value = 0.0012 + this.impactAberration * 0.02 + shakeMag * 0.007;
      u.uVignette.value = 0.24 + this.dramaVignette * 0.3 + shakeMag * 0.1;
      u.uTintStrength.value = this.slowmoTint;
    }

    this.updateCamera(snapshot, elapsed, dt);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateWeather(arena: BuiltArena, dt: number, radius: number): void {
    if (arena.rainLines && arena.rainVelocities) {
      const posAttr = arena.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const vel = arena.rainVelocities;
      const spread = radius + 14;
      for (let i = 0; i < vel.length / 3; i++) {
        const idx = i * 6;
        const dx = vel[i * 3] * dt;
        const dy = vel[i * 3 + 1] * dt;
        const dz = vel[i * 3 + 2] * dt;
        arr[idx] += dx;
        arr[idx + 1] += dy;
        arr[idx + 2] += dz;
        arr[idx + 3] += dx;
        arr[idx + 4] += dy;
        arr[idx + 5] += dz;
        if (arr[idx + 1] < 0) {
          const nx = (Math.random() - 0.5) * spread * 2;
          const ny = 18 + Math.random() * 6;
          const nz = (Math.random() - 0.5) * spread * 2;
          arr[idx] = nx;
          arr[idx + 1] = ny;
          arr[idx + 2] = nz;
          arr[idx + 3] = nx + 0.14;
          arr[idx + 4] = ny - 1.15;
          arr[idx + 5] = nz + 0.08;
        }
      }
      posAttr.needsUpdate = true;
    }

    if (!arena.weatherPoints || !arena.weatherVelocities) return;
    const posAttr = arena.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const vel = arena.weatherVelocities;
    const limit = radius + 12;
    for (let i = 0; i < arr.length / 3; i++) {
      arr[i * 3] += vel[i * 3] * dt;
      arr[i * 3 + 1] += vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (arr[i * 3 + 1] > 15) arr[i * 3 + 1] = 0.4;
      if (arr[i * 3 + 1] < 0.2) arr[i * 3 + 1] = 14;
      if (arr[i * 3] > limit) arr[i * 3] = -limit;
      if (arr[i * 3] < -limit) arr[i * 3] = limit;
    }
    posAttr.needsUpdate = true;
  }

  private updateCamera(snapshot: BattleSnapshot, elapsed: number, dt: number): void {
    const [a, b] = snapshot.fighters;
    const damp = 1 - Math.exp(-5.0 * dt);
    this.shakeTime += dt;

    // Cámara dramática de KO girando lentamente alrededor de un luchador derrotado
    if (snapshot.phase === 'FINISHED' && this.cameraMode !== 'free') {
      const fallen =
        snapshot.fighters.find((f) => f.hp <= 0) ??
        snapshot.fighters[typeof snapshot.winnerIndex === 'number' ? snapshot.winnerIndex : 0] ??
        a;
      const orbit = elapsed * 0.48;
      _tmpMid.set(fallen.x, fallen.y + 1.05, fallen.z);
      _tmpCamGoal.set(
        fallen.x + Math.sin(orbit) * 7.8,
        Math.max(2.6, fallen.y + 3.2),
        fallen.z + Math.cos(orbit) * 7.8
      );
      this.resolveCameraOcclusion(snapshot, _tmpCamGoal, _tmpMid);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 44, damp);
      this.camera.updateProjectionMatrix();
      this.camera.position.lerp(_tmpCamGoal, damp * 0.72);
      this.controls.target.lerp(_tmpMid, damp * 0.9);
      this.camera.lookAt(this.controls.target);
      this.dutchTilt = THREE.MathUtils.lerp(this.dutchTilt, 0, damp);
      this.camera.rotation.z += this.dutchTilt;
      this.updatePillarOcclusionFade(snapshot, dt);
      return;
    }

    // Cinemática anime de 3 actos durante una transformación (charge -> burst -> reveal)
    if (snapshot.transformCinematic && this.cameraMode !== 'free') {
      const tc = snapshot.transformCinematic;
      const hero = snapshot.fighters[tc.fighterIndex] ?? a;
      const prog = 1 - tc.remaining / Math.max(0.01, tc.duration);
      let camDist = 8.2;
      let camHeight = 2.6;
      let targetFov = 48;
      let targetTilt = 0;
      let orbit = elapsed * 1.15;
      let focusY = hero.y + 1.85;
      let lerpSpeed = damp * 1.35;

      if (tc.act === 'charge') {
        // Acto 1: Contrapicado cerrado girando rápido mientras acumula aura
        const push = Math.min(1, prog / 0.34);
        camDist = THREE.MathUtils.lerp(8.8, 5.9, push);
        camHeight = THREE.MathUtils.lerp(2.4, 1.35, push);
        focusY = hero.y + 1.55;
        targetFov = 40;
        targetTilt = -0.045;
        orbit = elapsed * 1.85;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.08 + push * 0.14);
        lerpSpeed = damp * 1.55;
      } else if (tc.act === 'burst') {
        // Acto 2: Golpe de zoom atrás + inclinación épica en la explosión
        camDist = 11.4;
        camHeight = 3.1;
        focusY = hero.y + 2.05;
        targetFov = 58;
        targetTilt = 0.075;
        orbit = elapsed * 0.9;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
        lerpSpeed = damp * 2.1;
      } else {
        // Acto 3: Plano heroico medio-abierto de revelación
        camDist = 8.3;
        camHeight = 2.45;
        focusY = hero.y + 1.9;
        targetFov = 46;
        targetTilt = -0.018;
        orbit = elapsed * 0.62;
        lerpSpeed = damp * 1.15;
      }

      camDist *= 1.6;
      camHeight *= 1.35;
      _tmpMid.set(hero.x, focusY, hero.z);
      _tmpCamGoal.set(
        hero.x + Math.sin(orbit) * camDist,
        Math.max(2.1, hero.y + camHeight),
        hero.z + Math.cos(orbit) * camDist
      );
      this.resolveCameraOcclusion(snapshot, _tmpCamGoal, _tmpMid);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, damp * 1.4);
      this.camera.updateProjectionMatrix();
      this.camera.position.lerp(_tmpCamGoal, lerpSpeed);
      this.controls.target.lerp(_tmpMid, damp * 1.6);

      if (this.shakeIntensity > 0.004) {
        const sAmp = this.shakeIntensity;
        this.camera.position.x += Math.sin(this.shakeTime * 47) * sAmp * 0.55;
        this.camera.position.y += Math.cos(this.shakeTime * 39) * sAmp * 0.4;
        this.shakeIntensity *= Math.exp(-10.5 * dt);
      }

      this.camera.lookAt(this.controls.target);
      this.dutchTilt = THREE.MathUtils.lerp(this.dutchTilt, targetTilt, damp * 1.6);
      this.camera.rotation.z += this.dutchTilt;
      this.updatePillarOcclusionFade(snapshot, dt);
      return;
    }

    // Encuadre dinámico que abarca tanto 1v1 como 2v2/FFA sin perder a ningún luchador vivo
    const active = snapshot.fighters.filter((f) => f.hp > 0);
    const frameList = active.length >= 2 ? active : snapshot.fighters;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    let sumVx = 0;
    let sumVz = 0;
    let maxAlt = 0;
    for (const f of frameList) {
      sumX += f.x;
      sumY += f.y;
      sumZ += f.z;
      sumVx += f.vx;
      sumVz += f.vz;
      if (f.y > maxAlt) maxAlt = f.y;
    }
    const leadX = Math.max(-2.2, Math.min(2.2, (sumVx / frameList.length) * 0.18));
    const leadZ = Math.max(-2.2, Math.min(2.2, (sumVz / frameList.length) * 0.18));
    let midX = sumX / frameList.length + leadX;
    let midY = sumY / frameList.length + 1.55;
    let midZ = sumZ / frameList.length + leadZ;

    // Sesgo suave hacia el punto medio de un rayo activo para encuadrar mejor la trayectoria
    if (snapshot.beams.length > 0) {
      const bm = snapshot.beams[0];
      const bMidX = (bm.originX + bm.endX) * 0.5;
      const bMidY = (bm.originY + bm.endY) * 0.5;
      const bMidZ = (bm.originZ + bm.endZ) * 0.5;
      midX = THREE.MathUtils.lerp(midX, bMidX, 0.28);
      midY = THREE.MathUtils.lerp(midY, bMidY, 0.22);
      midZ = THREE.MathUtils.lerp(midZ, bMidZ, 0.28);
    }
    _tmpMid.set(midX, midY, midZ);

    let sep = 0;
    for (let i = 0; i < frameList.length; i++) {
      for (let j = i + 1; j < frameList.length; j++) {
        const d = Math.hypot(
          frameList[i].x - frameList[j].x,
          frameList[i].y - frameList[j].y,
          frameList[i].z - frameList[j].z
        );
        if (d > sep) sep = d;
      }
    }

    const p0 = frameList[0] ?? a;
    const p1 = frameList[1] ?? b ?? p0;
    _tmpDir.set(p1.x - p0.x, 0, p1.z - p0.z);
    const hSep = _tmpDir.length();
    if (hSep > 0.05) {
      _tmpDir.divideScalar(hSep);
      _tmpPerp.set(-_tmpDir.z, 0, _tmpDir.x);
    } else {
      _tmpDir.set(1, 0, 0);
      _tmpPerp.set(0, 0, 1);
    }
    const hasBigPower =
      snapshot.beams.length > 0 ||
      snapshot.meteors.length > 0 ||
      Boolean(snapshot.beamClash) ||
      Boolean(snapshot.domainExpansion);
    const isTanteo = snapshot.intensityPhase === 'tanteo';
    const isWarmup = snapshot.intensityPhase === 'warmup';
    const isClimax = snapshot.intensityPhase === 'climax';

    const targetFov =
      this.cameraMode === 'dynamic_action'
        ? snapshot.beamClash ? 64 : hasBigPower ? 60 : isTanteo ? 52 : isClimax ? 59 : 56
        : this.cameraMode === 'dynamic_aerial'
          ? snapshot.beamClash ? 54 : hasBigPower ? 51 : 47
          : snapshot.beamClash ? 53 : hasBigPower ? 50 : isTanteo ? 42 : isWarmup ? 44 : isClimax ? 47 : 45.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, damp);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'free') {
      this.controls.update();
      this.updatePillarOcclusionFade(snapshot, dt);
      return;
    }

    if (this.cameraMode === 'overhead') {
      _tmpCamGoal.set(_tmpMid.x, Math.max(22, 16 + sep * 0.9 + maxAlt * 1.1), _tmpMid.z + 8);
    } else if (this.cameraMode === 'dynamic_action' && snapshot.phase !== 'INTRO') {
      this.frameActionShoulder(snapshot, frameList, hSep, maxAlt, hasBigPower, dt);
    } else if (this.cameraMode === 'dynamic_aerial' && snapshot.phase !== 'INTRO') {
      this.frameAerialOrbit(snapshot, hSep, maxAlt, hasBigPower, elapsed, dt);
    } else if (snapshot.phase === 'INTRO') {
      const orbitAngle = elapsed * 0.55;
      const introDist = Math.min(snapshot.arena.radius * 0.68, 17);
      _tmpCamGoal.set(Math.sin(orbitAngle) * introDist, 6.5 + maxAlt * 0.4, Math.cos(orbitAngle) * introDist);
    } else {
      this.frameAction(snapshot, frameList, hSep, dt);
    }

    const posRate = this.cameraMode === 'dynamic_action' ? damp * 1.55 : this.cameraMode === 'dynamic_aerial' ? damp * 0.9 : damp * 1.05;
    const tgtRate = this.cameraMode === 'dynamic_action' ? damp * 1.65 : this.cameraMode === 'dynamic_aerial' ? damp * 0.95 : damp * 1.15;
    this.camera.position.lerp(_tmpCamGoal, Math.min(1, posRate));
    this.controls.target.lerp(_tmpMid, Math.min(1, tgtRate));

    if (this.shakeIntensity > 0.004) {
      const sAmp = this.shakeIntensity;
      this.camera.position.x += (Math.sin(this.shakeTime * 47) * 0.72 + Math.sin(this.shakeTime * 83) * 0.28) * sAmp * 0.55;
      this.camera.position.y += (Math.cos(this.shakeTime * 39) * 0.76 + Math.sin(this.shakeTime * 71) * 0.24) * sAmp * 0.4;
      this.shakeIntensity *= Math.exp(-11.5 * dt);
    }

    this.camera.lookAt(this.controls.target);
    if (Math.abs(this.dutchTilt) > 0.001) {
      this.camera.rotation.z += this.dutchTilt;
      if (!snapshot.beamClash) {
        this.dutchTilt *= Math.exp(-5 * dt);
      }
    }
    this.updatePillarOcclusionFade(snapshot, dt);
  }

  /** Cámara dinámica: mete en el encuadre a luchadores, meteoros y objetos en vuelo. */
  private frameAction(snapshot: BattleSnapshot, fighters: BattleSnapshot['fighters'], hSep: number, dt: number): void {
    const points: THREE.Vector3[] = [];
    for (const f of fighters) {
      points.push(new THREE.Vector3(f.x, f.y, f.z), new THREE.Vector3(f.x, f.y + 2.8, f.z));
    }
    for (const m of snapshot.meteors) points.push(new THREE.Vector3(m.x, Math.min(m.y, 11), m.z));
    for (const o of snapshot.props) {
      if (o.state === 'thrown' || o.state === 'held') points.push(new THREE.Vector3(o.x, Math.min(o.y + o.height * 0.6, 13), o.z));
    }
    const box = new THREE.Box3().setFromPoints(points);
    box.getCenter(_tmpMid);

    // Mira de costado a la pelea, girando suavemente y sin cambiar de lado de golpe
    if (hSep > 2.5) {
      let wanted = Math.atan2(_tmpPerp.x, _tmpPerp.z);
      let diff = Math.atan2(Math.sin(wanted - this.camYaw), Math.cos(wanted - this.camYaw));
      if (Math.abs(diff) > Math.PI / 2) diff -= Math.sign(diff) * Math.PI;
      wanted = this.camYaw + diff;
      this.camYaw += (wanted - this.camYaw) * (1 - Math.exp(-1.8 * dt));
    }
    const pitch = 0.42; // inclinación: más alto = vista más desde arriba
    const toCam = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.camYaw) * Math.cos(pitch));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const up = new THREE.Vector3().crossVectors(toCam, right);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const tanH = tanV * this.camera.aspect;
    // Distancia mínima para que cada punto quede dentro, dejando margen para la interfaz
    let dist = CAMERA_MIN_DISTANCE;
    for (const p of points) {
      const v = p.clone().sub(_tmpMid);
      const depth = v.dot(toCam);
      dist = Math.max(dist, depth + Math.abs(v.dot(right)) / (tanH * 0.78), depth + Math.abs(v.dot(up)) / (tanV * 0.62));
    }
    dist = Math.min(dist * CAMERA_ZOOM_OUT, snapshot.arena.radius * 2.8);
    _tmpCamGoal.copy(_tmpMid).addScaledVector(toCam, dist);
    _tmpCamGoal.y = Math.max(_tmpCamGoal.y, 3);

    // Si algo se está saliendo de la pantalla, reacciona más rápido
    const escaping = points.some((p) => {
      const n = p.clone().project(this.camera);
      return Math.abs(n.x) > 0.9 || Math.abs(n.y) > 0.85 || n.z > 1;
    });
    if (escaping) {
      const boost = 1 - Math.exp(-7 * dt);
      this.camera.position.lerp(_tmpCamGoal, boost);
      this.controls.target.lerp(_tmpMid, boost);
    }
  }

  /** Dinámica Acción: cámara baja perseguidor/sobre el hombro centrada en el atacante más activo. */
  private frameActionShoulder(
    snapshot: BattleSnapshot,
    fighters: BattleSnapshot['fighters'],
    hSep: number,
    maxAlt: number,
    hasBigPower: boolean,
    dt: number
  ): void {
    if (fighters.length === 0) return;
    this.actionFocusTimer -= dt;
    let bestIdx = this.actionFocusIdx;
    let bestAlive = fighters.find((f) => f.index === bestIdx);
    if (!bestAlive || this.actionFocusTimer <= 0) {
      let bestScore = -1;
      for (const f of fighters) {
        const isAttacking =
          f.animState.startsWith('attack_') ||
          f.animState === 'cast' ||
          f.animState === 'slam' ||
          f.animState === 'shoot' ||
          f.animState === 'charge' ||
          f.animState === 'sprint' ||
          f.animState === 'dive' ||
          f.animState === 'energy_push' ||
          f.animState === 'warp_strike' ||
          f.animState === 'transform';
        const score = (isAttacking ? 3 : 1) + (f.activeBeamId ? 4 : 0) + Math.max(0, 1 - f.hp / Math.max(1, f.maxHp)) * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = f.index;
          bestAlive = f;
        }
      }
      if (bestIdx !== this.actionFocusIdx) {
        this.actionFocusIdx = bestIdx;
        this.actionFocusTimer = 1.65;
      } else {
        this.actionFocusTimer = 0.55;
      }
    }
    const actor = bestAlive ?? fighters[0];
    // Rival más cercano al atacante enfocado
    let enemy = fighters.find((f) => f.index !== actor.index && f.team !== actor.team);
    if (!enemy) enemy = fighters.find((f) => f.index !== actor.index) ?? actor;

    _tmpActionFocus.set(actor.x, actor.y + 1.45, actor.z);
    _tmpActionTarget.set(enemy.x, enemy.y + 1.35, enemy.z);

    // Vector unitario desde el rival hacia el atacante (detrás del hombro)
    _tmpDir.copy(_tmpActionFocus).sub(_tmpActionTarget);
    const flatDist = Math.hypot(_tmpDir.x, _tmpDir.z);
    if (flatDist > 0.25) {
      _tmpDir.x /= flatDist;
      _tmpDir.z /= flatDist;
      _tmpDir.y = 0;
    } else {
      _tmpDir.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    }
    _tmpActionSide.set(-_tmpDir.z, 0, _tmpDir.x);

    const shoulderSide = actor.index % 2 === 0 ? 1 : -1;
    const baseDist = hasBigPower ? 12.2 : Math.max(5.8, Math.min(10.8, 5.2 + hSep * 0.34));
    const shoulderOffset = hasBigPower ? 2.4 : 2.15;
    const heightOffset = hasBigPower ? 4.4 : 2.25;

    _tmpCamGoal
      .copy(_tmpActionFocus)
      .addScaledVector(_tmpDir, baseDist)
      .addScaledVector(_tmpActionSide, shoulderOffset * shoulderSide);
    _tmpCamGoal.y = Math.max(1.85, actor.y + heightOffset + Math.max(0, maxAlt - actor.y) * 0.22);

    // El punto de mira apunta hacia el rival para dramatizar la perspectiva
    _tmpMid.copy(_tmpActionFocus).lerp(_tmpActionTarget, hasBigPower ? 0.56 : 0.68);
    _tmpMid.y = Math.max(1.1, _tmpMid.y);

    this.resolveCameraOcclusion(snapshot, _tmpCamGoal, _tmpMid);
  }

  /** Dinámica Órbita: drone aéreo envolvente que recorre el escenario y muestra su arquitectura. */
  private frameAerialOrbit(
    snapshot: BattleSnapshot,
    hSep: number,
    maxAlt: number,
    hasBigPower: boolean,
    elapsed: number,
    dt: number
  ): void {
    const orbitSpeed = snapshot.beamClash ? 0.42 : hasBigPower ? 0.32 : 0.2;
    this.orbitalAngle += orbitSpeed * dt;
    const minDist = Math.max(16, snapshot.arena.radius * 0.72);
    const dynamicDist = minDist + hSep * 0.48 + (hasBigPower ? 6.5 : 0);
    const dist = Math.min(snapshot.arena.radius * 1.48, dynamicDist);
    const waveY = Math.sin(elapsed * 0.55) * 2.4;
    const altitude = Math.max(
      9.2,
      (hasBigPower ? 15.5 : 12.2) + hSep * 0.25 + maxAlt * 0.65 + waveY
    );

    _tmpCamGoal.set(
      _tmpMid.x * 0.65 + Math.cos(this.orbitalAngle) * dist,
      altitude,
      _tmpMid.z * 0.65 + Math.sin(this.orbitalAngle) * dist
    );
    _tmpMid.x *= 0.72;
    _tmpMid.z *= 0.72;
    _tmpMid.y = Math.max(1.2, _tmpMid.y * 0.85);
  }

  private distPointToSegXZ(
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number
  ): { dist: number; t: number } {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 0.0001) return { dist: Math.hypot(px - ax, pz - az), t: 0 };
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
    return { dist: Math.hypot(px - (ax + abx * t), pz - (az + abz * t)), t };
  }

  /**
   * Mantiene la cámara dentro del perímetro de la arena (evita muros/árboles/edificios)
   * y eleva o desvía la vista cuando un pilar intacto cruza la línea de visión.
   */
  private resolveCameraOcclusion(
    snapshot: BattleSnapshot,
    camGoal: THREE.Vector3,
    target: THREE.Vector3
  ): void {
    const maxR = Math.max(8, snapshot.arena.radius - 0.65);
    const camR = Math.hypot(camGoal.x, camGoal.z);
    if (camR > maxR && camR > 0.001) {
      const overflow = camR - maxR;
      const clampedR = Math.max(maxR - 0.2, Math.min(maxR, camR));
      const scale = clampedR / camR;
      camGoal.x *= scale;
      camGoal.z *= scale;
      camGoal.y = Math.max(camGoal.y, 4.8 + overflow * 0.65);
    }

    // Si algún pilar intacto bloquea la línea target -> camGoal, elevar la cámara suavemente
    for (const p of snapshot.pillars) {
      if (p.destroyed) continue;
      const { dist, t } = this.distPointToSegXZ(p.x, p.z, target.x, target.z, camGoal.x, camGoal.z);
      if (t > 0.05 && t < 0.98 && dist < p.radius + 1.8) {
        const neededY = p.height + 1.65;
        if (camGoal.y < neededY) {
          camGoal.y = neededY;
        }
      }
    }
  }

  /**
   * Vuelve semitransparentes los pilares intactos que queden entre la cámara y los luchadores
   * para garantizar visibilidad absoluta incluso en combate cercano o cámara libre.
   */
  private updatePillarOcclusionFade(snapshot: BattleSnapshot, dt: number): void {
    if (!this.builtArena || snapshot.fighters.length === 0) return;
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const active = snapshot.fighters.filter((f) => f.hp > 0);
    const targets = active.length > 0 ? active : snapshot.fighters;
    const mx = targets.reduce((s, f) => s + f.x, 0) / targets.length;
    const mz = targets.reduce((s, f) => s + f.z, 0) / targets.length;
    const fadeSpeed = Math.min(1, dt * 10);

    for (const p of snapshot.pillars) {
      const pv = this.builtArena.pillarMeshes.get(p.id);
      if (!pv || p.destroyed) continue;

      const sMid = this.distPointToSegXZ(p.x, p.z, cx, cz, mx, mz);
      const camNear = Math.hypot(p.x - cx, p.z - cz) < p.radius + 2.8;
      let blocksAny = camNear || (sMid.t > 0.04 && sMid.t < 0.95 && sMid.dist < p.radius + 2.1);
      if (!blocksAny) {
        for (const f of targets) {
          const sf = this.distPointToSegXZ(p.x, p.z, cx, cz, f.x, f.z);
          if (sf.t > 0.04 && sf.t < 0.95 && sf.dist < p.radius + 1.8) {
            blocksAny = true;
            break;
          }
        }
      }

      const targetOpacity = blocksAny ? 0.16 : 1.0;
      const nextOp = THREE.MathUtils.lerp(pv.bodyMat.opacity, targetOpacity, fadeSpeed);
      pv.bodyMat.opacity = nextOp;
      pv.trimMat.opacity = nextOp;
      const writeDepth = nextOp > 0.85;
      pv.bodyMat.depthWrite = writeDepth;
      pv.trimMat.depthWrite = writeDepth;
    }
  }

  public projectToScreen(x: number, y: number, z: number): ProjectedLabel {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    _tmpProj.set(x, y, z).project(this.camera);
    const visible = _tmpProj.z >= -1 && _tmpProj.z <= 1;
    return {
      x: (_tmpProj.x * 0.5 + 0.5) * w,
      y: (-_tmpProj.y * 0.5 + 0.5) * h,
      visible,
    };
  }

  public scheduleNextFrame(cb: () => void): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (sync && state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(cb);
    }
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.clearDynamicEntities();
    for (const rig of this.fighterRigs) rig?.dispose();
    this.builtArena?.dispose();
    this.sharedSphereGeo.dispose();
    this.sharedDropletGeo.dispose();
    this.sharedDebrisGeo.dispose();
    this.sharedRingGeo.dispose();
    this.sharedTorusGeo.dispose();
    this.sharedBeamGeo.dispose();
    this.sharedSlashGeo.dispose();
    this.sharedDecalGeo.dispose();
    this.sharedSpikeGeo.dispose();
    this.sharedDustGeo.dispose();
    this.gpuParticles?.dispose();
    this.controls.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
