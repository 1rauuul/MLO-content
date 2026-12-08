"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveExample, saveExercise, type EditorResult } from "@/lib/actions/exercises";
import type { ExerciseConfig, ExerciseType } from "@/lib/content/model";
import { EXAMPLE_SAMPLES, EXERCISE_SAMPLES } from "@/lib/content/samples";
import { parseExampleInput, parseExerciseInput } from "@/lib/content/validate";
import type { ExampleDraft } from "../cursos/[id]/lecciones/[lessonId]/example-form";
import type { ExerciseDraft } from "../cursos/[id]/lecciones/[lessonId]/exercise-form";
import { Field, StepsEditor, TextList } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { SampleDialog } from "../cursos/[id]/lecciones/[lessonId]/sample-dialog";
import { ActivityConfigEditor, emptyActivityConfig } from "./activity-config-editor";
import { EditorSections, PublicationSummary, SectionHeading, StudioFooter, useEditorSection } from "./editor-shell";
import { ReferencesEditor } from "../references-editor";
import type { BibliographyEntry } from "@/lib/content/bibliography";
import { ContentTypeIcon } from "./content-icons";
import type { ExamplePreviewFocus } from "../example-player-preview";

export type StudioActivityDraft = ExampleDraft & ExerciseDraft & { alsoExercise: boolean };
export const ACTIVITY_LABELS: Record<ExerciseType, string> = { order: "Ordenar", fill: "Completar", match: "Relacionar", crossword: "Crucigrama" };

function emptyDraft(example: boolean): StudioActivityDraft {
  const type = example ? "match" : "order";
  return { type, title: "", prompt: "", instructions: "", correctOrder: type === "order" ? ["", ""] : [], config: emptyActivityConfig(type), steps: [{ text: "", why: "" }], hints: [], explanation: "", example: null, alsoExercise: false };
}

