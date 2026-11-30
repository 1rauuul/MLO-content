"use client";

import { useState } from "react";
import type { ContentBlock } from "@/lib/content";
import type { QuestionInput } from "@/lib/content/evaluation-builder";
import type { ExerciseConfig, ExerciseStep, ExerciseType } from "@/lib/content/model";
import type { StudioContentType, StudioExercise } from "@/lib/studio";
import { LessonReadingPreview, QuestionPreview } from "../cursos/[id]/lecciones/[lessonId]/preview";
import type { ExampleDraft } from "../cursos/[id]/lecciones/[lessonId]/example-form";
import type { ExerciseDraft } from "../cursos/[id]/lecciones/[lessonId]/exercise-form";
import { MloExerciseActivity } from "./mlo-activity";

export type LessonDraft = { title: string; blocks: ContentBlock[] };
export type EvaluationDraft = { title: string; description: string; questions: QuestionInput[]; exercises: StudioExercise[]; mode?: "bank" | "evaluation"; question?: QuestionInput | null };

function EmptyPreview({ children }: { children: React.ReactNode }) { return <div className="studio-preview-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8m-8 4h5" /></svg><h3>Tu contenido aparecerá aquí</h3><p>{children}</p></div>; }

function Solution({ type, config, order, steps, hints, explanation }: { type: ExerciseType; config: ExerciseConfig; order: string[]; steps?: ExerciseStep[]; hints?: string[]; explanation: string }) {
  return <div className="studio-solution">
    {type === "match" && <div className="studio-solved-pairs">{(config.pairs ?? []).map((pair, i) => <div key={i}><span>{pair.left || "Concepto"}</span><span>{pair.right || "Definición"}</span></div>)}</div>}
    {type === "fill" && <div className="space-y-4">{(config.sentences ?? []).map((sentence, i) => <p key={i}>{sentence.split(/(\{\{[^{}]+\}\})/g).map((part, j) => part.startsWith("{{") && part.endsWith("}}") ? <strong key={j} className="studio-solved-word">{part.slice(2, -2)}</strong> : part)}</p>)}</div>}
    {type === "order" && <ol className="studio-solved-order">{order.filter(Boolean).map((value, i) => <li key={i}><span>{i + 1}</span>{value}</li>)}</ol>}
    {type === "crossword" && <dl className="studio-solved-crossword">{(config.crossword?.entries ?? []).filter((e) => e.word).map((entry, i) => <div key={i}><dt>{entry.word}</dt><dd>{entry.clue}</dd></div>)}</dl>}
    {steps && <div className="studio-solution-steps"><h3>Resolución guiada</h3>{steps.filter((s) => s.text || s.why).length ? <ol>{steps.filter((s) => s.text || s.why).map((step, i) => <li key={i}><span>{i + 1}</span><div><p>{step.text}</p>{step.why && <small>{step.why}</small>}</div></li>)}</ol> : <p className="studio-preview-hint">Agrega los pasos y su motivo desde Resolución guiada.</p>}</div>}
    {hints?.some(Boolean) && <div className="studio-solution-steps"><h3>Pistas</h3><ul>{hints.filter(Boolean).map((hint, i) => <li key={i}>{hint}</li>)}</ul></div>}
    {explanation && <div className="studio-solution-steps"><h3>Explicación final</h3><p>{explanation}</p></div>}
  </div>;
}

