import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Trash2 } from 'lucide-react';
import type { BattleRecord } from '../types/schema';

interface HistoryViewProps {
  records: BattleRecord[];
  onReplay: (record: BattleRecord) => void;
  onClearHistory: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onReplay,
  onClearHistory,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="mx-auto h-full max-w-[1200px] overflow-y-auto p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Historial y repeticiones</h1>
          <p className="mt-1 text-sm text-slate-400">
            Cada combate guarda su semilla exacta para reproducirlo en la arena 3D con idéntico resultado.
          </p>
        </div>
        {records.length > 0 && (
          <button
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-red-500/40 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" /> Limpiar historial
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-12 text-center">
          <p className="text-sm text-slate-400">
            Aún no hay combates registrados. Completa una batalla en la Arena o simula un torneo.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => {
            const expanded = expandedId === rec.id;
            return (
              <div key={rec.id} className="rounded-xl border border-slate-800 bg-[#0d1118] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-bold text-white">
                        {rec.fighterNames[0]} vs {rec.fighterNames[1]}
                      </span>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="text-xs font-medium text-amber-400">
                        Gana {rec.winnerName}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {rec.arenaName} · {rec.duration.toFixed(1)}s · {rec.victoryReason} · Semilla{' '}
                      <span className="font-mono-num text-slate-200">{rec.seed}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onReplay(rec)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Ver repetición
                    </button>
                    <button
                      onClick={() => setExpandedId(expanded ? null : rec.id)}
                      className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
                      aria-label="Ver análisis"
                    >
                      {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-800 bg-[#090b10] p-5 space-y-4">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {[0, 1].map((idx) => {
                        const m = rec.metrics[idx];
                        return (
                          <div key={idx} className="space-y-2 rounded-lg border border-slate-800 bg-[#0d1118] p-4 text-xs">
                            <div className="font-display text-base font-bold text-white">
                              {rec.fighterNames[idx]}
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-slate-300">
                              <span>Daño infligido: <strong className="font-mono-num text-amber-300">{Math.round(m.damageDealt)}</strong></span>
                              <span>Daño recibido: <strong className="font-mono-num text-slate-100">{Math.round(m.damageTaken)}</strong></span>
                              <span>Habilidades: <strong className="font-mono-num">{m.abilitiesUsed}</strong></span>
                              <span>Fallos: <strong className="font-mono-num">{m.abilitiesMissed}</strong></span>
                              <span>Esquivas: <strong className="font-mono-num">{m.dodges}</strong></span>
                              <span>Bloqueos: <strong className="font-mono-num">{m.blocks}</strong></span>
                              <span>Transformaciones: <strong className="font-mono-num">{m.transformations}</strong></span>
                              <span>Cambios IA: <strong className="font-mono-num">{m.strategySwitches}</strong></span>
                            </div>
                            {Object.keys(m.abilityBreakdown).length > 0 && (
                              <div className="pt-2 border-t border-slate-800/80">
                                <div className="mb-1 text-[11px] text-slate-400">Desglose de habilidades</div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
                                  {Object.entries(m.abilityBreakdown).map(([abName, count]) => (
                                    <span key={abName}>
                                      {abName}: <span className="font-mono-num text-amber-300">{count}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-medium text-slate-400">Eventos clave registrados</div>
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-800 bg-[#0d1118] p-3 text-xs">
                        {rec.keyEvents.map((ev) => (
                          <div key={ev.id} className="flex gap-2">
                            <span className="font-mono-num text-[10px] text-slate-500 shrink-0">{ev.time.toFixed(1)}s</span>
                            <span className="text-slate-300">{ev.message}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
