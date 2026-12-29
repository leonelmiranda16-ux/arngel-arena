import type { BattleEventKind, CharacterDefinition } from '../types/schema';

export interface RivalryEntry {
  ids: [string, string];
  title: string;
  lineA: string;
  lineB: string;
}

const ICONIC_RIVALRIES: RivalryEntry[] = [
  {
    ids: ['goku', 'vegeta'],
    title: 'Rivalidad Saiyajin',
    lineA: '¡Esta vez te demostraré cuánto he superado mis límites!',
    lineB: '¡No me subestimes, insecto! El orgullo real jamás cae.',
  },
  {
    ids: ['naruto', 'sasuke'],
    title: 'Choque del Valle del Fin',
    lineA: '¡No pienso retroceder ni un paso, Sasuke!',
    lineB: 'Corta tus lazos si quieres sobrevivir a esto.',
  },
  {
    ids: ['gojo', 'saitama'],
    title: 'Los Más Fuertes',
    lineA: 'Interesante... veamos si puedes atravesar mi Infinito.',
    lineB: 'Oye, acabemos con esto rápido que hay oferta en el súper.',
  },
  {
    ids: ['goku', 'saitama'],
    title: 'Duelo Más Allá del Límite',
    lineA: '¡Siento una fuerza increíble! ¡Dame todo lo que tienes!',
    lineB: 'Por fin alguien que parece aguantar más de un golpe.',
  },
  {
    ids: ['ichigo', 'sasuke'],
    title: 'Espadas de la Sombra',
    lineA: 'Mi Bankai cortará hasta la oscuridad que llevas.',
    lineB: 'Veamos si tus ojos pueden seguir el filo del relámpago.',
  },
  {
    ids: ['goku', 'naruto'],
    title: 'Espíritu Inquebrantable',
    lineA: '¡Qué energía tan cálida tienes! ¡Vamos con todo!',
    lineB: '¡No voy a perder contra nadie, de veras!',
  },
  {
    ids: ['vegeta', 'sasuke'],
    title: 'Orgullo Oscuro',
    lineA: 'Tu mirada arrogante me irrita. ¡Te borraré!',
    lineB: 'Hablas demasiado para alguien que está a punto de caer.',
  },
  {
    ids: ['luffy', 'goku'],
    title: 'Apetito Sin Límites',
    lineA: '¡Tu energía brilla genial! ¡Cuando gane comemos carne!',
    lineB: '¡Ja, ja! ¡Eso suena a un trato perfecto!',
  },
  {
    ids: ['gojo', 'vegeta'],
    title: 'Arrogancia Suprema',
    lineA: 'Tranquilo, soy el más fuerte. No te frustres.',
    lineB: '¡Pronto verás lo que vale la sangre de la realeza!',
  },
  {
    ids: ['ichigo', 'luffy'],
    title: 'Voluntad de Hierro',
    lineA: 'Si te interpones, no me voy a contener.',
    lineB: '¡No importa lo fuerte que seas, seré el Rey!',
  },
];

export function resolveRivalryBanter(
  a: CharacterDefinition,
  b: CharacterDefinition
): { title: string; lineA: string; lineB: string; isIconic: boolean } {
  for (const r of ICONIC_RIVALRIES) {
    if (r.ids[0] === a.id && r.ids[1] === b.id) {
      return { title: r.title, lineA: r.lineA, lineB: r.lineB, isIconic: true };
    }
    if (r.ids[1] === a.id && r.ids[0] === b.id) {
      return { title: r.title, lineA: r.lineB, lineB: r.lineA, isIconic: true };
    }
  }
  if (a.universe && b.universe && a.universe === b.universe) {
    return {
      title: `Duelo de ${a.universe}`,
      lineA: `Solo uno puede dominar ${a.universe}.`,
      lineB: 'Entonces que decida el combate real.',
      isIconic: false,
    };
  }
  return {
    title: 'Cruce Multiversal',
    lineA: `No sé de qué mundo vienes, ${b.name}, pero no retrocederé.`,
    lineB: `Demuéstrame de qué estás hecho, ${a.name}.`,
    isIconic: false,
  };
}

type CommentaryContext = {
  actorName?: string;
  targetName?: string;
  abilityName?: string;
  value?: number;
  combo?: number;
  arenaName?: string;
  stage?: number;
  bossPhase?: number;
  ringOut?: boolean;
  tactic?:
    | 'transform'
    | 'heal'
    | 'breath'
    | 'throw'
    | 'deflect'
    | 'read_move'
    | 'retreat_cover'
    | 'break_cover'
    | 'improvise'
    | 'plan_broken'
    | 'bait_trap';
  variant?: number;
};

