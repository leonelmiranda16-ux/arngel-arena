import * as THREE from 'three';

/**
 * Motor Gráfico 2.0 — Sistema de partículas GPU agrupadas.
 *
 * Todas las partículas de un estallido viven en un único THREE.Points con
 * atributos por partícula (posición, color, tamaño, alfa): un solo draw call
 * para miles de chispas, frente al sistema de mallas individuales (1 draw call
 * por chispa). La simulación (velocidad, gravedad, arrastre, turbulencia,
 * atractor tipo "agujero negro") corre en CPU sobre arrays planos y se sube
 * al GPU una vez por fotograma.
 */

export interface GpuParticleOptions {
  count: number;
  x: number;
  y: number;
  z: number;
  /** Radio de dispersión esférica alrededor del origen */
  spread?: number;
  /** Velocidad base común (dirección de choque, estela…) */
  vx?: number;
  vy?: number;
  vz?: number;
  /** Aleatoriedad de la velocidad (cono de dispersión) */
  velSpread?: number;
  /** Paleta de colores: se elige aleatoriamente por partícula */
  colors?: string[];
  sizeMin?: number;
  sizeMax?: number;
  lifeMin?: number;
  lifeMax?: number;
  gravity?: number;
  /** Amortiguación exponencial de la velocidad (0 = sin rozamiento) */
  drag?: number;
  /** Turbulencia sinusoidal en campos 3D (chispas eléctricas vivas) */
  turbulence?: number;
  /** Rebote contra el suelo y=0 conservando parte de la velocidad */
  groundBounce?: boolean;
  /** Atractor puntual que succiona las partículas (agujero negro) */
  attract?: { x: number; y: number; z: number; strength: number };
}

interface SimArrays {
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  cr: Float32Array;
  cg: Float32Array;
  cb: Float32Array;
  size: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  gravity: Float32Array;
  drag: Float32Array;
  turbulence: Float32Array;
  bounce: Uint8Array;
  attractX: Float32Array;
  attractY: Float32Array;
  attractZ: Float32Array;
  attractS: Float32Array;
}

const VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(96.0, aSize * (320.0 / max(0.1, -mv.z)));
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float alpha = smoothstep(0.5, 0.04, d) * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export class GpuParticleSystem {
  private points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private capacity: number;
  private alive = 0;
  private time = 0;
  private sim: SimArrays;
  private posAttr: THREE.BufferAttribute;
  private colAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  private alphaAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene, capacity = 4500) {
    this.capacity = capacity;
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
    this.sizeAttr = new THREE.BufferAttribute(new Float32Array(capacity), 1);
    this.alphaAttr = new THREE.BufferAttribute(new Float32Array(capacity), 1);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setDrawRange(0, 0);
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 200);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);

    const f = () => new Float32Array(capacity);
    this.sim = {
      px: f(), py: f(), pz: f(),
      vx: f(), vy: f(), vz: f(),
      cr: f(), cg: f(), cb: f(),
      size: f(),
      life: f(), maxLife: f(),
      gravity: f(), drag: f(), turbulence: f(),
      bounce: new Uint8Array(capacity),
      attractX: f(), attractY: f(), attractZ: f(), attractS: f(),
    };
  }

  public get aliveCount(): number {
    return this.alive;
  }

  /** Emite una ráfaga de partículas según las opciones dadas. */
  public emit(opts: GpuParticleOptions): void {
    const palette = opts.colors && opts.colors.length > 0 ? opts.colors : ['#ffffff'];
    const tmpColor = GpuParticleSystem._tmp;
    for (let n = 0; n < opts.count; n++) {
      if (this.alive >= this.capacity) return;
      const i = this.alive++;
      const spread = opts.spread ?? 0;
      const ox = spread > 0 ? (Math.random() - 0.5) * 2 * spread : 0;
      const oy = spread > 0 ? (Math.random() - 0.5) * 2 * spread : 0;
      const oz = spread > 0 ? (Math.random() - 0.5) * 2 * spread : 0;
      this.sim.px[i] = opts.x + ox;
      this.sim.py[i] = Math.max(0.02, opts.y + oy);
      this.sim.pz[i] = opts.z + oz;

      const vs = opts.velSpread ?? 0;
      this.sim.vx[i] = (opts.vx ?? 0) + (vs > 0 ? (Math.random() - 0.5) * 2 * vs : 0);
      this.sim.vy[i] = (opts.vy ?? 0) + (vs > 0 ? (Math.random() - 0.5) * 2 * vs : 0);
      this.sim.vz[i] = (opts.vz ?? 0) + (vs > 0 ? (Math.random() - 0.5) * 2 * vs : 0);

      tmpColor.set(palette[(Math.random() * palette.length) | 0]);
      this.sim.cr[i] = tmpColor.r;
      this.sim.cg[i] = tmpColor.g;
      this.sim.cb[i] = tmpColor.b;

      const sMin = opts.sizeMin ?? 0.1;
      const sMax = opts.sizeMax ?? 0.5;
      this.sim.size[i] = sMin + Math.random() * (sMax - sMin);

      const lMin = opts.lifeMin ?? 0.5;
      const lMax = opts.lifeMax ?? 1.2;
      const life = lMin + Math.random() * (lMax - lMin);
      this.sim.life[i] = life;
      this.sim.maxLife[i] = life;

      this.sim.gravity[i] = opts.gravity ?? 0;
      this.sim.drag[i] = opts.drag ?? 0;
      this.sim.turbulence[i] = opts.turbulence ?? 0;
      this.sim.bounce[i] = opts.groundBounce ? 1 : 0;
      if (opts.attract) {
        this.sim.attractX[i] = opts.attract.x;
        this.sim.attractY[i] = opts.attract.y;
        this.sim.attractZ[i] = opts.attract.z;
        this.sim.attractS[i] = opts.attract.strength;
      } else {
        this.sim.attractS[i] = 0;
      }
    }
  }

  /** Integra la simulación y sincroniza los buffers del GPU. */
  public update(dt: number): void {
    this.time += dt;
    const sim = this.sim;
    const t = this.time;
    const pos = this.posAttr.array as Float32Array;
    const col = this.colAttr.array as Float32Array;
    const size = this.sizeAttr.array as Float32Array;
    const alpha = this.alphaAttr.array as Float32Array;

    for (let i = 0; i < this.alive; i++) {
      sim.life[i] -= dt;
      if (sim.life[i] <= 0) {
        // Compactar: intercambiar con la última partícula viva
        const last = --this.alive;
        if (i !== last) {
          sim.px[i] = sim.px[last];
          sim.py[i] = sim.py[last];
          sim.pz[i] = sim.pz[last];
          sim.vx[i] = sim.vx[last];
          sim.vy[i] = sim.vy[last];
          sim.vz[i] = sim.vz[last];
          sim.cr[i] = sim.cr[last];
          sim.cg[i] = sim.cg[last];
          sim.cb[i] = sim.cb[last];
          sim.size[i] = sim.size[last];
          sim.life[i] = sim.life[last];
          sim.maxLife[i] = sim.maxLife[last];
          sim.gravity[i] = sim.gravity[last];
          sim.drag[i] = sim.drag[last];
          sim.turbulence[i] = sim.turbulence[last];
          sim.bounce[i] = sim.bounce[last];
          sim.attractX[i] = sim.attractX[last];
          sim.attractY[i] = sim.attractY[last];
          sim.attractZ[i] = sim.attractZ[last];
          sim.attractS[i] = sim.attractS[last];
        }
        i--;
        continue;
      }

      const turb = sim.turbulence[i];
      if (turb > 0) {
        const phase = t * 7.3 + i;
        sim.vx[i] += Math.sin(phase + sim.py[i] * 2.1) * turb * dt;
        sim.vy[i] += Math.sin(phase * 1.31 + sim.pz[i] * 1.7) * turb * dt;
        sim.vz[i] += Math.cos(phase * 0.83 + sim.px[i] * 1.9) * turb * dt;
      }

      const attS = sim.attractS[i];
      if (attS > 0) {
        const dx = sim.attractX[i] - sim.px[i];
        const dy = sim.attractY[i] - sim.py[i];
        const dz = sim.attractZ[i] - sim.pz[i];
        const d = Math.max(0.35, Math.hypot(dx, dy, dz));
        const pull = (attS / (d * d)) * dt;
        sim.vx[i] += (dx / d) * pull;
        sim.vy[i] += (dy / d) * pull;
        sim.vz[i] += (dz / d) * pull;
      }

      sim.vy[i] -= sim.gravity[i] * dt;
      const dragK = sim.drag[i] > 0 ? Math.exp(-sim.drag[i] * dt) : 1;
      sim.vx[i] *= dragK;
      sim.vy[i] *= dragK;
      sim.vz[i] *= dragK;

      sim.px[i] += sim.vx[i] * dt;
      sim.py[i] += sim.vy[i] * dt;
      sim.pz[i] += sim.vz[i] * dt;

      if (sim.bounce[i] === 1 && sim.py[i] < 0.03 && sim.vy[i] < 0) {
        sim.py[i] = 0.03;
        sim.vy[i] *= -0.42;
        sim.vx[i] *= 0.72;
        sim.vz[i] *= 0.72;
      } else if (sim.py[i] < 0.02 && sim.vy[i] < 0) {
        // Sin rebote: deslizar y morir en el suelo
        sim.py[i] = 0.02;
        sim.vy[i] = 0;
      }
    }

    // Volcar simulación a los buffers del GPU
    for (let i = 0; i < this.alive; i++) {
      const i3 = i * 3;
      pos[i3] = sim.px[i];
      pos[i3 + 1] = sim.py[i];
      pos[i3 + 2] = sim.pz[i];
      col[i3] = sim.cr[i];
      col[i3 + 1] = sim.cg[i];
      col[i3 + 2] = sim.cb[i];
      size[i] = sim.size[i];
      const age = sim.life[i] / sim.maxLife[i]; // 1 -> 0
      alpha[i] = Math.min(1, age * 2.6) * Math.min(1, age * 2.6);
    }

    this.geometry.setDrawRange(0, this.alive);
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  public clear(): void {
    this.alive = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.points.parent?.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }

  private static _tmp = new THREE.Color();
}
