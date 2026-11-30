"use client";

import type { CrosswordEntry, ExerciseStep, MatchPair } from "@/lib/content/model";
import { RequiredMark } from "@/app/(panel)/required-mark";

export const fieldClass = "field";

/** Chip ① ② ③ que liga un campo del formulario con la muestra. */
export function Marker({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="mr-1.5 inline-grid size-4 shrink-0 place-items-center rounded-full bg-accent-soft align-middle text-[10px] font-semibold leading-none text-accent ring-1 ring-accent/20"
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  marker,
  required = false,
  children,
}: {
  label: string;
  hint?: string;
  marker?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="field-label">
      <span className="inline-flex items-center">
        {marker && <Marker>{marker}</Marker>}
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

function RemoveButton({ onClick, label = "Quitar" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn btn-danger btn-sm shrink-0"
      aria-label={label}
    >
      Quitar
    </button>
  );
}

function AddButton({ onClick, children, label }: { onClick: () => void; children: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="w-fit rounded-[var(--radius-control)] border border-dashed border-line-strong px-3 py-1.5 text-sm text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
    >
      {children}
    </button>
  );
}

export function TextList({
  label,
  values,
  onChange,
  placeholder,
  hint,
  marker,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  hint?: string;
  marker?: string;
}) {
  const update = (index: number, value: string) =>
    onChange(values.map((item, position) => (position === index ? value : item)));

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">
        {marker && <Marker>{marker}</Marker>}
        {label}
      </p>
      {hint && <p className="hint">{hint}</p>}
      {values.map((value, index) => (
        <div key={index} className="flex gap-2">
          <input
            value={value}
            aria-label={`${label}, elemento ${index + 1}`}
            onChange={(event) => update(index, event.target.value)}
            placeholder={placeholder}
            className={fieldClass}
          />
          <RemoveButton label={`Quitar elemento ${index + 1} de ${label}`} onClick={() => onChange(values.filter((_, i) => i !== index))} />
        </div>
      ))}
      <AddButton label={`Agregar elemento a ${label}`} onClick={() => onChange([...values, ""])}>Agregar</AddButton>
    </div>
  );
}

export function PairsEditor({
  pairs,
  onChange,
  marker,
}: {
  pairs: MatchPair[];
  onChange: (pairs: MatchPair[]) => void;
  marker?: string;
}) {
  const update = (index: number, key: keyof MatchPair, value: string) =>
    onChange(
      pairs.map((pair, position) =>
        position === index ? { ...pair, [key]: value } : pair,
      ),
    );

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">
        {marker && <Marker>{marker}</Marker>}
        Pares para relacionar
      </p>
      {pairs.map((pair, index) => (
        <div key={index} className="studio-pair-row flex flex-wrap gap-2 sm:flex-nowrap">
          <textarea
            rows={2}
            value={pair.left}
            onChange={(event) => update(index, "left", event.target.value)}
            placeholder="Concepto"
            aria-label={`Concepto del par ${index + 1}`}
            className={fieldClass}
          />
          <textarea
            rows={2}
            value={pair.right}
            onChange={(event) => update(index, "right", event.target.value)}
            placeholder="Definición"
            aria-label={`Definición del par ${index + 1}`}
            className={fieldClass}
          />
          <RemoveButton label={`Quitar par ${index + 1}`} onClick={() => onChange(pairs.filter((_, i) => i !== index))} />
        </div>
      ))}
      <AddButton onClick={() => onChange([...pairs, { left: "", right: "" }])}>
        Agregar par
      </AddButton>
    </div>
  );
}

export function StepsEditor({
  steps,
  onChange,
  marker,
}: {
  steps: ExerciseStep[];
  onChange: (steps: ExerciseStep[]) => void;
  marker?: string;
}) {
  const update = (index: number, key: keyof ExerciseStep, value: string) =>
    onChange(
      steps.map((step, position) =>
        position === index ? { ...step, [key]: value } : step,
      ),
    );

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">
        {marker && <Marker>{marker}</Marker>}
        Pasos del ejemplo
      </p>
      {steps.map((step, index) => (
        <div
          key={index}
          className="studio-guided-step space-y-2 rounded-[var(--radius-control)] border border-line bg-surface-soft/40 p-3"
        >
          <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-ink-soft">Paso {index + 1}</p><RemoveButton label={`Quitar paso ${index + 1}`} onClick={() => onChange(steps.filter((_, i) => i !== index))} /></div>
          <label className="field-label">Qué debe hacer
            <textarea
              value={step.text}
              onChange={(event) => update(index, "text", event.target.value)}
              placeholder="Describe la acción que seguirá el alumno"
              aria-label={`Qué se hace en el paso ${index + 1}`}
              rows={2}
              className={fieldClass}
            />
          </label>
          <label className="field-label">Por qué se hace así
          <textarea
            value={step.why}
            onChange={(event) => update(index, "why", event.target.value)}
            placeholder="Por qué se hace así"
            aria-label={`Por qué se hace así en el paso ${index + 1}`}
            rows={2}
            className={fieldClass}
          />
          </label>
        </div>
      ))}
      <AddButton onClick={() => onChange([...steps, { text: "", why: "" }])}>
        Agregar paso
      </AddButton>
    </div>
  );
}

export function EntriesEditor({
  entries,
  onChange,
  marker,
}: {
  entries: CrosswordEntry[];
  onChange: (entries: CrosswordEntry[]) => void;
  marker?: string;
}) {
  const update = <K extends keyof CrosswordEntry>(
    index: number,
    key: K,
    value: CrosswordEntry[K],
  ) =>
    onChange(
      entries.map((entry, position) =>
        position === index ? { ...entry, [key]: value } : entry,
      ),
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        {marker && <Marker>{marker}</Marker>}
        Entradas del crucigrama
      </p>
      {entries.map((entry, index) => (
        <div
          key={index}
          className="space-y-2 rounded-[var(--radius-control)] border border-line bg-surface-soft/40 p-3"
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={entry.word}
              onChange={(event) => update(index, "word", event.target.value)}
              placeholder="PALABRA"
              aria-label={`Palabra ${index + 1}`}
              className={`${fieldClass} font-mono uppercase`}
            />
            <input
              value={entry.clue}
              onChange={(event) => update(index, "clue", event.target.value)}
              placeholder="Pista"
              aria-label={`Pista ${index + 1}`}
              className={fieldClass}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="field-label text-xs">
              Fila
              <input
                type="number"
                min={0}
                value={entry.row}
                onChange={(event) => update(index, "row", Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className="field-label text-xs">
              Columna
              <input
                type="number"
                min={0}
                value={entry.col}
                onChange={(event) => update(index, "col", Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className="field-label text-xs">
              Dirección
              <select
                value={entry.direction}
                onChange={(event) =>
                  update(index, "direction", event.target.value as CrosswordEntry["direction"])
                }
                className={fieldClass}
              >
                <option value="across">Horizontal</option>
                <option value="down">Vertical</option>
              </select>
            </label>
            <div className="flex items-end">
              <RemoveButton onClick={() => onChange(entries.filter((_, i) => i !== index))} />
            </div>
          </div>
        </div>
      ))}
      <AddButton
        onClick={() =>
          onChange([
            ...entries,
            { word: "", clue: "", row: 0, col: 0, direction: "across" },
          ])
        }
      >
        Agregar entrada
      </AddButton>
    </div>
  );
}
