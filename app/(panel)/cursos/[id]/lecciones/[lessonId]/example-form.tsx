"use client";

import { useActionState, useEffect, useState } from "react";

import type { CoreExample, ExerciseConfig, ExerciseStep, ExerciseType } from "@/lib/content/model";
import { EXAMPLE_SAMPLES } from "@/lib/content/samples";
import { parseExampleInput, parseExerciseInput } from "@/lib/content/validate";
import { saveExample, type EditorResult } from "@/lib/actions/exercises";
import { ReferencesEditor } from "@/app/(panel)/references-editor";
import { ContentSavedDialog } from "@/app/(panel)/content-saved-dialog";
import type { BibliographyEntry } from "@/lib/content/bibliography";
import { PreviewFrame } from "@/app/(panel)/preview-frame";

import { ActivityConfigEditor } from "../../../../contenido-extra/activity-config-editor";
import {
  ExamplePlayerPreview,
  type ExamplePreviewFocus,
} from "../../../../example-player-preview";

import { Field, StepsEditor, TextList, fieldClass } from "./fields";
import { SampleDialog } from "./sample-dialog";

export type ExampleDraft = {
  type: ExerciseType;
  title: string;
  prompt: string;
  correctOrder: string[];
  config: ExerciseConfig;
  steps: ExerciseStep[];
  hints: string[];
  explanation: string;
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

function emptyDraft(): ExampleDraft {
  return {
    type: "match",
    title: "",
    prompt: "",
    correctOrder: [],
    config: emptyConfig("match"),
    steps: [{ text: "", why: "" }],
    hints: [],
    explanation: "",
  };
}

function draftFrom(item: CoreExample): ExampleDraft {
  return {
    type: item.type,
    title: item.title,
    prompt: item.prompt,
    correctOrder: [],
    config: item.config ?? emptyConfig(item.type),
    steps: item.steps,
    hints: item.hints,
    explanation: item.explanation,
  };
}

export function ExampleForm({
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
  initial?: CoreExample;
  initialReferences?: BibliographyEntry[];
  onSaved: () => void;
  onCancel: () => void;
  onDraftChange?: (draft: ExampleDraft) => void;
  showPreview?: boolean;
  formId?: string;
  flush?: boolean;
}) {
  const [references, setReferences] = useState(initialReferences);
  const [draft, setDraft] = useState<ExampleDraft>(initial ? draftFrom(initial) : emptyDraft());
  const [alsoExercise, setAlsoExercise] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [focusedField, setFocusedField] = useState<ExamplePreviewFocus>(null);
  const [state, action, pending] = useActionState<EditorResult, FormData>(saveExample, {});

  useEffect(() => {
    onDraftChange?.(draft);
  }, [draft, onDraftChange]);

  const patch = (values: Partial<ExampleDraft>) =>
    setDraft((current) => ({ ...current, ...values }));

  const changeType = (type: ExerciseType) =>
    patch({ type, config: emptyConfig(type), correctOrder: type === "order" ? ["", ""] : [] });

  const dirty =
    draft.title.trim() !== "" ||
    draft.prompt.trim() !== "" ||
    draft.correctOrder.some((item) => item.trim() !== "") ||
    (draft.config.sentences ?? []).some((item) => item.trim() !== "") ||
    (draft.config.bank ?? []).some((item) => item.trim() !== "") ||
    (draft.config.pairs ?? []).some(
      (pair) => pair.left.trim() !== "" || pair.right.trim() !== "",
    ) ||
    (draft.config.crossword?.entries ?? []).some(
      (entry) => entry.word.trim() !== "" || entry.clue.trim() !== "",
    ) ||
    draft.steps.some((step) => step.text.trim() !== "" || step.why.trim() !== "") ||
    draft.hints.some((hint) => hint.trim() !== "") ||
    draft.explanation.trim() !== "";

  const useSample = () => {
    const sample = EXAMPLE_SAMPLES[draft.type];
    patch({
      title: sample.title,
      prompt: sample.prompt,
      correctOrder: [...sample.correctOrder],
      config: sample.config,
      steps: sample.steps,
      hints: sample.hints,
      explanation: sample.explanation,
    });
  };

  const validation =
    draft.type === "order"
      ? parseExerciseInput(
          {
            type: draft.type,
            prompt: draft.prompt,
            instructions: "",
            correctOrder: draft.correctOrder,
            config: draft.config,
            explanation: draft.explanation,
            example: { title: draft.title, steps: draft.steps, hints: draft.hints },
          },
          { normalize: true },
        )
      : parseExampleInput(
          {
            type: draft.type,
            title: draft.title,
            prompt: draft.prompt,
            config: draft.config,
            steps: draft.steps,
            hints: draft.hints,
            explanation: draft.explanation,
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
      <input type="hidden" name="exampleId" value={initial?.content_id ?? ""} />
      <input type="hidden" name="alsoExercise" value={alsoExercise ? "on" : ""} />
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

        <div
          onFocusCapture={() => setFocusedField("title")}
          onBlurCapture={() => setFocusedField(null)}
        >
          <Field label="Título" marker="①">
            <input
              value={draft.title}
              onChange={(event) => patch({ title: event.target.value })}
              className={fieldClass}
            />
          </Field>
        </div>

        <div
          onFocusCapture={() => setFocusedField("prompt")}
          onBlurCapture={() => setFocusedField(null)}
        >
          <Field
            label="Indicación para el alumno"
            marker="②"
            hint="Es la indicación específica de esta actividad. Se muestra en la fase 2, debajo del título, antes de la instrucción genérica."
          >
            <input
              value={draft.prompt}
              onChange={(event) => patch({ prompt: event.target.value })}
              placeholder="Ej. Ordena los pasos del procedimiento"
              className={fieldClass}
            />
          </Field>
        </div>

        <div
          onFocusCapture={() => setFocusedField("explanation")}
          onBlurCapture={() => setFocusedField(null)}
        >
          <Field label="Explicación" marker="⑥" hint="Opcional; se muestra al terminar.">
            <input
              value={draft.explanation}
              onChange={(event) => patch({ explanation: event.target.value })}
              className={fieldClass}
            />
          </Field>
        </div>
      </div>

      <div
        onFocusCapture={() => setFocusedField("activity")}
        onBlurCapture={() => setFocusedField(null)}
      >
        <ActivityConfigEditor
          type={draft.type}
          config={draft.config}
          order={draft.correctOrder}
          marker="③"
          onConfigChange={(config) => patch({ config })}
          onOrderChange={(correctOrder) => patch({ correctOrder })}
        />
      </div>

      {!initial && (
        <fieldset className="space-y-2 rounded-xl border border-line bg-surface-soft p-4">
          <legend className="px-1 text-sm font-medium text-ink">Publicación</legend>
          <label className="flex items-start gap-2 text-sm text-ink-soft">
            <input
              type="radio"
              checked={!alsoExercise}
              onChange={() => setAlsoExercise(false)}
              disabled={draft.type === "order"}
              className="mt-0.5 size-4"
            />
            <span>
              <strong className="text-ink">Solo como ejemplo</strong>
              <span className="mt-0.5 block text-xs text-ink-muted">
                {draft.type === "order"
                  ? "Ordenar necesita una actividad interactiva; elige la siguiente opción."
                  : "Publica una demostración guiada en la sección de ejemplos."}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-ink-soft">
            <input
              type="radio"
              checked={alsoExercise || draft.type === "order"}
              onChange={() => setAlsoExercise(true)}
              className="mt-0.5 size-4"
            />
            <span>
              <strong className="text-ink">Como ejemplo y ejercicio</strong>
              <span className="mt-0.5 block text-xs text-ink-muted">
                Publica la actividad para practicar y también su explicación guiada.
              </span>
            </span>
          </label>
        </fieldset>
      )}

      <div
        onFocusCapture={() => setFocusedField("steps")}
        onBlurCapture={() => setFocusedField(null)}
      >
        <StepsEditor marker="④" steps={draft.steps} onChange={(steps) => patch({ steps })} />
      </div>

      <div
        onFocusCapture={() => setFocusedField("hints")}
        onBlurCapture={() => setFocusedField(null)}
      >
        <TextList
          label="Pistas"
          marker="⑤"
          values={draft.hints}
          onChange={(hints) => patch({ hints })}
          placeholder="Pista"
          hint="Opcional; pueden quedar vacías."
        />
      </div>

      {!showPreview && previewError && (
        <p className="form-error" role="alert">
          {previewError}
        </p>
      )}

      {showPreview && (
        <div className="space-y-2">
          <PreviewFrame label="OAM · Ejemplo">
            <ExamplePlayerPreview
              key={`${draft.type}-${JSON.stringify(draft.config)}`}
              type={draft.type}
              title={draft.title}
              prompt={draft.prompt}
              correctOrder={draft.correctOrder}
              config={draft.config}
              steps={draft.steps}
              hints={draft.hints}
              explanation={draft.explanation}
              focusedField={focusedField}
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
          {pending ? "Guardando…" : initial ? "Guardar cambios" : "Crear ejemplo"}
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
        kind="example"
        type={draft.type}
        open={sampleOpen}
        dirty={dirty}
        onClose={() => setSampleOpen(false)}
        onUse={useSample}
      />
    </form>
  );
}
