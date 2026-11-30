"use client";

import { useId, useState, type ReactNode } from "react";

export function StudioIcon({ name, className = "size-4" }: { name: "plus" | "close" | "up" | "down" | "expand" | "reset" | "save" | "arrow"; className?: string }) {
  const paths = { plus: "M12 5v14M5 12h14", close: "m6 6 12 12M6 18 18 6", up: "m6 14 6-6 6 6", down: "m6 10 6 6 6-6", expand: "M14 3h7v7M21 3 12 12M10 4H4v16h16v-6", reset: "M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 3M4 16l2 3a8 8 0 0 0 13-3", save: "M5 3h12l4 4v14H3V3h2ZM7 3v6h10V3M7 21v-8h10v8", arrow: "M4 12h15m-5-5 5 5-5 5" };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d={paths[name]} /></svg>;
}

export type EditorSection = { id: string; label: string; content: ReactNode };

export function EditorSections({ sections, section, onSectionChange }: { sections: EditorSection[]; section: string; onSectionChange: (section: string) => void }) {
  const id = useId();
  return <div className="studio-editor-body">
    <nav className="studio-outline" aria-label="Secciones del editor" role="tablist" aria-orientation="vertical">
      {sections.map((item, index) => <button key={item.id} type="button" id={`${id}-tab-${item.id}`} role="tab" aria-selected={section === item.id} aria-controls={`${id}-panel-${item.id}`} tabIndex={section === item.id ? 0 : -1} className={section === item.id ? "is-active" : ""} onClick={() => onSectionChange(item.id)} onKeyDown={(event) => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? sections.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + sections.length) % sections.length;
        onSectionChange(sections[next].id);
        document.getElementById(`${id}-tab-${sections[next].id}`)?.focus();
      }}>{item.label}</button>)}
    </nav>
    <div className="min-w-0">{sections.map((item) => <section key={item.id} id={`${id}-panel-${item.id}`} role="tabpanel" aria-labelledby={`${id}-tab-${item.id}`} hidden={section !== item.id} tabIndex={0} className="studio-section">{item.content}</section>)}</div>
  </div>;
}

export function SectionHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="studio-section-heading"><h2>{title}</h2>{children && <p>{children}</p>}</div>;
}

export function StudioFooter({ pending, label, destination, onReview, status, disabled = false }: { pending: boolean; label: string; destination: string; onReview: () => void; status?: string; disabled?: boolean }) {
  return <div className="studio-savebar"><div className="studio-savebar-inner">
    <button type="button" className="studio-destination-summary" onClick={onReview}><span>{destination}</span><small>Revisar destino y publicación</small></button>
    <div className="flex items-center gap-3"><span className="studio-save-status" role="status">{status ?? "Sin publicar"}</span><button type="submit" disabled={pending || disabled} className="btn btn-primary"><StudioIcon name="save" />{pending ? "Guardando…" : label}</button></div>
  </div></div>;
}

export function PublicationSummary({ destination, children }: { destination: string; children?: ReactNode }) {
  return <><SectionHeading title="Revisa dónde aparecerá">Guardar y publicar son acciones separadas. Podrás publicar después de revisar el contenido.</SectionHeading><div className="studio-review"><h3>Destino del contenido</h3><p>{destination}</p></div>{children}<p className="hint mt-5">El contenido guardado todavía no será visible para tus alumnos.</p></>;
}

export function useEditorSection(initial = "activity") { return useState(initial); }
