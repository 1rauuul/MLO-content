"use client";

import { useActionState, useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { createCompleteEvaluation, loadStudioResources, saveBankQuestion, type BankResult } from "@/lib/actions/question-bank";
import type { QuestionInput } from "@/lib/content/evaluation-builder";
import { EVALUATION_EXERCISE_COUNT, EVALUATION_QUESTION_COUNT } from "@/lib/content/evaluation-policy";
import { parseQuestionInput } from "@/lib/content/validate";
import type { StudioResources } from "@/lib/studio";
import { Field } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { ContentTypeIcon } from "./content-icons";
import { EditorSections, PublicationSummary, SectionHeading, StudioFooter, StudioIcon, useEditorSection } from "./editor-shell";
import { emptyQuestion, QuestionFields, QUESTION_LABELS, type QuestionDraft } from "./question-fields";
import type { EvaluationDraft } from "./mlo-preview";

type Scope = { courseId: string; topicId: string; classIds: string[]; destination: string };
type FormProps = Scope & { resources: StudioResources; loading: boolean; active: boolean; onSaved: () => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void; onDraftChange: (draft: EvaluationDraft) => void };

function ScopeFields({ courseId, topicId, classIds }: Scope) {
  return <><input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="topicId" value={topicId} />{classIds.map((id) => <input key={id} type="hidden" name="classIds" value={id} />)}</>;
}

function BankQuestionForm(props: FormProps) {
  const { active, onDirtyChange, onDraftChange, onPendingChange, onSaved } = props;
  const [draft, setDraft] = useState(emptyQuestion);
  const [section, setSection] = useEditorSection("question");
  const [state, action, pending] = useActionState<BankResult, FormData>(saveBankQuestion, {});
  const [error, setError] = useState<string | null>(null);
  const dirty = Boolean(draft.prompt || draft.options.some(Boolean) || draft.explanation || JSON.stringify(draft.config) !== JSON.stringify(emptyQuestion(draft.type).config));
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => { if (active) onDraftChange({ title: "Banco de preguntas", description: "Pregunta reutilizable del subtema", mode: "bank", question: draft, questions: [], exercises: [] }); }, [draft, active, onDraftChange]);
  useEffect(() => { if (active) onPendingChange(pending); }, [pending, active, onPendingChange]);
  useEffect(() => { if (state.ok) onSaved(); }, [state.ok, onSaved]);
  return <form action={action} noValidate onSubmit={(event) => { const result = parseQuestionInput(draft, { normalize: true, strict: true }); if ("error" in result) { event.preventDefault(); setError(result.error); setSection("question"); } }}><ScopeFields {...props} /><input type="hidden" name="data" value={JSON.stringify(draft)} /><div className="studio-editor-top"><span className="studio-type-icon studio-type-evaluation"><ContentTypeIcon type="evaluation" /></span><div><h2>Agregar al banco</h2><p>Guarda preguntas sin crear una evaluación</p></div></div><fieldset disabled={pending} className="min-w-0"><EditorSections section={section} onSectionChange={setSection} sections={[
    { id: "question", label: "Nueva pregunta", content: <><SectionHeading title="Prepara una pregunta">Podrás reutilizarla al construir evaluaciones de este subtema.</SectionHeading><QuestionFields draft={draft} onChange={(value) => { setDraft(value); setError(null); }} /></> },
    { id: "bank", label: `Banco (${props.resources.questions.length})`, content: <><SectionHeading title="Preguntas disponibles">Incluye tus preguntas guardadas y las de las evaluaciones accesibles del subtema.</SectionHeading>{props.loading ? <p className="hint" role="status">Cargando preguntas…</p> : props.resources.questions.length === 0 ? <p className="studio-empty">Todavía no hay preguntas. Guarda la primera desde Nueva pregunta.</p> : <ul className="studio-bank-list">{props.resources.questions.map((q) => <li key={q.id}><span className="badge badge-neutral">{QUESTION_LABELS[q.type]}</span><p>{q.prompt}</p><small>{q.source === "bank" ? "En tu banco" : "De una evaluación"}</small><button type="button" className="studio-text-button" onClick={() => onDraftChange({ title: "Banco de preguntas", description: "", mode: "bank", question: q, questions: [], exercises: [] })}>Vista previa</button></li>)}</ul>}</> },
    { id: "destination", label: "Destino", content: <><SectionHeading title="Banco del subtema">Esta pregunta se guarda para reutilizarla. No crea una evaluación ni se publica por separado.</SectionHeading><div className="studio-review"><h3>Subtema</h3><p>{props.destination}</p><p className="hint mt-3">Tus preguntas estarán disponibles cuando prepares otra evaluación del mismo subtema.</p></div></> },
  ]} /></fieldset>{(error || state.error) && <p className="studio-form-error" role="alert">{error || state.error}</p>}<StudioFooter pending={pending} label="Guardar pregunta en el banco" destination={props.destination} onReview={() => setSection("destination")} status="Solo banco · No se publica" /></form>;
}

