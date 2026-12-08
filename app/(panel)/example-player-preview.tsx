"use client";

import { useEffect, useState } from "react";

import type { ExerciseConfig, ExerciseStep, ExerciseType } from "@/lib/content/model";

import { Marker } from "./cursos/[id]/lecciones/[lessonId]/fields";
import {
  DEFAULT_INSTRUCTIONS,
  MloExerciseActivity,
} from "./contenido-extra/mlo-activity";

export type ExamplePreviewFocus =
  | "title"
  | "prompt"
  | "steps"
  | "hints"
  | "explanation"
  | "activity"
  | null;

const EXAMPLE_LABELS: Record<ExerciseType, string> = {
  order: "Ordena",
  fill: "Completa",
  match: "Enlaza",
  crossword: "Crucigrama",
};

type ExamplePlayerPreviewProps = {
  type: ExerciseType;
  title: string;
  prompt: string;
  correctOrder?: string[];
  config: ExerciseConfig;
  steps: ExerciseStep[];
  hints: string[];
  explanation: string;
  focusedField?: ExamplePreviewFocus;
  showMarkers?: boolean;
  error?: string | null;
};

function marker(show: boolean, value: string) {
  return show ? <Marker>{value}</Marker> : null;
}

export function ExamplePlayerPreview({
  type,
  title,
  prompt,
  correctOrder = [],
  config,
  steps,
  hints,
  explanation,
  focusedField = null,
  showMarkers = true,
  error,
}: ExamplePlayerPreviewProps) {
  const [phase, setPhase] = useState<"demo" | "practice">("demo");

  useEffect(() => {
    if (focusedField === "title" || focusedField === "steps") {
      // El campo activo decide la fase; el cambio manual sigue disponible.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase("demo");
    } else if (focusedField) {
      setPhase("practice");
    }
  }, [focusedField]);

  const activityFocus =
    focusedField === "prompt" ||
    focusedField === "hints" ||
    focusedField === "explanation" ||
    focusedField === "activity";

  return (
    <div className="card space-y-3 p-4">
      <div
        className="flex flex-wrap gap-1 rounded-lg bg-surface-soft p-1"
        role="tablist"
        aria-label="Fases del ejemplo"
      >
        <button
          type="button"
          role="tab"
          aria-selected={phase === "demo"}
          className={`flex-1 rounded-md px-3 py-2 text-xs font-medium ${
            phase === "demo" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
          }`}
          onClick={() => setPhase("demo")}
        >
          1. Demostración
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={phase === "practice"}
          className={`flex-1 rounded-md px-3 py-2 text-xs font-medium ${
            phase === "practice" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
          }`}
          onClick={() => setPhase("practice")}
        >
          2. Acompañamiento
        </button>
      </div>

      <div
        className={`flex flex-wrap items-center gap-2 ${
          focusedField === "title" ? "example-preview-focus" : ""
        }`}
      >
        <span className="badge badge-neutral">{EXAMPLE_LABELS[type]}</span>
        <p className="font-medium text-ink">
          {phase === "demo" && marker(showMarkers, "①")}
          {title || "Título del ejemplo"}
        </p>
      </div>

      {error && <p className="form-error">{error}</p>}

      {phase === "demo" ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-ink">Demostración paso a paso</p>
          <div
            className={`space-y-3 ${
              focusedField === "steps" ? "example-preview-focus" : ""
            }`}
          >
            {steps.some((step) => step.text.trim() || step.why.trim()) ? (
              <ol className="preview-steps space-y-3">
                {steps
                  .filter((step) => step.text.trim() || step.why.trim())
                  .map((step, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-soft font-mono text-[10px] text-ink-muted">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink-soft">
                          {step.text}
                        </span>
                        {step.why && (
                          <span className="mt-1 block text-xs text-ink-muted">
                            Por qué: {step.why}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-muted">
                Agrega los pasos de la demostración desde Resolución guiada.
              </p>
            )}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setPhase("practice")}>
            Ahora inténtalo tú
          </button>
        </div>
      ) : (
        <div
          className={`space-y-3 ${activityFocus ? "example-preview-focus" : ""}`}
        >
          <p
            className={`text-sm text-ink-soft ${
              focusedField === "prompt" ? "example-preview-focus rounded-md p-1" : ""
            }`}
          >
            {showMarkers && <Marker>②</Marker>}
            {prompt.trim() || (
              <span className="text-ink-muted">
                Sin indicación específica; se mostrará solo la instrucción genérica.
              </span>
            )}
          </p>
          <p className="text-xs text-ink-muted">
            {showMarkers && <Marker>③</Marker>}
            {DEFAULT_INSTRUCTIONS[type]}
          </p>
          <MloExerciseActivity
            key={`${type}-${JSON.stringify(config)}-${correctOrder.join("|")}`}
            type={type}
            prompt=""
            instructions=""
            correctOrder={correctOrder}
            config={config}
            explanation={explanation}
            hints={hints}
            eyebrow={EXAMPLE_LABELS[type]}
            hideHeader
            markers={
              showMarkers
                ? {
                    hint: "⑤",
                    solution: "⑥",
                    explanation: "⑥",
                  }
                : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
