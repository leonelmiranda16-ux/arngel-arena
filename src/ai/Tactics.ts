/** Ajustes de retirada, curación y persecución. Cambia estos números a tu gusto. */
export const TACTICS = {
  transformDistance: 9,     // metros que busca antes de transformarse
  transformMaxTime: 2.2,    // si lo acorralan, se transforma igual
  healHpRatio: 0.35,        // huye a curarse por debajo de este % de vida
  healDistance: 10,
  healMaxTime: 3,
  healCooldown: 14,         // evita que huya sin parar
  fleeSpeed: 1.35,
  chaseSpeed: 1.18,
  breathSeconds: 4,         // "tomar aliento": una vez por combate, sin habilidad de curación
  breathPerSecond: 0.025,   // fracción de la vida máxima
};

export interface FleeState {
  reason: 'transform' | 'heal';
  remaining: number;
}

/** Dirección para alejarse del rival sin quedar pegado al borde. */
export function fleeDirection(
  self: { x: number; z: number; aiStrafeDir: number },
  enemy: { x: number; z: number },
  arenaRadius: number
): { x: number; z: number } {
  const dx = self.x - enemy.x;
  const dz = self.z - enemy.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  let x = dx / len;
  let z = dz / len;
  const r = Math.hypot(self.x, self.z);
  if (r > arenaRadius - 5) {
    // Cerca del muro: rodea la arena en vez de chocar con él
    x += (-self.z / r) * self.aiStrafeDir * 1.2 - (self.x / r) * 1.1;
    z += (self.x / r) * self.aiStrafeDir * 1.2 - (self.z / r) * 1.1;
  }
  const m = Math.max(0.001, Math.hypot(x, z));
  return { x: x / m, z: z / m };
}
