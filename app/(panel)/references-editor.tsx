"use client";

import { useId } from "react";
import type { BibliographyEntry } from "@/lib/content/bibliography";

export function ReferencesEditor({ entries, onChange, collapsible = true }: {
  entries: BibliographyEntry[];
  onChange: (entries: BibliographyEntry[]) => void;
  collapsible?: boolean;
}) {
  const id = useId();
  const fields = <div className="bibliography-fields">
    <input type="hidden" name="bibliography" value={JSON.stringify(entries)} />
    <p className="hint">Pega cada referencia bibliográfica completa en un campo. OAM mostrará el texto tal como lo escribas. Puedes añadirlas o corregirlas después.</p>
    {entries.map((entry, index) => <div key={index} className="bibliography-entry">
      <label className="field-label" htmlFor={`${id}-${index}`}>
        Referencia {index + 1}
        <textarea id={`${id}-${index}`} className="field" rows={4} maxLength={10000}
          value={entry.text} placeholder="Autor. (Año). Título. Editorial o fuente. DOI o URL."
          onChange={(event) => onChange(entries.map((value, i) => i === index ? { ...value, text: event.target.value } : value))} />
      </label>
      <button type="button" className="studio-text-button" aria-label={`Quitar referencia ${index + 1}`}
        onClick={() => onChange(entries.filter((_, i) => i !== index))}>Quitar</button>
    </div>)}
    <button type="button" className="btn btn-secondary btn-sm" disabled={entries.length >= 50}
      onClick={() => onChange([...entries, { text: "" }])}>Añadir referencia</button>
    {!entries.some((entry) => entry.text.trim()) && <p className="bibliography-warning">Aún no hay referencias. Puedes guardar y añadirlas después.</p>}
  </div>;
  return collapsible ? <details className="bibliography-editor">
    <summary className="btn btn-secondary btn-sm">Referencias{entries.some((entry) => entry.text.trim()) ? ` (${entries.filter((entry) => entry.text.trim()).length})` : ""}</summary>
    {fields}
  </details> : fields;
}
