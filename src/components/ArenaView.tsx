import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FastForward,
  Flame,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Trophy,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BattleEngine } from '../core/BattleEngine';
import { expandArena } from '../core/Props';
import { AudioManager } from '../rendering/AudioManager';
import { SceneManager } from '../rendering/SceneManager';
import {
  AI_PROFILE_LABELS,
  type ArenaDefinition,
  type BattleEvent,
  type BattleMode,
  type BattleRecord,
  type BattleRuleMode,
  type BattleSnapshot,
  type CameraMode,
  type CharacterDefinition,
} from '../types/schema';

interface FloatingDamage {
  id: number;
  text: string;
  screenX: number;
  screenY: number;
  color: string;
  isCrit?: boolean;
}

interface ArenaViewProps {
  characters: CharacterDefinition[];
  arenas: ArenaDefinition[];
  selectedIds: [string, string];
  selectedArenaId: string;
  ruleMode: BattleRuleMode;
  seed: number;
  autoReplayNonce: number;
  onSelectFighter: (slot: 0 | 1, id: string) => void;
  onSelectArena: (id: string) => void;
  onChangeRuleMode: (mode: BattleRuleMode) => void;
  onChangeSeed: (seed: number) => void;
  onBattleFinished: (record: BattleRecord) => void;
  onOpenImport?: () => void;
  onOpenCharacters?: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4];

const PHASE_LABELS: Record<string, string> = {
  PREPARING: 'Preparando arena',
  LOADING: 'Cargando luchadores',
  INTRO: 'Presentación',
  FIGHTING: 'En combate',
  FINISHED: 'Finalizado',
};

