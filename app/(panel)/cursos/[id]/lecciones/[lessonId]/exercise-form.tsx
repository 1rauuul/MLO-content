"use client";

import { useActionState, useEffect, useState } from "react";

import type {
  CoreExercise,
  ExerciseConfig,
  ExerciseExample,
  ExerciseType,
} from "@/lib/content/model";
import { EXERCISE_SAMPLES } from "@/lib/content/samples";
import { parseExerciseInput } from "@/lib/content/validate";
import { saveExercise, type EditorResult } from "@/lib/actions/exercises";
import { ReferencesEditor } from "@/app/(panel)/references-editor";
import { ContentSavedDialog } from "@/app/(panel)/content-saved-dialog";
import type { BibliographyEntry } from "@/lib/content/bibliography";
import { PreviewFrame } from "@/app/(panel)/preview-frame";

import { EntriesEditor, Field, PairsEditor, StepsEditor, TextList, fieldClass } from "./fields";
import { ExercisePreview } from "./preview";
import { SampleDialog } from "./sample-dialog";

export type ExerciseDraft = {
  type: ExerciseType;
  prompt: string;
  instructions: string;
  correctOrder: string[];
  config: ExerciseConfig;
  explanation: string;
  example: ExerciseExample | null;
};

function emptyConfig(type: ExerciseType): ExerciseConfig {
  if (type === "fill") return { sentences: [""], bank: [] };
  if (type === "match") return { pairs: [{ left: "", right: "" }] };
  if (type === "crossword") {
    return {
      crossword: {
        rows: 8,
        cols: 8,
        entries: [{ word: "", clue: "", row: 0, col: 0, direction: "across" }],
      },
      bank: [],
    };
  }
  return {};
}

function emptyDraft(): ExerciseDraft {
  return {
    type: "order",
    prompt: "",
    instructions: "",
    correctOrder: ["", ""],
    config: {},
    explanation: "",
    example: null,
  };
}

function draftFrom(item: CoreExercise): ExerciseDraft {
  return {
    type: item.type,
    prompt: item.prompt,
    instructions: item.instructions,
    correctOrder: item.correct_order ?? [],
    config: item.config ?? emptyConfig(item.type),
    explanation: item.explanation,
    example: item.example,
  };
}

