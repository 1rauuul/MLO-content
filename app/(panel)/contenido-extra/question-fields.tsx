"use client";

import { useId } from "react";
import type { ActivityType, ExerciseConfig } from "@/lib/content/model";
import type { QuestionInput } from "@/lib/content/evaluation-builder";
import { Field } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { ActivityConfigEditor, emptyActivityConfig } from "./activity-config-editor";
import { ACTIVITY_LABELS } from "./studio-activity-form";
import { StudioIcon } from "./editor-shell";

export type QuestionDraft = QuestionInput;
export function emptyQuestion(type: ActivityType = "mcq"): QuestionDraft {
  return { type, prompt: "", options: type === "mcq" || type === "order" ? ["", ""] : [], answer: type === "mcq" ? -1 : 0, config: type === "mcq" ? {} : emptyActivityConfig(type), explanation: "" };
}
export const QUESTION_LABELS: Record<ActivityType, string> = { mcq: "Opción múltiple", ...ACTIVITY_LABELS };

export function QuestionFields({ draft, onChange }: { draft: QuestionDraft; onChange: (draft: QuestionDraft) => void }) {
  const radioName = useId();
  const patch = (value: Partial<QuestionDraft>) => onChange({ ...draft, ...value });
  const changeType = (type: ActivityType) => {
    if (type === draft.type) return;
    if ((draft.prompt || draft.options.some(Boolean)) && !window.confirm("Cambiar el tipo reemplazará las opciones y respuestas de esta pregunta. Se conservará el enunciado. ¿Continuar?")) return;
    onChange({ ...emptyQuestion(type), prompt: draft.prompt, explanation: draft.explanation });
  };
  return <div className="studio-question-fields space-y-5"><Field label="Tipo de pregunta"><select className="field" value={draft.type} onChange={(e) => changeType(e.target.value as ActivityType)}>{Object.entries(QUESTION_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></Field><Field label="Enunciado de la pregunta" required><textarea rows={3} className="field" value={draft.prompt} onChange={(e) => patch({ prompt: e.target.value })} /></Field>
    {draft.type === "mcq" ? <fieldset className="space-y-3"><legend className="studio-field-heading mb-3">Opciones y respuesta correcta</legend><p className="hint">Marca la opción que responde correctamente la pregunta.</p>{draft.options.map((option, index) => <div key={index} className="studio-choice-row"><input type="radio" name={radioName} aria-label={`Opción ${index + 1} correcta`} checked={draft.answer === index} onChange={() => patch({ answer: index })} /><textarea rows={2} aria-label={`Texto de la opción ${index + 1}`} className="field" value={option} onChange={(e) => patch({ options: draft.options.map((v, i) => i === index ? e.target.value : v) })} /><button type="button" className="studio-icon-button" aria-label={`Quitar opción ${index + 1}`} onClick={() => patch({ options: draft.options.filter((_, i) => i !== index), answer: draft.answer === index ? -1 : draft.answer > index ? draft.answer - 1 : draft.answer })}><StudioIcon name="close" /></button></div>)}<button type="button" className="studio-add" onClick={() => patch({ options: [...draft.options, ""] })}><StudioIcon name="plus" />Agregar opción</button></fieldset> : <ActivityConfigEditor type={draft.type} config={draft.config as ExerciseConfig} order={draft.options} onConfigChange={(config) => patch({ config })} onOrderChange={(options) => patch({ options })} />}
    <details className="studio-details"><summary>Explicación de la respuesta <span>Opcional</span></summary><div className="pt-4"><Field label="Explicación"><textarea rows={3} className="field" value={draft.explanation} onChange={(e) => patch({ explanation: e.target.value })} /></Field></div></details>
  </div>;
}
