"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createTopic, type ActionResult } from "@/lib/actions/content";
import { createClassContent, publishClasses, type PublishClassResult } from "@/lib/actions/classes";
import { ResultDialog } from "@/app/(panel)/result-dialog";
import type { StudioContentType, StudioGroup, StudioUnit } from "@/lib/studio";
import { Field } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { CreateUnitForm } from "../cursos/[id]/unit-form";
import { ContentTypeIcon } from "./content-icons";
import { StudioIcon } from "./editor-shell";
import { EvaluationStudio } from "./evaluation-studio";
import { MloTopicPreview, type EvaluationDraft, type LessonDraft } from "./mlo-preview";
import { StudioActivityForm, type StudioActivityDraft } from "./studio-activity-form";
import { StudioLessonForm } from "./studio-lesson-form";
import type { ExamplePreviewFocus } from "../example-player-preview";

const TYPES: { type: StudioContentType; label: string; title: string; note: string }[] = [
  { type: "lesson", label: "Lección", title: "Crear lección", note: "Prepara una lectura con texto, listas, tablas y recursos." },
  { type: "example", label: "Ejemplo", title: "Crear ejemplo", note: "Convierte una actividad en una explicación que el alumno pueda seguir." },
  { type: "exercise", label: "Ejercicio", title: "Crear ejercicio", note: "Prepara una actividad que el alumno pueda resolver por su cuenta." },
  { type: "evaluation", label: "Evaluación", title: "Evaluaciones y banco de preguntas", note: "Construye una evaluación completa o agrega preguntas para reutilizarlas después." },
];
const EMPTY_EVALUATION: EvaluationDraft = { title: "", description: "", questions: [], exercises: [] };