export function ExerciseForm({
  lessonId,
  courseId,
  classIds,
  topicId,
  initial,
  initialReferences = [],
  onSaved,
  onCancel,
  onDraftChange,
  showPreview = true,
  formId,
  flush = false,
}: {
  lessonId?: string;
  courseId?: string;
  classIds?: string[];
  topicId?: string;
  initial?: CoreExercise;
  initialReferences?: BibliographyEntry[];
  onSaved: () => void;
  onCancel: () => void;
  onDraftChange?: (draft: ExerciseDraft) => void;
  showPreview?: boolean;
  formId?: string;
  flush?: boolean;
}) {
  const [references, setReferences] = useState(initialReferences);
  const [draft, setDraft] = useState<ExerciseDraft>(
    initial ? draftFrom(initial) : emptyDraft(),
  );
  const [sampleOpen, setSampleOpen] = useState(false);
  const [state, action, pending] = useActionState<EditorResult, FormData>(saveExercise, {});

  useEffect(() => {
    onDraftChange?.(draft);
  }, [draft, onDraftChange]);

  const patch = (values: Partial<ExerciseDraft>) =>
    setDraft((current) => ({ ...current, ...values }));

  const changeType = (type: ExerciseType) =>
    patch({
      type,
      config: emptyConfig(type),
      correctOrder: type === "order" ? ["", ""] : [],
    });

  const setExample = (enabled: boolean) =>
    patch({
      example: enabled
        ? draft.example ?? { title: "", steps: [{ text: "", why: "" }], hints: [] }
        : null,
    });

  const dirty =
    draft.prompt.trim() !== "" ||
    draft.instructions.trim() !== "" ||
    draft.correctOrder.some((item) => item.trim() !== "") ||
    (draft.config.sentences ?? []).some((item) => item.trim() !== "") ||
    (draft.config.bank ?? []).some((item) => item.trim() !== "") ||
    (draft.config.pairs ?? []).some(
      (pair) => pair.left.trim() !== "" || pair.right.trim() !== "",
    ) ||
    (draft.config.crossword?.entries ?? []).some(
      (entry) => entry.word.trim() !== "" || entry.clue.trim() !== "",
    ) ||
    draft.explanation.trim() !== "";

  const useSample = () => {
    const sample = EXERCISE_SAMPLES[draft.type];
    patch({
      prompt: sample.prompt,
      instructions: sample.instructions,
      correctOrder: [...sample.correctOrder],
      config: sample.config,
      explanation: sample.explanation,
    });
  };

  const validation = parseExerciseInput(
    {
      type: draft.type,
      prompt: draft.prompt,
      instructions: draft.instructions,
      correctOrder: draft.correctOrder,
      config: draft.config,
      explanation: draft.explanation,
      example: draft.example,
    },
    { normalize: true },
  );
  const previewError = "error" in validation ? validation.error : null;

  return (
    <form
      id={formId}
      action={action}
      className={flush ? "space-y-5" : "card space-y-5 border-line-strong p-5"}
    >
      {lessonId && <input type="hidden" name="lessonId" value={lessonId} />}
      {courseId && <input type="hidden" name="courseId" value={courseId} />}
      {topicId && <input type="hidden" name="topicId" value={topicId} />}
      {classIds?.map((classId) => (
        <input key={classId} type="hidden" name="classIds" value={classId} />
      ))}
      <input type="hidden" name="exerciseId" value={initial?.content_id ?? ""} />
      <input type="hidden" name="data" value={JSON.stringify(draft)} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
          <div className="w-full sm:max-w-xs">
            <Field label="Tipo">
              <select
                value={draft.type}
                onChange={(event) => changeType(event.target.value as ExerciseType)}
                className={fieldClass}
              >
                <option value="order">Ordenar</option>
                <option value="fill">Completar</option>
                <option value="match">Relacionar</option>
                <option value="crossword">Crucigrama</option>
              </select>
            </Field>
          </div>
          <button
            type="button"
            onClick={() => setSampleOpen(true)}
            className="btn btn-secondary mb-px"
          >
            Ver muestra
          </button>
        </div>

        <Field label="Enunciado" marker="①">
          <input
            value={draft.prompt}
            onChange={(event) => patch({ prompt: event.target.value })}
            className={fieldClass}
          />
        </Field>

        <Field label="Instrucciones" marker="②" hint="Opcional; MLO muestra este texto bajo el enunciado.">
          <input
            value={draft.instructions}
            onChange={(event) => patch({ instructions: event.target.value })}
            className={fieldClass}
          />
        </Field>

        <Field label="Explicación" marker="④" hint="Opcional; se muestra al terminar.">
          <input
            value={draft.explanation}
            onChange={(event) => patch({ explanation: event.target.value })}
            className={fieldClass}
          />
        </Field>
      </div>

      {draft.type === "order" && (
        <TextList
          label="Secuencia correcta"
          marker="③"
          values={draft.correctOrder}
          onChange={(correctOrder) => patch({ correctOrder })}
          placeholder="Elemento en orden"
          hint="Escribe los elementos en el orden correcto."
        />
      )}

      {draft.type === "fill" && (
        <div className="space-y-4">
          <TextList
            label="Oraciones"
            marker="③"
            values={draft.config.sentences ?? []}
            onChange={(sentences) => patch({ config: { ...draft.config, sentences } })}
            placeholder="El {{software}} se mantiene."
            hint="Cada espacio va entre dobles llaves: {{palabra}}."
          />
          <TextList
            label="Palabras extra (distractores)"
            values={draft.config.bank ?? []}
            onChange={(bank) => patch({ config: { ...draft.config, bank } })}
            placeholder="Distractor"
            hint="Las respuestas se extraen de las oraciones; aquí van solo las palabras de más."
          />
        </div>
      )}

      {draft.type === "match" && (
        <PairsEditor
          marker="③"
          pairs={draft.config.pairs ?? []}
          onChange={(pairs) => patch({ config: { ...draft.config, pairs } })}
        />
      )}

      {draft.type === "crossword" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Filas">
              <input
                type="number"
                min={1}
                value={draft.config.crossword?.rows ?? 8}
                onChange={(event) =>
                  patch({
                    config: {
                      ...draft.config,
                      crossword: {
                        rows: Number(event.target.value),
                        cols: draft.config.crossword?.cols ?? 8,
                        entries: draft.config.crossword?.entries ?? [],
                      },
                    },
                  })
                }
                className={fieldClass}
              />
            </Field>
            <Field label="Columnas">
              <input
                type="number"
                min={1}
                value={draft.config.crossword?.cols ?? 8}
                onChange={(event) =>
                  patch({
                    config: {
                      ...draft.config,
                      crossword: {
                        rows: draft.config.crossword?.rows ?? 8,
                        cols: Number(event.target.value),
                        entries: draft.config.crossword?.entries ?? [],
                      },
                    },
                  })
                }
                className={fieldClass}
              />
            </Field>
          </div>
          <EntriesEditor
            marker="③"
            entries={draft.config.crossword?.entries ?? []}
            onChange={(entries) =>
              patch({
                config: {
                  ...draft.config,
                  crossword: {
                    rows: draft.config.crossword?.rows ?? 8,
                    cols: draft.config.crossword?.cols ?? 8,
                    entries,
                  },
                },
              })
            }
          />
          <TextList
            label="Palabras extra (distractores)"
            values={draft.config.bank ?? []}
            onChange={(bank) => patch({ config: { ...draft.config, bank } })}
            placeholder="PALABRA"
            hint="Opcional; aparecen en el banco del ejemplo."
          />
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-line bg-surface-soft p-4">
        <label className="flex items-center gap-2 text-sm font-medium text-ink-soft">
          <input
            type="checkbox"
            checked={draft.example !== null}
            onChange={(event) => setExample(event.target.checked)}
            className="h-4 w-4"
          />
          Agregar también como ejemplo
        </label>
        <p className="text-xs text-ink-muted">
          Al activarlo se abre la explicación guiada. Se reutilizan el enunciado y la
          configuración, y el alumno verá tanto el ejercicio como su ejemplo resuelto.
        </p>

        {draft.example && (
          <div className="space-y-4 border-t border-line pt-4">
            <Field label="Título del ejemplo">
              <input
                value={draft.example.title}
                onChange={(event) =>
                  patch({ example: { ...draft.example!, title: event.target.value } })
                }
                className={fieldClass}
              />
            </Field>
            <StepsEditor
              steps={draft.example.steps}
              onChange={(steps) => patch({ example: { ...draft.example!, steps } })}
            />
            <TextList
              label="Pistas"
              values={draft.example.hints}
              onChange={(hints) => patch({ example: { ...draft.example!, hints } })}
              placeholder="Pista"
              hint="Opcional; pueden quedar vacías."
            />
          </div>
        )}
      </div>

      {!showPreview && previewError && (
        <p className="form-error" role="alert">
          {previewError}
        </p>
      )}

      {showPreview && (
        <div className="space-y-2">
          <PreviewFrame label="MLO · Ejercicio">
            <ExercisePreview
              key={`${draft.type}-${JSON.stringify(draft.config)}-${draft.correctOrder.join("|")}`}
              type={draft.type}
              prompt={draft.prompt}
              instructions={draft.instructions}
              correctOrder={draft.correctOrder}
              config={draft.config}
              explanation={draft.explanation}
              example={draft.example}
              error={previewError}
            />
          </PreviewFrame>
        </div>
      )}

      <ReferencesEditor entries={references} onChange={setReferences} />
      <ContentSavedDialog result={state} onClose={onSaved} />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? "Guardando…" : initial ? "Guardar cambios" : "Crear ejercicio"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="btn btn-secondary"
        >
          Cancelar
        </button>
        {state.error && (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        )}
      </div>

      <SampleDialog
        kind="exercise"
        type={draft.type}
        open={sampleOpen}
        dirty={dirty}
        onClose={() => setSampleOpen(false)}
        onUse={useSample}
      />
    </form>
  );
}