export function buildCommentaryLine(
  kind: BattleEventKind,
  context: CommentaryContext
): { text: string; voiceText?: string; priority: number } | null {
  const a = context.actorName ?? 'El luchador';
  const t = context.targetName ?? 'su rival';
  // Rota las frases sin tocar el azar del combate (las repeticiones siguen iguales)
  const say = (priority: number, ...lines: string[]) => {
    const text = lines[(context.variant ?? 0) % lines.length];
    return { text, voiceText: text, priority };
  };

  switch (kind) {
    case 'ring_out':
      return say(5, `¡Fuera! ¡${a} manda a ${t} a volar!`, `¡Se salió de la arena! ¡Qué golpe de ${a}!`);
    case 'domain':
      return say(5, `¡Expansión de dominio! ¡${a} cambia las reglas!`, `¡El cielo se rompe! ¡${a} abre su dominio!`);
    case 'transform':
      return (context.stage ?? 1) >= 2
        ? say(5, `¡No puede ser! ¡${a} llega a su forma definitiva!`, `¡Miren ese poder! ¡${a} rompe todos sus límites!`, `¡Esto se salió de control! ¡${a} evoluciona otra vez!`)
        : say(4, `¡${a} se está transformando!`, `¡Ojo, que ${a} sube de nivel!`, `¡${a} libera su verdadero poder!`);
    case 'boss_phase':
      return say(5, `¡Cuidado! ¡El jefe entra en fase ${context.bossPhase ?? 2}!`, `¡${a} está furioso! ¡Fase ${context.bossPhase ?? 2}!`);
    case 'clash':
      return say(3, `¡Qué choque!`, `¡Ninguno cede ni un paso!`, `¡Fuerza contra fuerza!`);
    case 'finisher':
      return say(5, `¡El remate! ¡${a} acaba con todo!`, `¡Se acabó! ¡Golpe final de ${a}!`);
    case 'dismember':
      return say(5, `¡Brutal! ¡${a} destroza el equipo de ${t}!`, `¡Qué corte tan salvaje de ${a}!`);
    case 'ko':
      return context.ringOut
        ? say(5, `¡${a} queda fuera! ¡Se terminó!`)
        : say(4, `¡${a} está en el suelo!`, `¡Cayó ${a}! ¡No se levanta!`, `¡Fin del camino para ${a}!`);
    case 'status':
      if (context.tactic === 'heal') return say(3, `¡${a} se escapa! ¡Necesita curarse!`, `${a} retrocede, ¡está muy mal!`, `¡No lo dejes huir! ${a} busca aire.`);
      if (context.tactic === 'transform') return say(3, `${a} toma distancia... ¡algo prepara!`, `¡${a} se aleja para liberar su poder!`);
      if (context.tactic === 'breath') return say(3, `${a} se arrodilla a tomar aliento.`, `¡${a} apenas puede respirar!`);
      if (context.tactic === 'throw') {
        const thing = ({ building: 'un edificio entero', house: 'una casa', car: 'un auto', rock: 'una roca', tree: 'un árbol', crate: 'una caja' } as Record<string, string>)[context.abilityName ?? ''] ?? 'algo';
        return say(3, `¡${a} está levantando ${thing}!`, `¡No puede ser! ¡${a} agarra ${thing}!`);
      }
      if (context.tactic === 'deflect') {
        return say(
          3,
          `${t} desvía el golpe sin esfuerzo.`,
          `¡Ni se inmutó! ${t} frena el tanteo con facilidad.`,
          `¡Demasiado flojo! ${t} lo desvía como si nada.`
        );
      }
      if (context.tactic === 'read_move') {
        return say(
          4,
          `¡Ya le leyó el truco a ${t}!`,
          `¡${a} ya se sabe ${context.abilityName ?? 'ese ataque'} de memoria!`,
          `¡Demasiado predecible! ${a} lo leyó antes de tiempo.`
        );
      }
      if (context.tactic === 'retreat_cover') {
        return say(
          4,
          `¡${a} entendió que de cerca pierde! Busca cobertura.`,
          `¡Cambio de plan! ${a} toma distancia hacia los edificios.`,
          `¡${a} repliega y usa el escenario como escudo!`
        );
      }
      if (context.tactic === 'break_cover') {
        return say(
          4,
          `¡${a} le derriba el refugio a ${t}! ¡Sin cobertura!`,
          `¡Adiós escondite! ${a} arrasa con la cobertura.`,
          `¡No hay dónde esconderse! ${a} tira abajo el edificio.`
        );
      }
      if (context.tactic === 'improvise') {
        return say(
          5,
          `¡Todo cambió! Lo que le servía a ${t} ya no funciona, ¡tiene que improvisar!`,
          `¡Las reglas se rompieron! ${t} pierde la lectura sobre ${a}.`
        );
      }
      if (context.tactic === 'plan_broken') {
        return say(
          4,
          `¡${a} le rompió la jugada a ${t}!`,
          `¡Se le cayó el plan a ${t}! ${a} lo frenó a tiempo.`
        );
      }
      if (context.tactic === 'bait_trap') {
        return say(
          4,
          `¡${t} cayó en la trampa de ${a}!`,
          `¡Mordió el anzuelo! ${a} lo esperaba.`
        );
      }
      return null;
    case 'damage':
      if ((context.combo ?? 0) >= 5) {
        return say(3, `¡${context.combo} golpes seguidos! ¡${a} no perdona!`, `¡Qué combo de ${a}!`);
      }
      if ((context.value ?? 0) >= 1800) {
        return say(3, `¡Qué golpazo de ${a}!`, `¡Eso tuvo que doler!`, `¡${t} recibe de lleno!`);
      }
      return null;
    case 'pillar_break':
      return say(2, `¡Se cae la arena!`, `¡Adiós pilar!`);
    case 'victory':
      return say(5, `¡Y el ganador es ${a}!`, `¡${a} se lleva la victoria! ¡Qué combate!`);
    default:
      return null;
  }
}
