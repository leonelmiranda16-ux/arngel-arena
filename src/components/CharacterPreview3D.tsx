import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import { buildFighterRig, updateFighterRig, type FighterRig } from '../rendering/CharacterRenderer';
import type { CharacterDefinition, FighterAnimState, FighterRuntime } from '../types/schema';

interface CharacterPreview3DProps {
  character: CharacterDefinition;
}

type PreviewPose =
  | 'idle'
  | 'attack_slash'
  | 'attack_flurry'
  | 'sprint'
  | 'flyer'
  | 'spin'
  | 'vibrate'
  | 'transform'
  | 'victory';

const POSE_LABELS: Record<PreviewPose, string> = {
  idle: 'Reposo',
  attack_slash: 'Ataque',
  attack_flurry: 'Ráfaga',
  sprint: 'Carrera',
  flyer: 'Vuelo',
  spin: 'Giro',
  vibrate: 'Vibración',
  transform: 'Transformación',
  victory: 'Victoria',
};

function makeShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeMockRuntime(
  def: CharacterDefinition,
  formIndex: number,
  pose: PreviewPose,
  elapsed: number
): FighterRuntime {
  const stage = formIndex >= 0 ? def.transformations?.[formIndex] ?? null : null;
  const isTransformed = Boolean(stage);
  const isActionPose = pose === 'attack_slash' || pose === 'attack_flurry';
  const animTimer = isActionPose
    ? Math.max(0.02, 0.65 - (elapsed % 0.9))
    : pose === 'transform'
    ? 0.9
    : 0;
  return {
    index: 0,
    team: 0,
    definition: def,
    x: 0,
    y: pose === 'transform' || pose === 'flyer' || (def.flight?.enabled && pose === 'victory') ? 0.35 : 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    moveDirX: 0,
    moveDirZ: 0,
    grounded: true,
    isFlying: pose === 'flyer' || (Boolean(def.flight?.enabled) && pose === 'victory'),
    targetAltitude: 0,
    launched: false,
    facing: 0,
    hp: def.stats.health,
    maxHp: def.stats.health,
    mana: def.stats.mana,
    maxMana: Math.max(1, def.stats.mana),
    stamina: def.stats.stamina,
    maxStamina: Math.max(1, def.stats.stamina),
    shield: 0,
    stats: def.stats,
    cooldowns: {},
    statuses: [],
    transformed: isTransformed || pose === 'transform',
    transformRemaining: 99,
    transformStage: isTransformed ? formIndex + 1 : pose === 'transform' ? 1 : 0,
    transformStageName: stage?.name ?? '',
    activeForm: stage,
    triggeredStageIds: [],
    battleDamageLevel: 0,
    rage: 0,
    detachedParts: [],
    deathStyle: 'none',
    invulnerableRemaining: 0,
    invisibleRemaining: 0,
    guarding: false,
    guardRemaining: 0,
    dodgeRemaining: 0,
    stunnedRemaining: 0,
    hitstunRemaining: 0,
    animState: pose as FighterAnimState,
    animTimer,
    animDuration: 0.65,
    attackLockRemaining: 0,
    activeBeamId: null,
    aiState: 'APPROACH',
    aiDecisionTimer: 0,
    aiStrafeDir: 1,
    aiThreatMemory: {},
    comboCount: 0,
    comboTimer: 0,
    lastMeleeSwingTime: -10,
    lastAbilityUsed: null,
    lastActionLabel: '',
    metrics: {
      damageDealt: 0,
      damageTaken: 0,
      abilitiesUsed: 0,
      abilitiesMissed: 0,
      dodges: 0,
      blocks: 0,
      transformations: 0,
      strategySwitches: 0,
      abilityBreakdown: {},
      aiDecisionCounts: {},
    },
  };
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const CharacterPreview3D: React.FC<CharacterPreview3DProps> = ({ character }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<FighterRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const stateRef = useRef<{
    character: CharacterDefinition;
    formIndex: number;
    pose: PreviewPose;
    autoRotate: boolean;
    yaw: number;
    pitch: number;
    dragging: boolean;
    lastX: number;
    lastY: number;
  }>({
    character,
    formIndex: -1,
    pose: 'idle',
    autoRotate: true,
    yaw: 0.35,
    pitch: 0.14,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const [formIndex, setFormIndex] = useState<number>(-1);
  const [pose, setPose] = useState<PreviewPose>('idle');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);

  const visualKey = JSON.stringify({
    v: character.visual,
    id: character.id,
  });

  useEffect(() => {
    stateRef.current.character = character;
  }, [character]);

  useEffect(() => {
    stateRef.current.formIndex = formIndex;
  }, [formIndex]);

  useEffect(() => {
    stateRef.current.pose = pose;
  }, [pose]);

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    setFormIndex(-1);
  }, [character.id]);

  // Montar renderer 3D una vez
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    const w = container.clientWidth || 320;
    const h = container.clientHeight || 280;
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1119');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 40);
    camera.position.set(0, 2.0, 5.4);
    camera.lookAt(0, 1.15, 0);

    const hemi = new THREE.HemisphereLight('#a5b4fc', '#292524', 1.15);
    const key = new THREE.DirectionalLight('#ffe4b5', 2.4);
    key.position.set(4, 6, 5);
    const rim = new THREE.DirectionalLight('#7dd3fc', 1.35);
    rim.position.set(-4, 4, -5);
    scene.add(hemi, key, rim);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.18, 32),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.4 })
    );
    ped.position.y = -0.09;
    scene.add(ped);

    const pedRing = new THREE.Mesh(
      new THREE.RingGeometry(1.42, 1.49, 40),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    pedRing.rotation.x = -Math.PI / 2;
    pedRing.position.y = 0.01;
    scene.add(pedRing);

    const shadowTex = makeShadowTexture();
    shadowTexRef.current = shadowTex;

    const rig = buildFighterRig(stateRef.current.character, shadowTex);
    rigRef.current = rig;
    scene.add(rig.root);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth || 320;
      const nh = container.clientHeight || 280;
      if (nw <= 0 || nh <= 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const schedule = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
          if (sync && st === gl.UNSIGNALED) {
            rafId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            rafId = window.setTimeout(tick, 90);
          }
        };
        rafId = window.setTimeout(poll, 8);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const s = stateRef.current;
      if (s.autoRotate && !s.dragging) {
        s.yaw += dt * 0.55;
      }

      if (rigRef.current) {
        const mock = makeMockRuntime(s.character, s.formIndex, s.pose, elapsed);
        updateFighterRig(rigRef.current, mock, elapsed, dt, true);
      }

      const dist = 5.3;
      camera.position.set(
        Math.sin(s.yaw) * Math.cos(s.pitch) * dist,
        1.2 + Math.sin(s.pitch) * dist * 0.75 + 0.55,
        Math.cos(s.yaw) * Math.cos(s.pitch) * dist
      );
      camera.lookAt(0, 1.18, 0);
      renderer.render(scene, camera);
      schedule();
    };

    schedule();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      ro.disconnect();
      rigRef.current?.dispose();
      shadowTex.dispose();
      ped.geometry.dispose();
      (ped.material as THREE.Material).dispose();
      pedRing.geometry.dispose();
      (pedRing.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Reconstruir el rig cuando cambien propiedades estructurales de apariencia (arma, colores, alas, etc.)
  useEffect(() => {
    const scene = sceneRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !shadowTex) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const nextRig = buildFighterRig(character, shadowTex);
    rigRef.current = nextRig;
    scene.add(nextRig.root);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visualKey]);

  const stages = character.transformations ?? [];

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#090b10]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2 text-[11px]">
        <span className="font-display font-semibold text-amber-400">Vista previa 3D</span>
        <button
          onClick={() => setAutoRotate((v) => !v)}
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] transition-colors ${
            autoRotate
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-slate-700 bg-slate-900 text-slate-400'
          }`}
        >
          <RotateCw className="h-3 w-3" /> Giro
        </button>
      </div>
      <div
        ref={hostRef}
        onPointerDown={(e) => {
          stateRef.current.dragging = true;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
        }}
        onPointerMove={(e) => {
          if (!stateRef.current.dragging) return;
          const dx = e.clientX - stateRef.current.lastX;
          const dy = e.clientY - stateRef.current.lastY;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
          stateRef.current.yaw -= dx * 0.012;
          stateRef.current.pitch = Math.max(-0.2, Math.min(0.65, stateRef.current.pitch + dy * 0.008));
        }}
        onPointerUp={() => {
          stateRef.current.dragging = false;
        }}
        onPointerLeave={() => {
          stateRef.current.dragging = false;
        }}
        className="h-64 w-full cursor-grab active:cursor-grabbing"
        title="Arrastra para rotar el modelo 3D"
      />
      <div className="space-y-2 border-t border-slate-800/80 p-2.5 text-[11px]">
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setFormIndex(-1)}
            className={`rounded border px-2 py-0.5 ${
              formIndex === -1
                ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            Base
          </button>
          {stages.map((st, idx) => (
            <button
              key={st.id + idx}
              onClick={() => setFormIndex(idx)}
              className={`rounded border px-2 py-0.5 ${
                formIndex === idx
                  ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              Fase {idx + 1}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              'idle',
              'attack_slash',
              'attack_flurry',
              'sprint',
              'flyer',
              'spin',
              'vibrate',
              'transform',
              'victory',
            ] as PreviewPose[]
          ).map((p) => (
            <button
              key={p}
              onClick={() => setPose(p)}
              className={`rounded border px-2 py-0.5 ${
                pose === p
                  ? 'border-sky-500/70 bg-sky-500/20 text-sky-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {POSE_LABELS[p]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
