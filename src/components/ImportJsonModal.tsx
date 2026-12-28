import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, X } from 'lucide-react';
import { parseCharacterJsonText } from '../characters/CharacterValidator';
import type { CharacterDefinition } from '../types/schema';

interface ImportJsonModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (character: CharacterDefinition) => void;
}

const EXAMPLE_TEMPLATE = `{
  "id": "nuevo_guerrero",
  "name": "Aurelius",
  "universe": "Imperio Solar",
  "description": "Guerrero solar personalizado importado mediante JSON.",
  "stats": {
    "health": 10000,
    "mana": 5000,
    "stamina": 9500,
    "strength": 940,
    "speed": 910,
    "defense": 900,
    "agility": 880,
    "intelligence": 920
  },
  "combat": {
    "aggression": 75,
    "defensive_behavior": 55,
    "preferred_distance": "close",
    "combat_intelligence": 88
  },
  "abilities": [
    {
      "id": "solar_slash",
      "name": "Tajo Solar",
      "type": "physical",
      "damage": 1200,
      "damageType": "fire",
      "range": 5.5,
      "cooldown": 3,
      "mana_cost": 120,
      "effects": ["knockback", "burn"]
    },
    {
      "id": "sun_burst",
      "name": "Explosión Solar",
      "type": "aoe",
      "damage": 1450,
      "damageType": "holy",
      "range": 6,
      "radius": 6,
      "cooldown": 6,
      "mana_cost": 260,
      "effects": ["stun"]
    },
    {
      "id": "solar_ascend",
      "name": "Ascensión Solar",
      "type": "transformation",
      "duration": 14,
      "cooldown": 25,
      "mana_cost": 550,
      "effects": ["increase_damage", "increase_speed", "regeneration"]
    }
  ],
  "passives": ["Armadura radiante"],
  "resistances": ["fire", "holy"],
  "weaknesses": ["dark"],
  "ai_profile": "aggressive"
}`;

export const ImportJsonModal: React.FC<ImportJsonModalProps> = ({ open, onClose, onImport }) => {
  const [text, setText] = useState(EXAMPLE_TEMPLATE);
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<CharacterDefinition | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleValidate = (rawText: string) => {
    setText(rawText);
    const res = parseCharacterJsonText(rawText);
    if (res.ok && res.data) {
      setErrors([]);
      setPreview(res.data);
    } else {
      setPreview(null);
      setErrors(res.errors);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleValidate(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const handleConfirm = () => {
    const res = parseCharacterJsonText(text);
    if (!res.ok || !res.data) {
      setErrors(res.errors);
      setPreview(null);
      return;
    }
    onImport(res.data);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700/80 bg-[#0f131b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Importar luchador JSON</h2>
            <p className="text-xs text-slate-400">
              Admite ambos esquemas del estándar (efectos simples o modulares). Se valida antes de cargar.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <FileUp className="h-4 w-4 text-amber-400" />
              Seleccionar archivo .json
            </button>

            <button
              onClick={() => handleValidate(text)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Validar estructura
            </button>
          </div>

          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setErrors([]);
              setPreview(null);
            }}
            spellCheck={false}
            className="font-mono-num h-72 w-full rounded-lg border border-slate-800 bg-[#090b10] p-3.5 text-xs leading-relaxed text-slate-200 focus:border-amber-500"
          />

          {errors.length > 0 && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-3.5 text-xs text-red-200">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Errores de validación detectados
              </div>
              <ul className="list-disc space-y-1 pl-5">
                {errors.slice(0, 8).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {preview && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <span className="font-semibold text-emerald-300">JSON válido: {preview.name}</span>
                <span className="mx-1.5 text-emerald-500">·</span>
                <span>{preview.universe}</span>
                <span className="mx-1.5 text-emerald-500">·</span>
                <span>{preview.abilities.length} habilidades cargadas</span>
                <span className="mx-1.5 text-emerald-500">·</span>
                <span>IA: {preview.ai_profile}</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-800 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirm}
            className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            Importar y cargar
          </button>
        </div>
      </div>
    </div>
  );
};