export function StudioActivityForm({ kind, courseId, topicId, classIds, destination, onDraftChange, onSaved, onDirtyChange, onPendingChange, onSectionChange, onFocusField }: {
  kind: "example" | "exercise"; courseId: string; topicId: string; classIds: string[]; destination: string;
  onDraftChange: (draft: StudioActivityDraft) => void; onSaved: (warning?: string) => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void; onSectionChange: (section: string) => void;
  onFocusField?: (field: ExamplePreviewFocus) => void;
}) {
  const isExample = kind === "example";
  const [references, setReferences] = useState<BibliographyEntry[]>([]);
  const [draft, setDraft] = useState(() => emptyDraft(isExample));
  const [section, setSection] = useEditorSection();
  const [sampleOpen, setSampleOpen] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [state, action, pending] = useActionState<EditorResult, FormData>(isExample ? saveExample : saveExercise, {});
  const formats = useRef<Partial<Record<ExerciseType, { config: ExerciseConfig; correctOrder: string[] }>>>({});
  const hasContent = Boolean(references.some((entry) => entry.text.trim()) || draft.title.trim() || draft.prompt.trim() || draft.instructions.trim() || draft.explanation.trim() || draft.correctOrder.some((v) => v.trim()) || draft.steps.some((s) => s.text.trim() || s.why.trim()) || draft.hints.some((v) => v.trim()) || draft.example || draft.alsoExercise || draft.config.sentences?.some((v) => v.trim()) || draft.config.bank?.some((v) => v.trim()) || draft.config.pairs?.some((p) => p.left.trim() || p.right.trim()) || draft.config.crossword?.entries.some((e) => e.word.trim() || e.clue.trim()));
  useEffect(() => onDraftChange(draft), [draft, onDraftChange]);
  useEffect(() => onDirtyChange(hasContent), [hasContent, onDirtyChange]);
  useEffect(() => onPendingChange(pending), [pending, onPendingChange]);
  useEffect(() => { if (state.ok) onSaved(state.warning); }, [state, onSaved]);
  const patch = (value: Partial<StudioActivityDraft>) => { setDraft((current) => ({ ...current, ...value })); setClientError(null); };
  const selectSection = (value: string) => { setSection(value); onSectionChange(value); };
  const changeType = (type: ExerciseType) => {
    formats.current[draft.type] = { config: draft.config, correctOrder: draft.correctOrder };
    const restored = formats.current[type] ?? { config: emptyActivityConfig(type), correctOrder: type === "order" ? ["", ""] : [] };
    patch({ type, ...restored });
  };
  const data = isExample ? draft : { ...draft, example: draft.example };
  const validate = () => isExample && draft.type !== "order" ? parseExampleInput(data, { normalize: true }) : parseExerciseInput({ ...draft, example: isExample ? { title: draft.title, steps: draft.steps, hints: draft.hints } : draft.example }, { normalize: true });
  const error = clientError ?? state.error;
  return <form action={action} noValidate onSubmit={(event) => { const result = validate(); if ("error" in result) { event.preventDefault(); setClientError(result.error); } }}>
    <input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="topicId" value={topicId} />{classIds.map((id) => <input key={id} type="hidden" name="classIds" value={id} />)}<input type="hidden" name="data" value={JSON.stringify(data)} />{isExample && <input type="hidden" name="alsoExercise" value={draft.alsoExercise || draft.type === "order" ? "on" : ""} />}
    <div className="studio-editor-top"><span className={`studio-type-icon studio-type-${kind}`}><ContentTypeIcon type={kind} /></span><div><h2>{ACTIVITY_LABELS[draft.type]}</h2><p>{isExample ? "Demostración guiada" : "Práctica interactiva"}</p></div><div className="studio-editor-actions"><Field label="Formato de actividad"><select value={draft.type} disabled={pending} onChange={(event) => changeType(event.target.value as ExerciseType)} className="field">{Object.entries(ACTIVITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSampleOpen(true)} disabled={pending}>Ver muestra</button><button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => selectSection("references")}>Referencias</button></div></div>
    <fieldset disabled={pending} className="min-w-0"><EditorSections section={section} onSectionChange={selectSection} sections={[
      { id: "activity", label: "Actividad", content: <><SectionHeading title="Construye la actividad">{isExample ? "Define la actividad que vas a explicar y su solución correcta." : "Prepara la consigna y el contenido que resolverá el alumno."}</SectionHeading><div className="space-y-5">{isExample && <div onFocusCapture={() => onFocusField?.("title")} onBlurCapture={() => onFocusField?.(null)}><Field label="Título del ejemplo" marker="①" required><input className="field" value={draft.title} onChange={(e) => patch({ title: e.target.value })} /></Field></div>}<div onFocusCapture={() => onFocusField?.("prompt")} onBlurCapture={() => onFocusField?.(null)}><Field label={isExample ? "Indicación para el alumno" : "Enunciado"} marker={isExample ? "②" : undefined} hint={isExample ? "Es la indicación específica de esta actividad. Se muestra en la fase 2, debajo del título, antes de la instrucción genérica. Ej.: Ordena los pasos del procedimiento." : undefined} required><textarea rows={2} className="field" placeholder={isExample ? "Ej. Ordena los pasos del procedimiento" : undefined} value={draft.prompt} onChange={(e) => patch({ prompt: e.target.value })} /></Field></div><div onFocusCapture={() => onFocusField?.("activity")} onBlurCapture={() => onFocusField?.(null)}><ActivityConfigEditor type={draft.type} config={draft.config} order={draft.correctOrder} marker={isExample ? "③" : undefined} onConfigChange={(config) => patch({ config })} onOrderChange={(correctOrder) => patch({ correctOrder })} /></div>{!isExample && <details className="studio-details"><summary>Instrucciones para el alumno <span>Opcional</span></summary><div className="pt-4"><Field label="Instrucciones"><textarea rows={2} className="field" value={draft.instructions} onChange={(e) => patch({ instructions: e.target.value })} /></Field></div></details>}</div></> },
      ...(isExample ? [{ id: "steps", label: "Resolución guiada", content: <><SectionHeading title="Explica cómo resolverlo">Acompaña al alumno con pasos claros: qué debe hacer y por qué.</SectionHeading><div onFocusCapture={() => onFocusField?.("steps")} onBlurCapture={() => onFocusField?.(null)}><StepsEditor marker="④" steps={draft.steps} onChange={(steps) => patch({ steps })} /></div></> }] : []),
      { id: "closing", label: isExample ? "Ayudas y cierre" : "Retroalimentación", content: <><SectionHeading title={isExample ? "Ayudas y cierre" : "Retroalimentación"}>Añade una explicación para reforzar lo aprendido al terminar.</SectionHeading><div className="space-y-5"><div onFocusCapture={() => onFocusField?.("explanation")} onBlurCapture={() => onFocusField?.(null)}><Field label="Explicación final" marker={isExample ? "⑥" : undefined} hint="Opcional; se muestra al terminar."><textarea rows={5} className="field" value={draft.explanation} onChange={(e) => patch({ explanation: e.target.value })} /></Field></div>{isExample ? <div onFocusCapture={() => onFocusField?.("hints")} onBlurCapture={() => onFocusField?.(null)}><TextList label="Pistas" marker="⑤" values={draft.hints} onChange={(hints) => patch({ hints })} placeholder="Una ayuda antes de resolver" hint="Opcional; agrega solo las pistas necesarias." /></div> : <><label className="studio-check-option"><input type="checkbox" checked={draft.example !== null} onChange={(e) => patch({ example: e.target.checked ? { title: "", steps: [{ text: "", why: "" }], hints: [] } : null })} /><span>Añadir también un ejemplo resuelto<small>Reutiliza la actividad y agrega su resolución guiada.</small></span></label>{draft.example && <div className="space-y-5"><Field label="Título del ejemplo" required><input className="field" value={draft.example.title} onChange={(e) => patch({ example: { ...draft.example!, title: e.target.value } })} /></Field><StepsEditor steps={draft.example.steps} onChange={(steps) => patch({ example: { ...draft.example!, steps } })} /><TextList label="Pistas" values={draft.example.hints} onChange={(hints) => patch({ example: { ...draft.example!, hints } })} placeholder="Una ayuda antes de resolver" /></div>}</>}</div></> },
      { id: "references", label: "Referencias", content: <><SectionHeading title="Referencias bibliográficas">Añade las fuentes que sustentan este contenido.</SectionHeading><ReferencesEditor entries={references} onChange={setReferences} collapsible={false} /></> },
      { id: "publication", label: "Publicación", content: <PublicationSummary destination={destination}>{isExample && <fieldset className="studio-publication-options"><legend>Crear como</legend><label><input type="radio" name={`output-${kind}`} checked={!draft.alsoExercise && draft.type !== "order"} disabled={draft.type === "order"} onChange={() => patch({ alsoExercise: false })} />Solo como ejemplo</label><label><input type="radio" name={`output-${kind}`} checked={draft.alsoExercise || draft.type === "order"} onChange={() => patch({ alsoExercise: true })} />Como ejemplo y ejercicio</label>{draft.type === "order" && <p className="hint">Ordenar incluye una actividad interactiva y su resolución guiada.</p>}</fieldset>}</PublicationSummary> },
    ]} /></fieldset>
    {error && <p className="studio-form-error" role="alert">{error}</p>}
    <StudioFooter pending={pending} label={`Guardar ${isExample ? "ejemplo" : "ejercicio"}`} destination={destination} onReview={() => selectSection("publication")} status={hasContent ? "Cambios sin guardar" : "Sin publicar"} />
    <SampleDialog kind={kind} type={draft.type} open={sampleOpen} dirty={hasContent} onClose={() => setSampleOpen(false)} onUse={() => { if (hasContent && !window.confirm("La muestra reemplazará el contenido de este formato. ¿Continuar?")) return false; const sample = isExample ? EXAMPLE_SAMPLES[draft.type] : EXERCISE_SAMPLES[draft.type]; patch({ ...sample }); }} />
  </form>;
}
