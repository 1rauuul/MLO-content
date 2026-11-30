"use client";

import { useActionState, useCallback, useEffect, useState } from "react";
import { createLesson, type ActionResult } from "@/lib/actions/content";
import type { ContentBlock } from "@/lib/content";
import { BlockEditor } from "../cursos/[id]/lecciones/[lessonId]/block-editor";
import { Field } from "../cursos/[id]/lecciones/[lessonId]/fields";
import type { LessonDraft } from "./mlo-preview";
import { ReferencesEditor } from "../references-editor";
import type { BibliographyEntry } from "@/lib/content/bibliography";
import { ContentTypeIcon } from "./content-icons";
import { EditorSections, PublicationSummary, SectionHeading, StudioFooter, useEditorSection } from "./editor-shell";

export function StudioLessonForm({ courseId, topicId, classIds, destination, onDraftChange, onSaved, onDirtyChange, onPendingChange }: {
  courseId: string; topicId: string; classIds: string[]; destination: string; onDraftChange: (draft: LessonDraft) => void; onSaved: (warning?: string) => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void;
}) {
  const [references, setReferences] = useState<BibliographyEntry[]>([]);
  const [draft, setDraft] = useState<LessonDraft>({ title: "", blocks: [] });
  const [section, setSection] = useEditorSection("content");
  const [state, action, pending] = useActionState<ActionResult, FormData>(createLesson, {});
  useEffect(() => onDraftChange(draft), [draft, onDraftChange]);
  useEffect(() => onDirtyChange(Boolean(draft.title.trim() || draft.blocks.length || references.some((entry) => entry.text.trim()))), [draft, references, onDirtyChange]);
  useEffect(() => onPendingChange(pending), [pending, onPendingChange]);
  useEffect(() => { if (state.ok) onSaved(state.warning); }, [state, onSaved]);
  const setBlocks = useCallback((blocks: ContentBlock[]) => setDraft((current) => ({ ...current, blocks })), []);
  return <form action={action} noValidate>
    <input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="topicId" value={topicId} />{classIds.map((id) => <input key={id} type="hidden" name="classIds" value={id} />)}
    <div className="studio-editor-top"><span className="studio-type-icon studio-type-lesson"><ContentTypeIcon type="lesson" /></span><div><h2>Lectura y contenido</h2><p>Texto, listas, tablas y recursos</p></div><div className="studio-editor-actions"><button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => setSection("references")}>Referencias</button></div></div>
    <fieldset disabled={pending} className="min-w-0"><EditorSections section={section} onSectionChange={setSection} sections={[
      { id: "content", label: "Contenido", content: <><SectionHeading title="Prepara la lección">Escribe el contenido y revisa cómo lo leerá el alumno en MLO.</SectionHeading><div className="space-y-6"><Field label="Título de la lección" required><input name="title" className="field" value={draft.title} onChange={(e) => setDraft((current) => ({ ...current, title: e.target.value }))} placeholder="El tema que aprenderá el alumno" /></Field><div className="studio-lesson-blocks"><h3 className="studio-field-heading mb-3">Contenido de la lección</h3><BlockEditor initial={[]} label="Contenido de la lección" allowMedia compact onChange={setBlocks} /></div></div></> },
      { id: "review", label: "Revisión", content: <><SectionHeading title="Revisa la lectura">Comprueba el título, la estructura y los recursos en la vista previa.</SectionHeading><dl className="studio-review-list"><div><dt>Título</dt><dd>{draft.title || "Todavía no has escrito el título."}</dd></div><div><dt>Contenido</dt><dd>{draft.blocks.length} bloques de contenido</dd></div><div><dt>Recursos</dt><dd>{draft.blocks.filter((b) => b.type === "image").length} imágenes · {draft.blocks.filter((b) => b.type === "video").length} videos</dd></div></dl><p className="hint mt-5">Las imágenes se pueden consultar sin conexión. Los videos requieren conexión.</p><button type="button" className="studio-text-button mt-5" onClick={() => setSection("content")}>Volver al contenido</button></> },
      { id: "references", label: "Referencias", content: <><SectionHeading title="Referencias bibliográficas">Añade las fuentes que sustentan este contenido.</SectionHeading><ReferencesEditor entries={references} onChange={setReferences} collapsible={false} /></> },
      { id: "publication", label: "Publicación", content: <PublicationSummary destination={destination} /> },
    ]} /></fieldset>
    {state.error && <p className="studio-form-error" role="alert">{state.error}</p>}
    <StudioFooter pending={pending} label="Guardar lección" destination={destination} onReview={() => setSection("publication")} status={draft.title || draft.blocks.length || references.some((entry) => entry.text.trim()) ? "Cambios sin guardar" : "Sin publicar"} />
  </form>;
}