function CompleteEvaluationForm(props: FormProps) {
  const { active, onDirtyChange, onDraftChange, onPendingChange, onSaved } = props;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [exerciseIds, setExerciseIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionInput[]>([]);
  const [question, setQuestion] = useState<QuestionDraft>(emptyQuestion);
  const [adding, setAdding] = useState(false);
  const [saveToBank, setSaveToBank] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useEditorSection("details");
  const [state, action, pending] = useActionState<BankResult, FormData>(createCompleteEvaluation, {});
  const selectedQuestions = useMemo(() => [...questionIds.flatMap((id) => { const found = props.resources.questions.find((q) => q.id === id || q.sourceIds?.includes(id)); return found ? [found] : []; }), ...questions], [questionIds, questions, props.resources.questions]);
  const selectedExercises = useMemo(() => props.resources.exercises.filter((x) => exerciseIds.some((id) => x.id === id || x.sourceIds?.includes(id))), [exerciseIds, props.resources.exercises]);
  const unfinishedQuestion = Boolean(question.prompt || question.options.some(Boolean) || question.explanation || JSON.stringify(question.config) !== JSON.stringify(emptyQuestion(question.type).config));
  const dirty = Boolean(title || description || questionIds.length || questions.length || exerciseIds.length || unfinishedQuestion);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => { if (active) onDraftChange({ title, description, questions: selectedQuestions, exercises: selectedExercises, question: adding ? question : null, mode: "evaluation" }); }, [title, description, selectedQuestions, selectedExercises, adding, question, active, onDraftChange]);
  useEffect(() => { if (active) onPendingChange(pending); }, [pending, active, onPendingChange]);
  useEffect(() => { if (state.ok) onSaved(); }, [state.ok, onSaved]);
  const questionCount = questionIds.length + questions.length;
  const questionsFull = questionCount >= EVALUATION_QUESTION_COUNT;
  const exercisesFull = exerciseIds.length >= EVALUATION_EXERCISE_COUNT;
  const ready = questionCount === EVALUATION_QUESTION_COUNT && exerciseIds.length === EVALUATION_EXERCISE_COUNT && title.trim().length >= 3;
  const addQuestion = () => { if (questionsFull) { setError(`La evaluación solo admite ${EVALUATION_QUESTION_COUNT} preguntas.`); return; } const parsed = parseQuestionInput(question, { normalize: true, strict: true }); if ("error" in parsed) { setError(parsed.error); return; } setQuestions((current) => [...current, parsed.value]); setQuestion(emptyQuestion()); setAdding(false); setError(null); };
  return <form action={action} noValidate onSubmit={(event) => { if (unfinishedQuestion) { event.preventDefault(); setError("Agrega la pregunta que estás editando a la evaluación antes de guardar."); setSection("questions"); setAdding(true); } }}><ScopeFields {...props} /><input type="hidden" name="data" value={JSON.stringify({ title, description, questionIds, questions, exerciseIds, saveToBank })} /><div className="studio-editor-top"><span className="studio-type-icon studio-type-evaluation"><ContentTypeIcon type="evaluation" /></span><div><h2>Construir evaluación</h2><p>Preguntas, ejercicios y revisión en el mismo editor</p></div></div><fieldset disabled={pending} className="min-w-0"><EditorSections section={section} onSectionChange={setSection} sections={[
    { id: "details", label: "Datos generales", content: <><SectionHeading title="Define la evaluación">Selecciona exactamente 10 preguntas y 5 ejercicios del contenido que prepares.</SectionHeading><div className="space-y-5"><Field label="Título de la evaluación" required><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="El aprendizaje que vas a evaluar" /></Field><Field label="Descripción" hint="Opcional; se muestra antes de comenzar."><textarea rows={4} className="field" value={description} onChange={(e) => setDescription(e.target.value)} /></Field><div className="studio-composition"><span><strong>{questionCount}</strong> preguntas seleccionadas <small>Máximo 10</small></span><span><strong>{exerciseIds.length}</strong> ejercicios seleccionados <small>Máximo 5</small></span></div><button type="button" className="studio-text-button" onClick={() => setSection("questions")}>Seleccionar o crear preguntas <StudioIcon name="arrow" /></button></div></> },
    { id: "questions", label: `Preguntas (${questionCount})`, content: <><SectionHeading title="Elige o crea las preguntas">Selecciona exactamente 10. Puedes combinar preguntas del banco con preguntas nuevas.</SectionHeading><div className="flex flex-wrap items-center justify-between gap-3 mb-4"><span className="studio-selection-count">{questionCount} de 10 seleccionadas</span><button type="button" className="btn btn-secondary btn-sm" disabled={questionsFull && !adding} onClick={() => setAdding((value) => !value)}><StudioIcon name="plus" />{adding ? "Ocultar editor" : "Crear pregunta"}</button></div>{adding && <div className="studio-inline-question"><QuestionFields draft={question} onChange={(value) => { setQuestion(value); setError(null); }} /><button type="button" className="btn btn-primary btn-sm mt-5" disabled={questionsFull} onClick={addQuestion}>Agregar a la evaluación</button></div>}{questions.length > 0 && <div className="mb-5"><h3 className="studio-field-heading mb-3">Preguntas nuevas ({questions.length})</h3><ul className="studio-bank-list">{questions.map((q, i) => <li key={i}><span className="badge badge-neutral">{QUESTION_LABELS[q.type]}</span><p>{q.prompt}</p><button type="button" className="studio-icon-button" aria-label={`Quitar pregunta nueva ${i + 1}`} onClick={() => setQuestions((current) => current.filter((_, n) => n !== i))}><StudioIcon name="close" /></button></li>)}</ul><label className="studio-check-option mt-4"><input type="checkbox" checked={saveToBank} onChange={(e) => setSaveToBank(e.target.checked)} /><span>Guardar también las nuevas preguntas en el banco</span></label></div>}<Field label="Buscar en el banco"><input type="search" className="field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Busca por el enunciado" /></Field>{props.loading ? <p className="hint mt-4" role="status">Cargando banco…</p> : props.resources.questions.length === 0 ? <p className="studio-empty">Todavía no hay preguntas disponibles. Crea preguntas aquí o agrégalas primero al banco.</p> : <div className="studio-selection-list mt-4">{props.resources.questions.filter((q) => q.prompt.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map((q) => <label key={q.id} className="studio-select-row"><input type="checkbox" checked={questionIds.some((id) => q.id === id || q.sourceIds?.includes(id))} disabled={!questionIds.some((id) => q.id === id || q.sourceIds?.includes(id)) && questionsFull} onChange={(e) => { const checked = e.target.checked; if (checked && questionsFull) return; setQuestionIds((ids) => [...ids.filter((id) => id !== q.id && !q.sourceIds?.includes(id)), ...(checked ? [q.id] : [])]); }} /><span><strong>{q.prompt}</strong><small>{QUESTION_LABELS[q.type]} · {q.source === "bank" ? "Tu banco" : "De una evaluación"}</small></span></label>)}</div>}</> },
    { id: "exercises", label: `Ejercicios (${exerciseIds.length})`, content: <><SectionHeading title="Selecciona los ejercicios">Elige exactamente 5 actividades del subtema. MLO las usará todas en cada intento.</SectionHeading><p className="studio-selection-count mb-4">{exerciseIds.length} de 5 seleccionados</p>{props.loading ? <p className="hint" role="status">Cargando ejercicios…</p> : props.resources.exercises.length === 0 ? <p className="studio-empty">Este subtema todavía no tiene ejercicios. Puedes crearlos en la pestaña Ejercicio y volver; tu evaluación se conservará.</p> : <div className="studio-selection-list">{props.resources.exercises.map((x) => <label key={x.id} className="studio-select-row"><input type="checkbox" checked={exerciseIds.some((id) => x.id === id || x.sourceIds?.includes(id))} disabled={!exerciseIds.some((id) => x.id === id || x.sourceIds?.includes(id)) && exercisesFull} onChange={(e) => { const checked = e.target.checked; if (checked && exercisesFull) return; setExerciseIds((ids) => [...ids.filter((id) => id !== x.id && !x.sourceIds?.includes(id)), ...(checked ? [x.id] : [])]); }} /><span><strong>{x.prompt}</strong><small>{x.type in QUESTION_LABELS ? QUESTION_LABELS[x.type as keyof typeof QUESTION_LABELS] : x.type}</small></span></label>)}</div>}</> },
    { id: "publication", label: "Revisión y destino", content: <PublicationSummary destination={props.destination}><dl className="studio-review-list"><div><dt>Título</dt><dd>{title || "Pendiente"}</dd></div><div><dt>Preguntas</dt><dd>{questionCount} de 10 seleccionadas</dd></div><div><dt>Ejercicios</dt><dd>{exerciseIds.length} de 5 seleccionados</dd></div></dl><p className="hint mt-4">{ready ? "La evaluación está completa para guardar. Después podrás publicarla." : "Completa los datos, las preguntas y los ejercicios para guardar la evaluación completa."}</p></PublicationSummary> },
  ]} /></fieldset>{(error || state.error) && <p className="studio-form-error" role="alert">{error || state.error}</p>}<StudioFooter pending={pending} label="Guardar evaluación completa" destination={props.destination} onReview={() => setSection("publication")} status={ready ? "Lista para guardar · Sin publicar" : `${questionCount}/10 preguntas · ${exerciseIds.length}/5 ejercicios`} disabled={props.loading} /></form>;
}

export function EvaluationStudio(props: Scope & { active: boolean; onDraftChange: (draft: EvaluationDraft) => void; onSaved: () => void; onBankSaved: () => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void }) {
  const { active, onDirtyChange, onSaved, onBankSaved, onPendingChange, courseId, topicId } = props;
  const [mode, setMode] = useState<"evaluation" | "bank">("evaluation");
  const [resources, setResources] = useState<StudioResources>({ questions: [], exercises: [] });
  const [loading, startTransition] = useTransition();
  const [refresh, setRefresh] = useState(0);
  const [bankVersion, setBankVersion] = useState(0);
  const [completeVersion, setCompleteVersion] = useState(0);
  const [formPending, setFormPending] = useState(false);
  const [dirty, setDirty] = useState({ evaluation: false, bank: false });
  const classKey = JSON.stringify(props.classIds);
  useEffect(() => { if (!active) return; let current = true; const form = new FormData(); form.set("courseId", courseId); form.set("topicId", topicId); for (const id of JSON.parse(classKey) as string[]) form.append("classIds", id); startTransition(async () => { try { const data = await loadStudioResources(form); if (current) setResources(data); } catch { if (current) setResources({ questions: [], exercises: [], error: "No se pudo cargar el banco. Inténtalo de nuevo." }); } }); return () => { current = false; }; }, [active, courseId, topicId, classKey, refresh]);
  useEffect(() => onDirtyChange(dirty.evaluation || dirty.bank), [dirty, onDirtyChange]);
  const bankDirty = useCallback((value: boolean) => setDirty((d) => ({ ...d, bank: value })), []);
  const evaluationDirty = useCallback((value: boolean) => setDirty((d) => ({ ...d, evaluation: value })), []);
  const bankSaved = useCallback(() => { setBankVersion((v) => v + 1); setRefresh((v) => v + 1); onBankSaved(); }, [onBankSaved]);
  const completeSaved = useCallback(() => { setCompleteVersion((v) => v + 1); setRefresh((v) => v + 1); onSaved(); }, [onSaved]);
  const pendingChanged = useCallback((pending: boolean) => { setFormPending(pending); onPendingChange(pending); }, [onPendingChange]);
  return <><div className="studio-evaluation-modes" aria-label="Qué quieres preparar"><button type="button" aria-pressed={mode === "evaluation"} onClick={() => setMode("evaluation")} disabled={loading || formPending}>Construir evaluación completa</button><button type="button" aria-pressed={mode === "bank"} onClick={() => setMode("bank")} disabled={loading || formPending}>Solo agregar preguntas al banco</button></div>{resources.error && <div className="studio-resource-error" role="alert"><p>{resources.error}</p><button type="button" className="studio-text-button" onClick={() => setRefresh((v) => v + 1)} disabled={loading}>Volver a cargar</button></div>}<div hidden={mode !== "evaluation"}><CompleteEvaluationForm key={completeVersion} {...props} onPendingChange={pendingChanged} onSaved={completeSaved} active={active && mode === "evaluation"} resources={resources} loading={loading} onDirtyChange={evaluationDirty} /></div><div hidden={mode !== "bank"}><BankQuestionForm key={bankVersion} {...props} onPendingChange={pendingChanged} active={active && mode === "bank"} resources={resources} loading={loading} onDirtyChange={bankDirty} onSaved={bankSaved} /></div></>;
}