function EvaluationPreview({ draft }: { draft: EvaluationDraft }) {
  const [index, setIndex] = useState(0);
  const total = draft.questions.length + draft.exercises.length;
  const active = Math.min(index, Math.max(0, total - 1));
  const question = draft.question ?? draft.questions[active];
  const exercise = !draft.question && active >= draft.questions.length ? draft.exercises[active - draft.questions.length] : undefined;
  return <div className="space-y-5"><header className="studio-preview-title"><h2>{draft.title || "Título de la evaluación"}</h2>{draft.description && <p>{draft.description}</p>}</header>{draft.mode !== "bank" && <div className="studio-evaluation-preview-counts"><span>{draft.questions.length} preguntas</span><span>{draft.exercises.length} ejercicios</span></div>}{question?.prompt ? <QuestionPreview key={JSON.stringify(question)} {...question} /> : exercise ? <MloExerciseActivity key={exercise.id} type={exercise.type} prompt={exercise.prompt} instructions={exercise.instructions} correctOrder={exercise.correct_order} config={exercise.config} explanation={exercise.explanation} /> : <p className="studio-preview-hint">{draft.mode === "bank" ? "Escribe la pregunta y sus respuestas para revisarla aquí." : "Selecciona o crea preguntas y ejercicios para revisar los reactivos reales."}</p>}{!draft.question && total > 0 && <nav className="studio-preview-pager" aria-label="Reactivos de la vista previa"><button type="button" disabled={active === 0} onClick={() => setIndex(active - 1)}>Anterior</button><span>{active + 1} de {total}</span><button type="button" disabled={active >= total - 1} onClick={() => setIndex(active + 1)}>Siguiente</button></nav>}</div>;
}

export function MloTopicPreview({ type, mode = "activity", lessonDraft, exampleDraft, exerciseDraft, evaluationDraft }: { type: StudioContentType; mode?: "activity" | "solution"; lessonDraft: LessonDraft; exampleDraft: ExampleDraft | null; exerciseDraft: ExerciseDraft | null; evaluationDraft: EvaluationDraft }) {
  return <div className="studio-preview-content mlo-preview">
    {type === "lesson" && (lessonDraft.title || lessonDraft.blocks.length ? <LessonReadingPreview title={lessonDraft.title} eyebrow="" body="" codeSample="" contextTitle="" contextBody="" synthesis={[]} blocks={lessonDraft.blocks} errors={[]} /> : <EmptyPreview>Escribe el título y agrega texto o recursos a la lección.</EmptyPreview>)}
    {type === "example" && (exampleDraft && (exampleDraft.title || exampleDraft.prompt) ? mode === "solution" ? <><header className="studio-preview-title"><h2>{exampleDraft.title || "Título del ejemplo"}</h2><p>{exampleDraft.prompt}</p></header><Solution type={exampleDraft.type} config={exampleDraft.config} order={exampleDraft.correctOrder} steps={exampleDraft.steps} hints={exampleDraft.hints} explanation={exampleDraft.explanation} /></> : <MloExerciseActivity key={`${exampleDraft.type}-${JSON.stringify(exampleDraft.config)}-${exampleDraft.correctOrder.join("|")}`} type={exampleDraft.type} prompt={exampleDraft.title || exampleDraft.prompt} instructions={exampleDraft.title ? exampleDraft.prompt : ""} correctOrder={exampleDraft.correctOrder} config={exampleDraft.config} explanation={exampleDraft.explanation} /> : <EmptyPreview>Define la actividad o usa una muestra. Después agrega su resolución guiada.</EmptyPreview>)}
    {type === "exercise" && (exerciseDraft?.prompt ? mode === "solution" ? <><header className="studio-preview-title"><h2>{exerciseDraft.prompt}</h2>{exerciseDraft.instructions && <p>{exerciseDraft.instructions}</p>}</header><Solution type={exerciseDraft.type} config={exerciseDraft.config} order={exerciseDraft.correctOrder} steps={exerciseDraft.example?.steps} hints={exerciseDraft.example?.hints} explanation={exerciseDraft.explanation} /></> : <MloExerciseActivity key={`${exerciseDraft.type}-${JSON.stringify(exerciseDraft.config)}-${exerciseDraft.correctOrder.join("|")}`} type={exerciseDraft.type} prompt={exerciseDraft.prompt} instructions={exerciseDraft.instructions} correctOrder={exerciseDraft.correctOrder} config={exerciseDraft.config} explanation={exerciseDraft.explanation} /> : <EmptyPreview>Escribe la consigna y prepara las respuestas para probar el ejercicio.</EmptyPreview>)}
    {type === "evaluation" && <EvaluationPreview draft={evaluationDraft} />}
  </div>;
}