function StudioTopicForm({
  courseId,
  units,
  onCreated,
}: {
  courseId: string;
  units: StudioUnit[];
  onCreated: () => void;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(createTopic, {});
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");

  useEffect(() => {
    if (state.ok) onCreated();
  }, [state, onCreated]);

  return (
    <form action={action} className="grid gap-3 rounded-xl border border-line bg-surface-soft/50 p-4 sm:grid-cols-2">
      <input type="hidden" name="courseId" value={courseId} />
      <Field label="Unidad">
        <select
          name="unitId"
          className="field"
          value={unitId}
          onChange={(event) => setUnitId(event.target.value)}
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.number}. {unit.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Título del subtema" required>
        <input name="title" required className="field" placeholder="Ej. Fundamentos" />
      </Field>
      <Field label="Resumen">
        <input name="summary" className="field" placeholder="Opcional" />
      </Field>
      <div className="flex items-end">
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || units.length === 0}>
          {pending ? "Creando…" : "Crear subtema"}
        </button>
      </div>
      {state.error && (
        <p className="form-error sm:col-span-2" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function ContentStudio({ groups, initialGroupId, initialTopicId }: { groups: StudioGroup[]; initialGroupId?: string; initialTopicId?: string }) {
  const router = useRouter();
  const courses = useMemo(() => [...new Map(groups.filter((g) => g.sourceCourseId).map((g) => [g.sourceCourseId!, { id: g.sourceCourseId!, title: g.courseTitle ?? g.name }])).values()], [groups]);
  const firstGroup = groups.find((g) => g.id === initialGroupId) ?? groups.find((g) => g.topics.length) ?? groups[0];
  const firstTopic = firstGroup?.topics.find((t) => t.id === initialTopicId) ?? firstGroup?.topics[0];
  const [courseId, setCourseId] = useState(firstGroup?.sourceCourseId ?? courses[0]?.id ?? "");
  const [groupIds, setGroupIds] = useState(firstGroup ? [firstGroup.id] : []);
  const [unitId, setUnitId] = useState(firstTopic?.unitId ?? firstGroup?.units[0]?.id ?? "");
  const [topicId, setTopicId] = useState(firstTopic?.id ?? "");
  const [type, setType] = useState<StudioContentType>("lesson");
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [previewMode, setPreviewMode] = useState<"activity" | "solution">("activity");
  const [exampleFocus, setExampleFocus] = useState<ExamplePreviewFocus>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | undefined>();
  const [unpublishedGroups, setUnpublishedGroups] = useState<string[]>([]);
  const [pendingPublish, setPendingPublish] = useState<string[] | null>(null);
  const [versions, setVersions] = useState({ lesson: 0, example: 0, exercise: 0 });
  const [dirty, setDirty] = useState({ lesson: false, example: false, exercise: false, evaluation: false });
  const [lessonDraft, setLessonDraft] = useState<LessonDraft>({ title: "", blocks: [] });
  const [exampleDraft, setExampleDraft] = useState<StudioActivityDraft | null>(null);
  const [exerciseDraft, setExerciseDraft] = useState<StudioActivityDraft | null>(null);
  const [evaluationDraft, setEvaluationDraft] = useState(EMPTY_EVALUATION);
  const courseGroups = groups.filter((g) => g.sourceCourseId === courseId);
  const selectedGroups = courseGroups.filter((g) => groupIds.includes(g.id));
  const selectedGroup = selectedGroups[0] ?? courseGroups[0];
  const topics = selectedGroup?.topics ?? [];
  const units = selectedGroup?.units ?? [];
  const activeUnitId = units.some((unit) => unit.id === unitId) ? unitId : units[0]?.id ?? "";
  const unitTopics = topics.filter((t) => t.unitId === activeUnitId);
  const topic = unitTopics.find((t) => t.id === topicId) ?? unitTopics[0];
  const targetIds = selectedGroups.map((g) => g.id);
  const targetRef = useRef(targetIds);
  useEffect(() => { targetRef.current = targetIds; }, [targetIds]);
  const hasUnsaved = Object.values(dirty).some(Boolean);
  useEffect(() => { if (!hasUnsaved) return; const prevent = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; }; window.addEventListener("beforeunload", prevent); return () => window.removeEventListener("beforeunload", prevent); }, [hasUnsaved]);
  const dirtyCallbacks = useMemo(() => Object.fromEntries(TYPES.map(({ type }) => [type, (value: boolean) => { if (value) setNotice(null); setDirty((current) => current[type] === value ? current : { ...current, [type]: value }); }])) as Record<StudioContentType, (value: boolean) => void>, []);
  const saved = useCallback((kind: StudioContentType, warning?: string) => {
    setSaveWarning(warning);
    setUnpublishedGroups((current) => [...new Set([...current, ...targetRef.current])]);
    setNotice(`${TYPES.find((t) => t.type === kind)?.label} guardad${kind === "example" || kind === "exercise" ? "o" : "a"}. Revisa y publica los cambios para tus alumnos.`);
    if (kind !== "evaluation") setVersions((current) => ({ ...current, [kind]: current[kind] + 1 }));
    setDirty((current) => ({ ...current, [kind]: false }));
    if (targetRef.current.length) setPendingPublish(targetRef.current);
    router.refresh();
  }, [router]);
  const savedCallbacks = useMemo(() => Object.fromEntries(TYPES.map(({ type }) => [type, (warning?: string) => saved(type, warning)])) as Record<StudioContentType, (warning?: string) => void>, [saved]);
  const bankSaved = useCallback(() => { setNotice("Pregunta guardada en el banco. Ya puedes reutilizarla en una evaluación."); router.refresh(); }, [router]);
  const structureCreated = useCallback(() => {
    setTopicId("");
    router.refresh();
  }, [router]);
  const sectionChanged = useCallback((section: string) => setPreviewMode(section === "steps" || section === "closing" ? "solution" : "activity"), []);
  const changeDestination = (change: () => void) => {
    if (hasUnsaved && !window.confirm("Cambiar el curso, la unidad o el subtema descartará los borradores de este destino. ¿Continuar?")) return;
    setDirty({ lesson: false, example: false, exercise: false, evaluation: false });
    setNotice(null); change();
  };
  const current = TYPES.find((t) => t.type === type)!;
  const courseTitle = courses.find((c) => c.id === courseId)?.title ?? "Sin curso";
  const destination = `${selectedGroups.map((g) => g.name).join(", ") || "Sin grupos"} · ${topic?.title ?? "Sin subtema"}`;
  const canCreate = selectedGroups.length > 0 && selectedGroups.every((g) => g.courseId) && Boolean(topic);
  const contextKey = `${courseId}-${topic?.id ?? "none"}`;
  const preview = <MloTopicPreview key={`${type}-${previewVersion}`} type={type} mode={previewMode} lessonDraft={lessonDraft} exampleDraft={exampleDraft} exerciseDraft={exerciseDraft} evaluationDraft={evaluationDraft} exampleFocus={exampleFocus} />;
  return <>
    <div className="studio-context"><div><Link href={courseId ? `/cursos/${courseId}` : "/grupos"}>{courseTitle}</Link><span>/</span><span>{units.find((u) => u.id === activeUnitId)?.title ?? "Sin unidad"}</span><span>/</span><strong>{topic?.title ?? "Selecciona un subtema"}</strong><small>{selectedGroups.length} {selectedGroups.length === 1 ? "grupo" : "grupos"}</small></div><button type="button" className="studio-text-button" aria-expanded={destinationOpen} aria-controls="studio-destination" onClick={() => setDestinationOpen((v) => !v)} disabled={saving}>{destinationOpen ? "Cerrar destino" : "Cambiar destino"}</button></div>
    <div id="studio-destination" hidden={!destinationOpen} className="studio-destination-panel"><fieldset disabled={saving} className="grid gap-5 lg:grid-cols-2"><Field label="Curso"><select className="field" value={courseId} onChange={(e) => changeDestination(() => { const course = e.target.value; const group = groups.find((g) => g.sourceCourseId === course); setCourseId(course); setGroupIds(group ? [group.id] : []); setUnitId(group?.units[0]?.id ?? ""); setTopicId(group?.topics[0]?.id ?? ""); })}>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field><div><p className="field-label">Grupos</p><div className="studio-group-options">{courseGroups.map((group) => <label key={group.id}><input type="checkbox" checked={groupIds.includes(group.id)} onChange={() => setGroupIds((ids) => ids.includes(group.id) ? ids.filter((id) => id !== group.id) : [...ids, group.id])} />{group.name}</label>)}</div></div><Field label="Unidad"><select className="field" value={activeUnitId} onChange={(e) => changeDestination(() => { setUnitId(e.target.value); setTopicId(topics.find((t) => t.unitId === e.target.value)?.id ?? ""); })}>{units.map((u) => <option key={u.id} value={u.id}>{u.number}. {u.title}</option>)}</select></Field><Field label="Subtema"><select className="field" value={topic?.id ?? ""} onChange={(e) => changeDestination(() => setTopicId(e.target.value))}>{unitTopics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field></fieldset></div>
    <header className="studio-page-heading"><div><h1>{current.title}</h1><p>{current.note}</p></div>{dirty[type] && <span className="studio-unsaved">Cambios sin guardar</span>}</header>
    <nav className="studio-content-tabs" aria-label="Tipo de contenido">{TYPES.map((item) => <button type="button" key={item.type} aria-pressed={type === item.type} disabled={saving} className={type === item.type ? "is-active" : ""} onClick={() => { setType(item.type); setPreviewMode("activity"); setExampleFocus(null); setNotice(null); }}><ContentTypeIcon type={item.type} className="size-4" />{item.label}{dirty[item.type] && <span className="studio-draft-dot" aria-label="Borrador con cambios" />}</button>)}</nav>
    {unpublishedGroups.length > 0 && <div className="bibliography-publish-notice" role="status"><div><strong>Publica el grupo para actualizar MLO</strong><p>Hay cambios guardados pendientes de publicar en {unpublishedGroups.map((id) => groups.find((group) => group.id === id)?.name ?? "un grupo").join(", ")}.</p></div><button type="button" className="btn btn-secondary btn-sm" onClick={() => setPendingPublish(unpublishedGroups)}>Revisar publicación</button></div>}
    {notice && <p className="studio-notice" role="status">{notice}</p>}
    <div className="studio-workspace"><div className="studio-editor">
      {!groups.length ? <p className="studio-empty">Primero <Link className="link" href="/grupos">crea un grupo</Link> para preparar contenido.</p> : !selectedGroups.length ? <p className="studio-empty">Selecciona al menos un grupo en <button className="studio-text-button" onClick={() => setDestinationOpen(true)}>Cambiar destino</button>.</p> : selectedGroups.some((g) => !g.courseId) ? <div className="studio-empty"><p>Prepara el curso de contenido de los grupos seleccionados para continuar.</p>{selectedGroups.filter((g) => !g.courseId).map((g) => <form key={g.id} action={createClassContent} className="mt-3"><input type="hidden" name="classId" value={g.id} /><button className="btn btn-primary btn-sm">Preparar contenido de {g.name}</button></form>)}</div> : !topic ? <div className="studio-empty"><p>Este curso necesita una unidad y un subtema.</p>{selectedGroup?.canEditStructure && selectedGroup.sourceCourseId ? <div className="mt-4 space-y-4"><CreateUnitForm courseId={selectedGroup.sourceCourseId} onCreated={structureCreated} />{units.length > 0 && <StudioTopicForm courseId={selectedGroup.sourceCourseId} units={units} onCreated={structureCreated} />}<p className="hint">La estructura se guarda en el curso compartido. Guarda y publica el curso para que MLO la reciba.</p></div> : <Link className="link" href={`/cursos/${courseId}?vista=estructura`}>Ver estructura del curso</Link>}</div> : null}
      {/* Mantener montados los cuatro editores conserva los borradores al explorar otros tipos. */}
      {selectedGroup?.courseId && topic && <div key={contextKey} hidden={!canCreate}>
        <div hidden={type !== "lesson"}><StudioLessonForm key={versions.lesson} courseId={selectedGroup.courseId} topicId={topic.id} classIds={targetIds} destination={destination} onDraftChange={setLessonDraft} onSaved={savedCallbacks.lesson} onDirtyChange={dirtyCallbacks.lesson} onPendingChange={setSaving} /></div>
        <div hidden={type !== "example"}><StudioActivityForm key={versions.example} kind="example" courseId={selectedGroup.courseId} topicId={topic.id} classIds={targetIds} destination={destination} onDraftChange={setExampleDraft} onSaved={savedCallbacks.example} onDirtyChange={dirtyCallbacks.example} onPendingChange={setSaving} onSectionChange={sectionChanged} onFocusField={setExampleFocus} /></div>
        <div hidden={type !== "exercise"}><StudioActivityForm key={versions.exercise} kind="exercise" courseId={selectedGroup.courseId} topicId={topic.id} classIds={targetIds} destination={destination} onDraftChange={setExerciseDraft} onSaved={savedCallbacks.exercise} onDirtyChange={dirtyCallbacks.exercise} onPendingChange={setSaving} onSectionChange={sectionChanged} /></div>
        <div hidden={type !== "evaluation"}><EvaluationStudio active={type === "evaluation" && canCreate} courseId={selectedGroup.courseId} topicId={topic.id} classIds={targetIds} destination={destination} onDraftChange={setEvaluationDraft} onSaved={savedCallbacks.evaluation} onBankSaved={bankSaved} onDirtyChange={dirtyCallbacks.evaluation} onPendingChange={setSaving} /></div>
      </div>}
    </div><aside className="studio-preview-aside"><div className="studio-preview-heading"><div><h2>Vista previa en MLO</h2><p>Revisa el contenido mientras lo preparas.</p></div><button type="button" className="studio-text-button" onClick={() => setExpanded(true)}><StudioIcon name="expand" />Ampliar</button></div><div className="studio-preview-surface"><div className="studio-preview-toolbar">{type === "exercise" ? <div className="studio-preview-switch"><button type="button" aria-pressed={previewMode === "activity"} onClick={() => setPreviewMode("activity")}>Actividad</button><button type="button" aria-pressed={previewMode === "solution"} onClick={() => setPreviewMode("solution")}>Solución</button></div> : <span>{type === "example" ? "Fases del ejemplo" : type === "lesson" ? "Lectura del alumno" : "Preguntas y composición"}</span>}<button type="button" onClick={() => setPreviewVersion((v) => v + 1)}><StudioIcon name="reset" />Reiniciar</button></div>{preview}</div><p className="studio-preview-note">{type === "evaluation" ? "La vista previa usa las preguntas que estás preparando." : "Prueba el contenido antes de guardarlo."}</p></aside></div>
    <ResultDialog open={expanded} wide title="Vista previa en MLO" onClose={() => setExpanded(false)}><div className="studio-preview-surface studio-preview-expanded">{preview}</div></ResultDialog>
    {pendingPublish && <PublishPendingDialog classIds={pendingPublish} warning={saveWarning} onClose={() => setPendingPublish(null)} onPublished={() => { setUnpublishedGroups((current) => current.filter((id) => !pendingPublish.includes(id))); setSaveWarning(undefined); setNotice("Contenido publicado en los grupos seleccionados."); }} />}
  </>;
}

function PublishPendingDialog({ classIds, warning, onClose, onPublished }: { classIds: string[]; warning?: string; onClose: () => void; onPublished: () => void }) {
  const [state, action, pending] = useActionState<PublishClassResult, FormData>(publishClasses, {});
  useEffect(() => { if (state.ok) { onPublished(); onClose(); } }, [state.ok, onPublished, onClose]);
  return <ResultDialog open title="Contenido guardado" centered onClose={() => { if (!pending) onClose(); }} footer={<form action={action} className="flex flex-wrap items-center justify-center gap-2">{classIds.map((id) => <input key={id} type="hidden" name="classId" value={id} />)}<button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Publicando…" : "Publicar"}</button><button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={onClose}>Publicar después</button></form>}>{warning && <p className="bibliography-warning mb-3" role="alert">{warning}</p>}<p>Los cambios se guardaron. Publícalos para que tus alumnos los vean.</p>{state.error && <p className="form-error mt-3" role="alert">{state.error}</p>}</ResultDialog>;
}