export const ArenaView: React.FC<ArenaViewProps> = ({
  characters,
  arenas,
  selectedIds,
  selectedArenaId,
  ruleMode,
  seed,
  autoReplayNonce,
  onSelectFighter,
  onSelectArena,
  onChangeRuleMode,
  onChangeSeed,
  onBattleFinished,
  onOpenImport,
  onOpenCharacters,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const engineRef = useRef<BattleEngine | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const onFinishRef = useRef(onBattleFinished);
  onFinishRef.current = onBattleFinished;

  const [snapshot, setSnapshot] = useState<BattleSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [intenseEffects, setIntenseEffects] = useState(true);
  const [dismemberChance, setDismemberChance] = useState(55);
  const [warmupEnabled, setWarmupEnabled] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('dynamic');
  const [teamMode, setTeamMode] = useState<BattleMode>('1v1');
  const [allyAId, setAllyAId] = useState<string>(() => characters[2]?.id ?? characters[0]?.id ?? '');
  const [allyBId, setAllyBId] = useState<string>(() => characters[3]?.id ?? characters[1]?.id ?? '');
  const [survivalWave, setSurvivalWave] = useState(1);
  const [survivalHpRatio, setSurvivalHpRatio] = useState(1);
  const [survivalNextHpRatio, setSurvivalNextHpRatio] = useState(1);
  const [survivalWon, setSurvivalWon] = useState<boolean | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [showVictory, setShowVictory] = useState(false);
  const [lastRecord, setLastRecord] = useState<BattleRecord | null>(null);
  const [floatingNumbers, setFloatingNumbers] = useState<FloatingDamage[]>([]);
  const [hpLag, setHpLag] = useState<[number, number]>([100, 100]);
  const floatIdRef = useRef(0);
  const lastCountdownRef = useRef<number>(-1);
  const lastCommentaryIdRef = useRef<number>(-1);
  const prevClashRef = useRef(false);
  const prevBeamCountRef = useRef(0);
  const intenseEffectsRef = useRef(intenseEffects);
  intenseEffectsRef.current = intenseEffects;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const teamModeRef = useRef(teamMode);
  teamModeRef.current = teamMode;
  const survivalWaveRef = useRef(survivalWave);
  survivalWaveRef.current = survivalWave;

  const charA = characters.find((c) => c.id === selectedIds[0]) ?? characters[0];
  const charB = characters.find((c) => c.id === selectedIds[1]) ?? characters[1] ?? characters[0];
  const allyA = characters.find((c) => c.id === allyAId) ?? characters[2] ?? charA;
  const allyB = characters.find((c) => c.id === allyBId) ?? characters[3] ?? charB;
  const arena = arenas.find((a) => a.id === selectedArenaId) ?? arenas[0];

  const startBattle = (
    customSeed?: number,
    skipIntro = false,
    overrideOpts?: { opponent?: CharacterDefinition; wave?: number; hpRatio?: number }
  ) => {
    const opp = overrideOpts?.opponent ?? charB;
    if (!sceneRef.current || !charA || !opp || !arena) return;
    const useSeed = customSeed ?? seed;
    const useWave = overrideOpts?.wave ?? survivalWave;
    const useHpRatio = overrideOpts?.hpRatio ?? survivalHpRatio;
    const hasFourFighters = teamMode === '2v2' || teamMode === 'ffa' || teamMode === 'boss_raid';
    const extras: CharacterDefinition[] | undefined =
      hasFourFighters && allyA && allyB ? [allyA, allyB] : undefined;

    const bigArena = expandArena(arena);
    sceneRef.current.loadArena(bigArena);
    sceneRef.current.loadFighters(charA, opp, extras);

    const engine = new BattleEngine(
      charA,
      opp,
      bigArena,
      {
        mode: ruleMode,
        timeLimit: 180,
        seed: useSeed,
        teamMode,
        dismemberChance,
        warmupEnabled,
        survivalWave: teamMode === 'survival' ? useWave : undefined,
        startingHpRatio: teamMode === 'survival' ? useHpRatio : undefined,
      },
      {
        onEvent: (ev: BattleEvent) => handleBattleEvent(ev),
        onFinish: (record: BattleRecord) => {
          audioRef.current?.playVictory();
          setLastRecord(record);
          if (teamModeRef.current === 'survival') {
            const won = record.winnerId === charA.id;
            setSurvivalWon(won);
            if (won) {
              const finalHp0 = record.finalHp[0] ?? 0;
              const maxHp0 = Math.max(1, record.maxHp[0] ?? 1);
              setSurvivalNextHpRatio(Math.min(1, finalHp0 / maxHp0 + 0.18));
            }
          } else {
            setSurvivalWon(null);
          }
          setShowVictory(true);
          onFinishRef.current(record);
        },
      },
      extras
    );
    engine.setSpeed(speedRef.current);
    engine.setPaused(false);
    if (skipIntro) engine.startImmediately();
    engineRef.current = engine;
    setPaused(false);
    setShowVictory(false);
    setFloatingNumbers([]);
    setHpLag([100, 100]);
    lastCountdownRef.current = -1;
    lastCommentaryIdRef.current = -1;
    setSnapshot(engine.getSnapshot());
  };

  const handleBattleEvent = (ev: BattleEvent) => {
    const audio = audioRef.current;
    if (ev.kind === 'damage' && ev.value) {
      audio?.playHit(Boolean(ev.isCrit || ev.value > 950), Boolean(ev.isCrit));
    } else if (ev.kind === 'ability') {
      audio?.playSlash(ev.damageType ?? 'physical');
    } else if (ev.kind === 'block') {
      audio?.playBlock();
    } else if (ev.kind === 'dodge') {
      audio?.playTeleport();
    } else if (ev.kind === 'transform') {
      audio?.playTransform(ev.message.includes('Fase 2') || ev.message.includes('2') ? 2 : 1);
    } else if (ev.kind === 'clash') {
      audio?.playMeleeClash();
    } else if (ev.kind === 'domain') {
      audio?.playDomainOpen();
    } else if (ev.kind === 'finisher') {
      audio?.playFinisher();
    } else if (ev.kind === 'heal') {
      audio?.playHeal();
    } else if (ev.kind === 'pillar_break') {
      audio?.playPillarShatter();
    } else if (ev.kind === 'ring_out') {
      audio?.playRingOut();
    } else if (ev.kind === 'boss_phase') {
      audio?.playTransform(2);
    } else if (ev.kind === 'dismember') {
      audio?.playDismember();
    } else if (ev.kind === 'ko') {
      audio?.playDeathBlow();
    }

    const isBadgeEvent = Boolean(ev.badge) && (ev.kind === 'ai_shift' || ev.kind === 'block' || ev.kind === 'dodge' || ev.kind === 'status');
    if (
      (isBadgeEvent || ev.kind === 'damage' || ev.kind === 'heal' || ev.kind === 'dodge') &&
      ev.worldX !== undefined &&
      ev.worldZ !== undefined &&
      sceneRef.current
    ) {
      const proj = sceneRef.current.projectToScreen(ev.worldX, ev.worldY ?? 2.3, ev.worldZ);
      if (proj.visible) {
        const id = ++floatIdRef.current;
        const text = ev.badge
          ? ev.badge
          : ev.kind === 'dodge'
          ? 'ESQUIVA'
          : ev.kind === 'heal'
          ? `+${ev.value}`
          : ev.isCrit
          ? `¡${ev.value}!`
          : String(ev.value);
        const color = ev.badge
          ? ev.badge === 'DESVÍO' || ev.badge === '¡LO LEYÓ!'
            ? '#38bdf8'
            : ev.badge === '¡SIN REFUGIO!' || ev.badge === '¡PLAN ROTO!'
            ? '#fb7185'
            : '#f59e0b'
          : ev.kind === 'heal'
          ? '#34d399'
          : ev.kind === 'dodge'
          ? '#7dd3fc'
          : ev.isCrit
          ? '#fbbf24'
          : ev.isWeakness
          ? '#f97316'
          : '#f8fafc';
        setFloatingNumbers((prev) => [
          ...prev.slice(-10),
          {
            id,
            text,
            screenX: proj.x + (ev.badge ? 0 : (Math.random() - 0.5) * 34),
            screenY: proj.y + (ev.badge ? -16 : 0),
            color,
            isCrit: Boolean(ev.isCrit || ev.badge),
          },
        ]);
        window.setTimeout(() => {
          setFloatingNumbers((prev) => prev.filter((item) => item.id !== id));
        }, ev.badge ? 1350 : 980);
      }
    }
  };

  // Inicialización única del motor Three.js y el bucle de simulación
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new AudioManager();
    audioRef.current = audio;

    const scene = new SceneManager(container);
    scene.setOnThunder(() => audio.playThunder());
    sceneRef.current = scene;

    let elapsed = 0;
    let lastTime = performance.now();
    let uiTimer = 0;
    let alive = true;

    const tick = () => {
      if (!alive) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const engine = engineRef.current;
      if (engine) {
        engine.update(dt);
        const triggers = engine.drainVfx();
        const snap = engine.getSnapshot();
        for (const t of triggers) {
          scene.spawnVfx(t);
          if (t.kind === 'meteor_impact') {
            audio.playExplosion(0, 1.05);
          } else if (t.kind === 'transform_pillar') {
            audio.playTransform(snap.transformCinematic?.stage ?? 1);
          } else if (t.kind === 'dismember_burst' && intenseEffectsRef.current) {
            audio.playDismember();
          }
        }

        const isClash = Boolean(snap.beamClash?.active);
        if (isClash && !prevClashRef.current) {
          audio.playBeamClash();
        }
        prevClashRef.current = isClash;

        if (snap.beams.length > prevBeamCountRef.current) {
          audio.playBeam();
        }
        prevBeamCountRef.current = snap.beams.length;

        scene.syncAndRender(snap, elapsed, dt);

        if (snap.phase === 'INTRO' && snap.countdownValue !== lastCountdownRef.current) {
          lastCountdownRef.current = snap.countdownValue;
          audio.playCountdown(snap.countdownValue === 0);
          if (snap.countdownValue === 0) {
            audio.speakShort(`¡${snap.fighters[0].definition.name} contra ${snap.fighters[1].definition.name}! ¡A pelear!`, 5);
          }
        }

        if (snap.commentary && snap.commentary.id !== lastCommentaryIdRef.current) {
          lastCommentaryIdRef.current = snap.commentary.id;
          if (snap.commentary.voiceText) {
            audio.speakShort(snap.commentary.voiceText, snap.commentary.priority);
          }
        }

        uiTimer += dt;
        if (uiTimer >= 0.05) {
          uiTimer = 0;
          setSnapshot(snap);
          setHpLag((prev) => {
            const teamA = snap.fighters.filter((f) => f.team === 0);
            const teamB = snap.fighters.filter((f) => f.team === 1);
            const p0 = (teamA.reduce((s, f) => s + f.hp, 0) / Math.max(1, teamA.reduce((s, f) => s + f.maxHp, 0))) * 100;
            const p1 = (teamB.reduce((s, f) => s + f.hp, 0) / Math.max(1, teamB.reduce((s, f) => s + f.maxHp, 0))) * 100;
            return [
              prev[0] > p0 ? Math.max(p0, prev[0] - 1.8) : p0,
              prev[1] > p1 ? Math.max(p1, prev[1] - 1.8) : p1,
            ];
          });
        }
      } else {
        scene.renderIdle(elapsed);
      }
      scene.scheduleNextFrame(tick);
    };

    tick();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') setDockOpen((v) => !v);
      if (e.key === ' ') {
        e.preventDefault();
        togglePauseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      alive = false;
      window.removeEventListener('keydown', onKeyDown);
      scene.dispose();
      audio.dispose();
      sceneRef.current = null;
      audioRef.current = null;
    };
  }, []);

  // Re-cargar arena y luchadores cuando cambian selecciones, escenario, reglas, modo o repetición
  useEffect(() => {
    if (!charA || !charB) {
      engineRef.current = null;
      setSnapshot(null);
      if (sceneRef.current && arena) {
        sceneRef.current.loadArena(expandArena(arena));
      }
      return;
    }
    startBattle(seed, autoReplayNonce > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charA?.id, charB?.id, allyA?.id, allyB?.id, teamMode, arena?.id, ruleMode, autoReplayNonce]);

  const togglePause = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.getSnapshot().phase === 'FINISHED') {
      startBattle(Math.floor(Math.random() * 99999));
      return;
    }
    const next = !engine.isPaused();
    engine.setPaused(next);
    setPaused(next);
  };
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;

  const handleSpeedChange = (mult: number) => {
    setSpeed(mult);
    engineRef.current?.setSpeed(mult);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    audioRef.current?.setVoiceEnabled(next);
  };

  const handleToggleIntense = () => {
    const next = !intenseEffects;
    setIntenseEffects(next);
    sceneRef.current?.setIntenseEffects(next);
  };

  const handleDismemberChanceChange = (val: number) => {
    setDismemberChance(val);
    engineRef.current?.updateLiveRules({ dismemberChance: val });
  };

  const handleToggleWarmup = () => {
    const next = !warmupEnabled;
    setWarmupEnabled(next);
    engineRef.current?.updateLiveRules({ warmupEnabled: next });
  };

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    sceneRef.current?.setCameraMode(mode);
  };

  const handleChangeMode = (nextMode: BattleMode) => {
    setTeamMode(nextMode);
    if (nextMode === 'survival') {
      setSurvivalWave(1);
      setSurvivalHpRatio(1);
      setSurvivalNextHpRatio(1);
      setSurvivalWon(null);
    }
  };

  const handleNextSurvivalWave = () => {
    const pool = characters.filter((c) => c.id !== charA?.id && c.id !== charB?.id);
    const fallbackPool = characters.filter((c) => c.id !== charA?.id);
    const candidates = pool.length > 0 ? pool : fallbackPool;
    const nextOpp = candidates[Math.floor(Math.random() * candidates.length)] ?? charB;
    const nextWave = survivalWaveRef.current + 1;
    const nextSeed = Math.floor(1000 + Math.random() * 98000);
    setSurvivalWave(nextWave);
    setSurvivalHpRatio(survivalNextHpRatio);
    setSurvivalWon(null);
    onChangeSeed(nextSeed);
    if (nextOpp.id !== selectedIds[1]) {
      onSelectFighter(1, nextOpp.id);
    }
    startBattle(nextSeed, false, { opponent: nextOpp, wave: nextWave, hpRatio: survivalNextHpRatio });
  };

  const handleRestartSurvival = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 98000);
    setSurvivalWave(1);
    setSurvivalHpRatio(1);
    setSurvivalNextHpRatio(1);
    setSurvivalWon(null);
    onChangeSeed(nextSeed);
    startBattle(nextSeed, false, { wave: 1, hpRatio: 1 });
  };

  const handleRestartSameSeed = () => {
    startBattle(seed, false);
  };

  const handleNewRandomBattle = () => {
    const newSeed = Math.floor(1000 + Math.random() * 98000);
    onChangeSeed(newSeed);
    startBattle(newSeed, false);
  };

  const formatTimer = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const teamA = snapshot?.fighters.filter((f) => f.team === 0) ?? [];
  const teamB = snapshot?.fighters.filter((f) => f.team === 1) ?? [];
  const f0 = teamA[0];
  const f1 = teamB[0];
  const f0Ally = teamA[1];
  const f1Ally = teamB[1];
  const teamAHp = teamA.reduce((s, f) => s + f.hp, 0);
  const teamAMaxHp = Math.max(1, teamA.reduce((s, f) => s + f.maxHp, 0));
  const teamBHp = teamB.reduce((s, f) => s + f.hp, 0);
  const teamBMaxHp = Math.max(1, teamB.reduce((s, f) => s + f.maxHp, 0));
  const hpPct0 = (teamAHp / teamAMaxHp) * 100;
  const hpPct1 = (teamBHp / teamBMaxHp) * 100;
  const teamACombo = teamA.reduce((m, f) => Math.max(m, f.comboCount), 0);
  const teamBCombo = teamB.reduce((m, f) => Math.max(m, f.comboCount), 0);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090b10]">
      {/* Contenedor dedicado para Three.js (sin backdrop-blur encima) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Estado vacío cuando la lista de personajes parte desde cero */}
      {characters.length === 0 && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#090b10]/70 p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0d111a]/95 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Sin personajes todavía</h2>
            <p className="mt-2 text-sm text-slate-300">
              La lista está limpia para que partas desde cero. Crea tu primer luchador o importa un archivo JSON para iniciar el combate.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {onOpenCharacters && (
                <button
                  onClick={onOpenCharacters}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Crear personaje
                </button>
              )}
              {onOpenImport && (
                <button
                  onClick={onOpenImport}
                  className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
                >
                  Importar JSON
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Impact Frame cinematográfico de alto contraste y líneas de velocidad radiales */}
      {snapshot?.impactFrame && (() => {
        const imp = snapshot.impactFrame;
        const opacity = Math.min(1, imp.remaining / Math.max(0.05, imp.duration));
        return (
          <div
            className="pointer-events-none absolute inset-0 z-15 overflow-hidden"
            style={{ opacity }}
          >
            {imp.invert && (
              <div
                className="absolute inset-0 mix-blend-difference"
                style={{ backgroundColor: imp.style === 'flash' ? '#ffffff' : imp.color, opacity: 0.45 }}
              />
            )}
            <svg viewBox="0 0 1280 720" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
              <g transform="translate(640,360)" stroke={imp.invert ? '#ffffff' : imp.color} strokeOpacity="0.85">
                {Array.from({ length: 28 }).map((_, i) => {
                  const a = (i / 28) * Math.PI * 2;
                  const inner = i % 2 === 0 ? 190 : 260;
                  const sw = i % 3 === 0 ? 4 : 2;
                  return (
                    <line
                      key={i}
                      x1={Math.cos(a) * inner}
                      y1={Math.sin(a) * inner}
                      x2={Math.cos(a) * 820}
                      y2={Math.sin(a) * 820}
                      strokeWidth={sw}
                    />
                  );
                })}
              </g>
            </svg>
          </div>
        );
      })()}

      {/* Grietas en la pantalla tras impactos extremos / choques */}
      {snapshot?.screenCrack && (() => {
        const crack = snapshot.screenCrack;
        const alpha = Math.max(0, Math.min(1, crack.remaining / Math.max(0.08, crack.duration)));
        const cx = crack.x * 1280;
        const cy = crack.y * 720;
        const rays = 9;
        return (
          <svg
            viewBox="0 0 1280 720"
            className="pointer-events-none absolute inset-0 z-15 h-full w-full"
            preserveAspectRatio="xMidYMid slice"
            style={{ opacity: alpha }}
          >
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {Array.from({ length: rays }).map((_, i) => {
                const baseAngle = (i / rays) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.11);
                const len = (220 + ((i * 73) % 210)) * crack.intensity;
                const x1 = cx + Math.cos(baseAngle + 0.08) * (len * 0.32);
                const y1 = cy + Math.sin(baseAngle + 0.08) * (len * 0.32);
                const x2 = cx + Math.cos(baseAngle - 0.06) * (len * 0.68);
                const y2 = cy + Math.sin(baseAngle - 0.06) * (len * 0.68);
                const x3 = cx + Math.cos(baseAngle + 0.04) * len;
                const y3 = cy + Math.sin(baseAngle + 0.04) * len;
                const bx = x1 + Math.cos(baseAngle + 0.72) * (len * 0.28);
                const by = y1 + Math.sin(baseAngle + 0.72) * (len * 0.28);
                return (
                  <React.Fragment key={i}>
                    <path
                      d={`M ${cx} ${cy} L ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3}`}
                      stroke="#ffffff"
                      strokeOpacity="0.92"
                      strokeWidth={i % 2 === 0 ? 2.6 : 1.7}
                    />
                    <path
                      d={`M ${x1} ${y1} L ${bx} ${by}`}
                      stroke={crack.color}
                      strokeOpacity="0.8"
                      strokeWidth="1.4"
                    />
                  </React.Fragment>
                );
              })}
              <circle cx={cx} cy={cy} r={14 * crack.intensity} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.8" />
            </g>
          </svg>
        );
      })()}

      {/* Números flotantes de daño / esquiva / curación */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {floatingNumbers.map((item) => (
          <div
            key={item.id}
            style={{ left: item.screenX, top: item.screenY, color: item.color }}
            className={`animate-float-damage font-display absolute font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
              item.isCrit ? 'text-3xl' : 'text-xl'
            }`}
          >
            {item.text}
          </div>
        ))}
      </div>

      {/* Contadores de combos activos */}
      {snapshot?.teamMode !== 'ffa' && teamACombo >= 2 && (
        <div className="pointer-events-none absolute left-6 top-28 z-20">
          <div className="font-display text-3xl font-black italic tracking-tight text-amber-400 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {teamACombo}x
          </div>
          <div className="text-[10px] font-bold tracking-[0.2em] text-white/90 uppercase">COMBO</div>
        </div>
      )}
      {snapshot?.teamMode !== 'ffa' && teamBCombo >= 2 && (
        <div className="pointer-events-none absolute right-6 top-28 z-20 text-right">
          <div className="font-display text-3xl font-black italic tracking-tight text-sky-400 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {teamBCombo}x
          </div>
          <div className="text-[10px] font-bold tracking-[0.2em] text-white/90 uppercase">COMBO</div>
        </div>
      )}

      {/* Presentación diagonal animada VS con diálogo de rivalidad */}
      {snapshot?.phase === 'INTRO' && f0 && f1 && (
        <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
          {/* Split diagonal izquierdo */}
          <div
            className="absolute inset-0 bg-[#090b10]/82"
            style={{
              clipPath: 'polygon(0 0, 56% 0, 44% 100%, 0 100%)',
              borderRight: `2px solid ${f0.definition.visual?.primaryColor ?? '#f59e0b'}`,
            }}
          />
          {/* Split diagonal derecho */}
          <div
            className="absolute inset-0 bg-[#090b10]/82"
            style={{
              clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)',
            }}
          />
          {/* Línea diagonal central brillante */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-[140%] w-[2px] rotate-[10deg] bg-amber-400/65" />
          </div>

          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-6">
            {snapshot.rivalryBanter && (
              <div className="mb-3 rounded border border-amber-500/45 bg-[#090b10]/90 px-4 py-1 text-[11px] font-semibold tracking-[0.2em] text-amber-300 uppercase">
                {snapshot.rivalryBanter.title}
              </div>
            )}

            <div className="grid w-full max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-6">
              <div className="text-left">
                <div className="text-[11px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                  {f0.isBoss ? 'Jefe de incursión' : f0.definition.universe}
                </div>
                <div
                  className="font-display mt-1 text-3xl sm:text-5xl font-black tracking-tight uppercase drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]"
                  style={{ color: f0.definition.visual?.primaryColor ?? '#f59e0b' }}
                >
                  {snapshot.teamMode === '2v2'
                    ? teamA.map((f) => f.definition.name).join(' & ')
                    : f0.definition.name}
                </div>
                {snapshot.rivalryBanter?.lineA && (
                  <p className="mt-2 max-w-sm text-xs italic text-slate-200">
                    “{snapshot.rivalryBanter.lineA}”
                  </p>
                )}
              </div>

              <div className="flex flex-col items-center">
                <div className="font-display text-5xl sm:text-7xl font-black italic tracking-tighter text-amber-400 drop-shadow-[0_4px_18px_rgba(245,158,11,0.45)]">
                  VS
                </div>
                <div
                  key={snapshot.countdownValue}
                  className="animate-countdown-pop font-display mt-2 text-4xl sm:text-5xl font-bold text-white"
                >
                  {snapshot.countdownValue > 0 ? snapshot.countdownValue : '¡PELEA!'}
                </div>
                {snapshot.teamMode === 'survival' && (
                  <div className="font-mono-num mt-1 text-xs font-semibold text-emerald-300">
                    Oleada {snapshot.survivalWave ?? survivalWave}
                  </div>
                )}
              </div>

              <div className="text-right">
                <div className="text-[11px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                  {snapshot.teamMode === 'ffa'
                    ? 'Todos contra todos'
                    : snapshot.teamMode === 'boss_raid'
                    ? 'Escuadrón de 3 héroes'
                    : f1.definition.universe}
                </div>
                <div
                  className="font-display mt-1 text-3xl sm:text-5xl font-black tracking-tight uppercase drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]"
                  style={{ color: f1.definition.visual?.primaryColor ?? '#38bdf8' }}
                >
                  {snapshot.teamMode === '2v2' || snapshot.teamMode === 'boss_raid'
                    ? snapshot.fighters.filter((f) => f.team === 1).map((f) => f.definition.name).join(' & ')
                    : snapshot.teamMode === 'ffa'
                    ? snapshot.fighters.slice(1).map((f) => f.definition.name).join(' / ')
                    : f1.definition.name}
                </div>
                {snapshot.rivalryBanter?.lineB && (
                  <p className="ml-auto mt-2 max-w-sm text-xs italic text-slate-200">
                    “{snapshot.rivalryBanter.lineB}”
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Aviso dramático de remate KO / Finisher */}
      {(snapshot?.koSlowMoActive || snapshot?.finisherCinematic) && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="border-y-2 border-red-500/80 bg-[#090b10]/85 px-10 py-3 text-center">
            {snapshot.finisherCinematic && (
              <div className="font-display text-xs font-bold tracking-[0.25em] uppercase" style={{ color: snapshot.finisherCinematic.color }}>
                REMATE · {snapshot.finisherCinematic.abilityName.toUpperCase()}
              </div>
            )}
            <div className="font-display text-5xl font-bold tracking-widest text-red-500 drop-shadow-[0_2px_12px_rgba(220,38,38,0.65)]">
              {snapshot.victoryReason === 'KO Brutal' ? 'K.O. BRUTAL' : 'K.O.'}
            </div>
          </div>
        </div>
      )}

      {/* Barras superiores de luchadores (adaptadas a 1v1, 2v2, FFA, Boss Raid y Supervivencia) */}
      {snapshot && f0 && f1 && (
        <div className="pointer-events-none absolute left-0 right-0 top-0 z-20 mx-auto max-w-6xl px-4 pt-3.5">
          {snapshot.teamMode === 'boss_raid' ? (
            <div className="space-y-2">
              <div className="mx-auto max-w-3xl rounded-lg border border-red-500/40 bg-[#0b0d13]/88 px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-display text-lg font-black uppercase tracking-wide text-red-400 truncate">
                      {f0.definition.name}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-amber-300">
                      Fase {f0.bossPhase ?? 1}/{f0.bossMaxPhases ?? 3}
                    </span>
                  </div>
                  <span className="font-mono-num text-xs font-medium text-red-200 whitespace-nowrap">
                    {Math.round(f0.hp)} / {Math.round(f0.maxHp)} · {formatTimer(snapshot.time)}
                  </span>
                </div>
                <div className="relative mt-1.5 h-3.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-700 via-red-500 to-amber-500 transition-all duration-75"
                    style={{ width: `${(f0.hp / Math.max(1, f0.maxHp)) * 100}%` }}
                  />
                  <div className="absolute inset-y-0 left-1/3 w-0.5 bg-slate-950/90" />
                  <div className="absolute inset-y-0 left-2/3 w-0.5 bg-slate-950/90" />
                </div>
              </div>

              <div className="mx-auto grid max-w-3xl grid-cols-3 gap-2">
                {snapshot.fighters.filter((f) => f.team === 1).map((hero) => (
                  <div key={hero.index} className="rounded-lg border border-white/10 bg-[#0b0d13]/85 px-3 py-1.5">
                    <div className="flex items-baseline justify-between gap-1 text-xs">
                      <span className="font-display font-bold text-white truncate">{hero.definition.name}</span>
                      <span className="font-mono-num text-[10px] text-sky-300">
                        {hero.hp > 0 ? Math.round(hero.hp) : 'K.O.'}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-75"
                        style={{ width: `${(hero.hp / Math.max(1, hero.maxHp)) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : snapshot.teamMode === 'ffa' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {snapshot.fighters.map((f) => (
                  <div
                    key={f.index}
                    className={`rounded-lg border bg-[#0b0d13]/86 px-3 py-2 ${
                      f.hp <= 0 ? 'border-slate-800 opacity-55' : 'border-white/12'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-display text-sm font-bold text-white truncate">{f.definition.name}</span>
                      <span className="font-mono-num text-[10px] text-amber-300">
                        {f.hp > 0 ? Math.round(f.hp) : 'K.O.'}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-sm bg-slate-800">
                      <div
                        className="h-full transition-all duration-75"
                        style={{
                          width: `${(f.hp / Math.max(1, f.maxHp)) * 100}%`,
                          backgroundColor: f.definition.visual?.primaryColor ?? '#f59e0b',
                        }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                      <span className="truncate">{f.transformStage > 0 ? `F${f.transformStage}` : f.lastActionLabel}</span>
                      <span className="font-mono-num">{f.comboCount >= 2 ? `${f.comboCount}x` : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-center">
                <div className="rounded border border-white/10 bg-[#0b0d13]/85 px-3 py-0.5 font-mono-num text-xs text-white">
                  {formatTimer(snapshot.time)} · FFA · {snapshot.arena.name}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-4">
              {/* Luchador 1 */}
              <div className="rounded-lg border border-white/10 bg-[#0b0d13]/85 px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2 truncate">
                    <span className="font-display text-lg font-bold text-white truncate">
                      {f0Ally ? `${f0.definition.name} & ${f0Ally.definition.name}` : f0.definition.name}
                    </span>
                    {!f0Ally && (
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {AI_PROFILE_LABELS[f0.definition.ai_profile]}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-xs font-medium text-amber-300 whitespace-nowrap">
                    {Math.round(teamAHp)} / {Math.round(teamAMaxHp)}
                  </span>
                </div>
                <div className="relative mt-1.5 h-3 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-300/70 transition-all duration-150"
                    style={{ width: `${hpLag[0]}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-600 to-amber-500 transition-all duration-75"
                    style={{ width: `${hpPct0}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/90" title="Maná">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${(f0.mana / f0.maxMana) * 100}%` }}
                    />
                  </div>
                  <div className="h-1.5 w-16 overflow-hidden rounded-sm bg-slate-800/90" title="Resistencia">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${(f0.stamina / f0.maxStamina) * 100}%` }}
                    />
                  </div>
                  <div className="h-1.5 w-14 overflow-hidden rounded-sm bg-slate-800/90" title="Furia">
                    <div
                      className="h-full bg-red-500"
                      style={{ width: `${f0.rage}%` }}
                    />
                  </div>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="truncate">
                    {f0.transformStage > 0
                      ? `Fase ${f0.transformStage} · ${f0.transformStageName}`
                      : f0.lastActionLabel}
                  </span>
                  <span className="font-mono-num text-slate-400 truncate">
                    {[
                      f0.y >= 1 ? `Alt. ${Math.round(f0.y)} m` : '',
                      f0.statuses.map((s) => s.label).join(' · '),
                      f0.statuses.length === 0 && f0.shield > 0 ? `Escudo ${Math.round(f0.shield)}` : '',
                    ].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </div>

              {/* Temporizador y estado central */}
              <div className="flex flex-col items-center rounded-lg border border-white/10 bg-[#0b0d13]/85 px-4 py-2 text-center">
                <div className="font-mono-num text-2xl font-semibold text-white leading-none">
                  {formatTimer(snapshot.time)}
                </div>
                <div className="mt-1 text-[11px] font-medium text-amber-400 whitespace-nowrap">
                  {snapshot.slowMoActive
                    ? 'Cámara lenta'
                    : snapshot.teamMode === 'survival'
                    ? `Oleada ${snapshot.survivalWave ?? survivalWave}`
                    : PHASE_LABELS[snapshot.phase] ?? snapshot.phase}
                </div>
                {snapshot.phase === 'FIGHTING' && (
                  <div className="mt-1 w-28">
                    <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-300">
                      <span
                        className={
                          snapshot.intensityPhase === 'climax'
                            ? 'text-red-400'
                            : snapshot.intensityPhase === 'escalation'
                            ? 'text-orange-300'
                            : snapshot.intensityPhase === 'warmup'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }
                      >
                        {snapshot.intensityPhase === 'climax'
                          ? 'Sin límites'
                          : snapshot.intensityPhase === 'escalation'
                          ? 'En serio'
                          : snapshot.intensityPhase === 'warmup'
                          ? 'Se calientan'
                          : 'Tanteo'}
                      </span>
                      <span className="font-mono-num text-slate-400">{snapshot.powerUnlockPct}%</span>
                    </div>
                    <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-150 ${
                          snapshot.intensityPhase === 'climax'
                            ? 'bg-red-500'
                            : snapshot.intensityPhase === 'escalation'
                            ? 'bg-orange-400'
                            : snapshot.intensityPhase === 'warmup'
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                        }`}
                        style={{ width: `${snapshot.powerUnlockPct}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="font-mono-num mt-0.5 text-[10px] text-slate-400 whitespace-nowrap">
                  {snapshot.arena.name} · #{snapshot.seed}
                </div>
              </div>

              {/* Luchador 2 */}
              <div className="rounded-lg border border-white/10 bg-[#0b0d13]/85 px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono-num text-xs font-medium text-sky-300 whitespace-nowrap">
                    {Math.round(teamBHp)} / {Math.round(teamBMaxHp)}
                  </span>
                  <div className="flex items-baseline gap-2 truncate">
                    {!f1Ally && (
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {AI_PROFILE_LABELS[f1.definition.ai_profile]}
                      </span>
                    )}
                    <span className="font-display text-lg font-bold text-white truncate">
                      {f1Ally ? `${f1.definition.name} & ${f1Ally.definition.name}` : f1.definition.name}
                    </span>
                  </div>
                </div>
                <div className="relative mt-1.5 h-3 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className="absolute inset-y-0 right-0 bg-sky-200/70 transition-all duration-150"
                    style={{ width: `${hpLag[1]}%` }}
                  />
                  <div
                    className="absolute inset-y-0 right-0 bg-gradient-to-l from-sky-500 to-indigo-500 transition-all duration-75"
                    style={{ width: `${hpPct1}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 w-14 overflow-hidden rounded-sm bg-slate-800/90" title="Furia">
                    <div
                      className="ml-auto h-full bg-red-500"
                      style={{ width: `${f1.rage}%` }}
                    />
                  </div>
                  <div className="h-1.5 w-16 overflow-hidden rounded-sm bg-slate-800/90" title="Resistencia">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${(f1.stamina / f1.maxStamina) * 100}%` }}
                    />
                  </div>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/90" title="Maná">
                    <div
                      className="ml-auto h-full bg-sky-400"
                      style={{ width: `${(f1.mana / f1.maxMana) * 100}%` }}
                    />
                  </div>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="font-mono-num text-slate-400 truncate">
                    {[
                      f1.statuses.map((s) => s.label).join(' · '),
                      f1.statuses.length === 0 && f1.shield > 0 ? `Escudo ${Math.round(f1.shield)}` : '',
                      f1.y >= 1 ? `Alt. ${Math.round(f1.y)} m` : '',
                    ].filter(Boolean).join(' · ')}
                  </span>
                  <span className="truncate">
                    {f1.transformStage > 0
                      ? `Fase ${f1.transformStage} · ${f1.transformStageName}`
                      : f1.lastActionLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Comentarista dinámico en vivo */}
          {snapshot.commentary && snapshot.phase === 'FIGHTING' && (
            <div className="mx-auto mt-2 flex justify-center">
              <div className="max-w-2xl rounded border border-white/10 bg-[#090b10]/82 px-3.5 py-1 text-center text-xs font-medium text-slate-100">
                <span className="mr-2 font-display text-[10px] font-bold tracking-[0.16em] text-amber-400 uppercase">
                  Relator
                </span>
                {snapshot.commentary.text}
              </div>
            </div>
          )}

          {/* Barra de forcejeo durante un Choque de Energía (Beam Clash) */}
          {snapshot.beamClash?.active && (() => {
            const clash = snapshot.beamClash;
            const leftPct = Math.max(4, Math.min(96, (clash.progress + 1) * 50));
            return (
              <div className="mx-auto mt-3 max-w-2xl rounded-lg border border-amber-400/50 bg-[#0b0d13]/90 px-4 py-2.5 shadow-xl">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="font-display text-white truncate">{f0.definition.name}</span>
                  <span className="font-display tracking-wider text-amber-300">
                    CHOQUE DE ENERGÍA
                  </span>
                  <span className="font-display text-white truncate">{f1.definition.name}</span>
                </div>
                <div className="relative mt-1.5 flex h-3 w-full overflow-hidden rounded-sm bg-slate-900">
                  <div
                    className="h-full transition-all duration-75"
                    style={{ width: `${leftPct}%`, backgroundColor: clash.colorA }}
                  />
                  <div
                    className="h-full flex-1 transition-all duration-75"
                    style={{ backgroundColor: clash.colorB }}
                  />
                  <div
                    className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-white shadow-[0_0_10px_#fff]"
                    style={{ left: `${leftPct}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between font-mono-num text-[10px] text-slate-400">
                  <span>{Math.round(leftPct)}%</span>
                  <span>{clash.remaining.toFixed(1)}s</span>
                  <span>{Math.round(100 - leftPct)}%</span>
                </div>
              </div>
            );
          })()}
          {/* Cinemática anime de 3 actos para transformaciones (franjas + tarjeta por acto) */}
          {snapshot.transformCinematic && (() => {
            const tc = snapshot.transformCinematic;
            const hero = snapshot.fighters[tc.fighterIndex] ?? f0;
            const actLabel =
              tc.act === 'charge'
                ? 'CARGANDO PODER...'
                : tc.act === 'burst'
                ? '¡DESPERTAR!'
                : `TRANSFORMACIÓN · FASE ${tc.stage}`;
            return (
              <>
                <div className="pointer-events-none fixed inset-x-0 top-0 z-15 h-10 sm:h-14 bg-black/95" />
                <div className="pointer-events-none fixed inset-x-0 bottom-0 z-15 h-10 sm:h-14 bg-black/95" />
                <div className="mx-auto mt-6 max-w-xl px-6 text-center">
                  <div
                    className="rounded border bg-[#090b10]/90 px-6 py-2.5 shadow-2xl"
                    style={{ borderColor: tc.color }}
                  >
                    <div
                      className="font-display text-xs font-bold tracking-[0.26em] uppercase"
                      style={{ color: tc.color }}
                    >
                      {hero.definition.name.toUpperCase()} · {actLabel}
                    </div>
                    <div
                      className={`font-display mt-0.5 font-black uppercase tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
                        tc.act === 'burst' ? 'text-4xl' : 'text-3xl'
                      }`}
                    >
                      {tc.act === 'charge' ? `${hero.definition.name.toUpperCase()}...` : tc.name.toUpperCase()}
                    </div>
                  </div>
                </div>
              </>
            );
          })()}

          {/* Indicador compacto de Expansión de Dominio activa */}
          {snapshot.domainExpansion && !snapshot.transformCinematic && (
            <div
              className="mx-auto mt-3 max-w-md border-y px-5 py-1.5 text-center bg-[#090b10]/82 shadow-lg"
              style={{ borderColor: snapshot.domainExpansion.color }}
            >
              <div className="font-display text-[11px] font-bold tracking-[0.24em] uppercase" style={{ color: snapshot.domainExpansion.color }}>
                DOMINIO ACTIVO · {snapshot.domainExpansion.remaining.toFixed(1)}s
              </div>
              <div className="font-display text-lg font-bold text-white tracking-wide">
                {snapshot.domainExpansion.name.toUpperCase()}
              </div>
            </div>
          )}

          {/* Cartel dramático de técnica definitiva estilo anime */}
          {snapshot.abilityCallout && !snapshot.transformCinematic && !snapshot.koSlowMoActive && (
            <div className="mx-auto mt-4 max-w-lg text-center">
              <div
                className="inline-block border-l-4 bg-[#090b10]/82 px-5 py-1.5 shadow-xl"
                style={{ borderColor: snapshot.abilityCallout.color }}
              >
                <span className="font-display text-[11px] font-semibold tracking-widest uppercase text-slate-300 mr-2">
                  {snapshot.abilityCallout.fighterName}
                </span>
                <span className="font-display text-xl font-black italic tracking-wide" style={{ color: snapshot.abilityCallout.color }}>
                  ¡{snapshot.abilityCallout.abilityName.toUpperCase()}!
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Registro desplegable opcional de eventos (no estorba el centro) */}
      {logOpen && snapshot && (
        <div className="absolute bottom-28 right-4 z-30 flex max-h-72 w-80 flex-col rounded-xl border border-slate-700/80 bg-[#0b0d13]/95 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <span className="font-display text-sm font-semibold text-white">Registro de combate</span>
            <button
              onClick={() => setLogOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Cerrar registro"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto p-3 text-xs">
            {[...snapshot.recentEvents].reverse().map((ev) => (
              <div key={ev.id} className="flex items-start gap-2 border-b border-slate-800/60 pb-1.5">
                <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                  {ev.time.toFixed(1)}s
                </span>
                <span
                  className={
                    ev.kind === 'victory'
                      ? 'font-semibold text-amber-400'
                      : ev.kind === 'dismember'
                      ? 'font-semibold text-red-400'
                      : ev.kind === 'transform'
                      ? 'text-orange-300'
                      : ev.kind === 'heal'
                      ? 'text-emerald-300'
                      : ev.kind === 'damage' && ev.isCrit
                      ? 'font-medium text-amber-200'
                      : 'text-slate-300'
                  }
                >
                  {ev.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal de resultados y estadísticas finales */}
      {showVictory && lastRecord && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-xl rounded-xl border border-amber-500/40 bg-[#0d111a] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Trophy className="h-7 w-7 text-amber-400" />
                <div>
                  <div className="text-xs text-amber-400">{lastRecord.victoryReason}</div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {lastRecord.winnerId === 'draw' ? 'Empate técnico' : `${lastRecord.winnerName} vence`}
                  </h2>
                </div>
              </div>
              <button
                onClick={() => setShowVictory(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar resultados"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 text-xs text-slate-400">
              {lastRecord.arenaName} · {lastRecord.duration.toFixed(1)}s · Reglas:{' '}
              {lastRecord.ruleMode === 'balanced' ? 'Equilibrado' : 'Original'} · Semilla{' '}
              <span className="font-mono-num text-slate-200">{lastRecord.seed}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4">
              {lastRecord.fighterNames.slice(0, 2).map((fname, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800 bg-[#090b10] p-4 space-y-2"
                >
                  <div className="font-display text-base font-bold text-white">
                    {fname}
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Salud final</span>
                      <span className="font-mono-num text-slate-100">
                        {lastRecord.finalHp[idx]} / {lastRecord.maxHp[idx]}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Daño infligido</span>
                      <span className="font-mono-num text-amber-300">
                        {Math.round(lastRecord.metrics[idx].damageDealt)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Habilidades usadas</span>
                      <span className="font-mono-num text-slate-100">
                        {lastRecord.metrics[idx].abilitiesUsed}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Esquivas / Bloqueos</span>
                      <span className="font-mono-num text-slate-100">
                        {lastRecord.metrics[idx].dodges} / {lastRecord.metrics[idx].blocks}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Cambios tácticos IA</span>
                      <span className="font-mono-num text-slate-100">
                        {lastRecord.metrics[idx].strategySwitches}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {teamMode === 'survival' && (
              <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
                {survivalWon
                  ? `Oleada ${survivalWave} superada. Recuperas +18% de salud para el siguiente rival.`
                  : `Racha terminada en la oleada ${survivalWave}.`}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              {teamMode === 'survival' ? (
                survivalWon ? (
                  <>
                    <button
                      onClick={handleRestartSurvival}
                      className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
                    >
                      Reiniciar racha
                    </button>
                    <button
                      onClick={handleNextSurvivalWave}
                      className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
                    >
                      Siguiente oleada ({survivalWave + 1})
                    </button>
                  </>
                ) : (
                  <button
                    onClick={handleRestartSurvival}
                    className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    Reintentar desde oleada 1
                  </button>
                )
              ) : (
                <>
                  <button
                    onClick={handleRestartSameSeed}
                    className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
                  >
                    Repetir misma semilla
                  </button>
                  <button
                    onClick={handleNewRandomBattle}
                    className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    Nuevo combate
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dock inferior unificado y colapsable */}
      <div className="absolute bottom-4 left-1/2 z-30 w-[min(1060px,95vw)] -translate-x-1/2">
        <div className="flex justify-center mb-1.5">
          <button
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-t-md border border-b-0 border-white/15 bg-[#0b0d13]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {dockOpen ? 'Ocultar controles (H)' : 'Mostrar controles (H)'}
          </button>
        </div>

        {dockOpen && (
          <div className="rounded-xl border border-white/15 bg-[#0b0d13]/92 px-4 py-3 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Selección de luchadores y escenario */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Modo de combate"
                  value={teamMode}
                  onChange={(e) => handleChangeMode(e.target.value as BattleMode)}
                  className="rounded-lg border border-amber-500/50 bg-slate-900 px-2 py-1.5 text-xs font-bold text-amber-300"
                >
                  <option value="1v1">1v1</option>
                  <option value="2v2">2v2</option>
                  <option value="ffa">FFA (4)</option>
                  <option value="boss_raid">Boss Raid</option>
                  <option value="survival">Supervivencia</option>
                </select>
                <select
                  aria-label={teamMode === 'boss_raid' ? 'Jefe' : 'Luchador 1'}
                  value={selectedIds[0]}
                  onChange={(e) => onSelectFighter(0, e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-white max-w-[120px]"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {teamMode === '2v2' && (
                  <select
                    aria-label="Aliado 1"
                    value={allyAId}
                    onChange={(e) => setAllyAId(e.target.value)}
                    className="rounded-lg border border-amber-500/40 bg-slate-900 px-2 py-1.5 text-xs font-medium text-amber-200 max-w-[115px]"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
                <span className="text-xs font-semibold text-amber-500">vs</span>
                <select
                  aria-label="Luchador 2"
                  value={selectedIds[1]}
                  onChange={(e) => onSelectFighter(1, e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-white max-w-[120px]"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {(teamMode === '2v2' || teamMode === 'ffa' || teamMode === 'boss_raid') && (
                  <>
                    {teamMode !== '2v2' && (
                      <select
                        aria-label="Luchador 3"
                        value={allyAId}
                        onChange={(e) => setAllyAId(e.target.value)}
                        className="rounded-lg border border-sky-500/40 bg-slate-900 px-2 py-1.5 text-xs font-medium text-sky-200 max-w-[110px]"
                      >
                        {characters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      aria-label="Luchador 4"
                      value={allyBId}
                      onChange={(e) => setAllyBId(e.target.value)}
                      className="rounded-lg border border-sky-500/40 bg-slate-900 px-2 py-1.5 text-xs font-medium text-sky-200 max-w-[110px]"
                    >
                      {characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <select
                  aria-label="Escenario"
                  value={selectedArenaId}
                  onChange={(e) => onSelectArena(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 max-w-[155px]"
                >
                  {arenas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => onChangeRuleMode(ruleMode === 'original' ? 'balanced' : 'original')}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    ruleMode === 'balanced'
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                  title="Alternar entre estadísticas originales o equilibradas"
                >
                  {ruleMode === 'balanced' ? 'Equilibrado' : 'Original'}
                </button>
              </div>

              {/* Controles de reproducción */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={togglePause}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  {snapshot?.phase === 'FINISHED' ? (
                    <>
                      <Play className="h-3.5 w-3.5" /> Revancha
                    </>
                  ) : paused ? (
                    <>
                      <Play className="h-3.5 w-3.5" /> Reanudar
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pausar
                    </>
                  )}
                </button>

                <button
                  onClick={handleRestartSameSeed}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800 transition-colors"
                  title="Reiniciar combate con misma semilla"
                  aria-label="Reiniciar"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <div className="flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                  <FastForward className="ml-1.5 mr-1 h-3.5 w-3.5 text-slate-500" />
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => handleSpeedChange(opt)}
                      className={`font-mono-num rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                        speed === opt
                          ? 'bg-amber-500/25 text-amber-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt}×
                    </button>
                  ))}
                </div>
              </div>

              {/* Cámara, registro y audio */}
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-lg border border-slate-700 bg-slate-900 px-2 py-1">
                  <Video className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
                  <select
                    aria-label="Cámara"
                    value={cameraMode}
                    onChange={(e) => handleCameraChange(e.target.value as CameraMode)}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="dynamic" className="bg-slate-900">Dinámica: Cine</option>
                    <option value="dynamic_action" className="bg-slate-900">Dinámica: Acción</option>
                    <option value="dynamic_aerial" className="bg-slate-900">Dinámica: Órbita</option>
                    <option value="overhead" className="bg-slate-900">Cenital</option>
                    <option value="free" className="bg-slate-900">Libre (ratón)</option>
                  </select>
                </div>

                <button
                  onClick={() => setLogOpen((v) => !v)}
                  className={`rounded-lg border p-1.5 transition-colors ${
                    logOpen
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                  title="Registro de eventos"
                  aria-label="Registro de eventos"
                >
                  <ScrollText className="h-4 w-4" />
                </button>

                <button
                  onClick={handleToggleIntense}
                  className={`rounded-lg border p-1.5 transition-colors ${
                    intenseEffects
                      ? 'border-red-500/60 bg-red-500/20 text-red-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                  title={intenseEffects ? 'Efectos intensos activados' : 'Efectos intensos desactivados'}
                  aria-label="Efectos intensos"
                >
                  <Flame className="h-4 w-4" />
                </button>

                <div className="relative">
                  <button
                    onClick={() => setSettingsOpen((v) => !v)}
                    className={`rounded-lg border p-1.5 transition-colors ${
                      settingsOpen
                        ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                    title="Ajustes de combate"
                    aria-label="Ajustes de combate"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                  {settingsOpen && (
                    <div className="absolute bottom-11 right-0 z-40 w-64 rounded-xl border border-slate-700 bg-[#0b0d13]/96 p-3.5 shadow-2xl space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="font-display text-xs font-bold tracking-wider uppercase text-white">
                          Ajustes de combate
                        </span>
                        <button
                          onClick={() => setSettingsOpen(false)}
                          className="rounded p-0.5 text-slate-400 hover:text-white"
                          aria-label="Cerrar ajustes"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-300">Desmembramiento</span>
                          <span className="font-mono-num font-semibold text-red-400">{dismemberChance}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={dismemberChance}
                          onChange={(e) => handleDismemberChanceChange(Number(e.target.value))}
                          className="w-full accent-red-500 cursor-pointer"
                          aria-label="Probabilidad de desmembramiento"
                        />
                        <div className="mt-0.5 flex justify-between text-[10px] text-slate-500">
                          <span>Desactivado</span>
                          <span>Brutal</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
                        <div>
                          <div className="text-xs text-slate-200">Calentamiento previo</div>
                          <div className="text-[10px] text-slate-500">Escalan poder gradualmente</div>
                        </div>
                        <button
                          onClick={handleToggleWarmup}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            warmupEnabled
                              ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                              : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          {warmupEnabled ? 'Sí' : 'No'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleToggleVoice}
                  className={`rounded-lg border p-1.5 transition-colors ${
                    voiceEnabled
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                  title={voiceEnabled ? 'Desactivar voz del relator' : 'Activar voz del relator (español)'}
                  aria-label="Voz del relator"
                >
                  {voiceEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </button>

                <button
                  onClick={handleToggleMute}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white transition-colors"
                  title={muted ? 'Activar sonido' : 'Silenciar'}
                  aria-label="Sonido"
                >
                  {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
