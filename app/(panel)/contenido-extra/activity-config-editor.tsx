"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ExerciseConfig, ExerciseType } from "@/lib/content/model";
import { crosswordConflicts } from "@/lib/content/crossword";
import { normalizeGridDimension } from "@/lib/content/grid-dimension";
import { Field, Marker, PairsEditor, TextList } from "../cursos/[id]/lecciones/[lessonId]/fields";
import { StudioIcon } from "./editor-shell";

export function emptyActivityConfig(type: ExerciseType): ExerciseConfig {
  if (type === "fill") return { sentences: [""], bank: [] };
  if (type === "match") return { pairs: [{ left: "", right: "" }, { left: "", right: "" }] };
  if (type === "crossword") return { crossword: { rows: 8, cols: 8, entries: [{ word: "", clue: "", row: 0, col: 0, direction: "across" }] }, bank: [] };
  return {};
}

export function SequenceEditor({ values, onChange, marker }: { values: string[]; onChange: (values: string[]) => void; marker?: string }) {
  const id = useId();
  const move = (index: number, offset: number) => { const next = [...values]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; onChange(next); };
  return <div className="space-y-3"><div><h3 className="studio-field-heading">{marker && <Marker>{marker}</Marker>}Secuencia correcta</h3><p className="hint">Escribe los elementos en orden. Usa las flechas para moverlos.</p></div>{values.map((value, index) => <div className="studio-sequence-row" key={index}><span className="studio-step-number">{index + 1}</span><label className="sr-only" htmlFor={`${id}-sequence-${index}`}>Elemento {index + 1}</label><textarea id={`${id}-sequence-${index}`} aria-label={`Elemento ${index + 1} de la secuencia`} className="field" rows={2} value={value} onChange={(event) => onChange(values.map((v, i) => i === index ? event.target.value : v))} /><div className="studio-row-controls"><button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir elemento ${index + 1}`}><StudioIcon name="up" /></button><button type="button" disabled={index === values.length - 1} onClick={() => move(index, 1)} aria-label={`Bajar elemento ${index + 1}`}><StudioIcon name="down" /></button><button type="button" onClick={() => onChange(values.filter((_, i) => i !== index))} aria-label={`Quitar elemento ${index + 1}`}><StudioIcon name="close" /></button></div></div>)}<button type="button" className="studio-add" onClick={() => onChange([...values, ""])}><StudioIcon name="plus" />Agregar elemento</button></div>;
}

function GridDimensionInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    // Sincroniza cuando otra acción del editor cambia la dimensión.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(String(value));
  }, [value]);

  const commit = () => {
    const next = normalizeGridDimension(text, value);
    setText(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <Field label={label}>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        className="field"
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          if (/^\d*$/.test(next)) setText(next);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
        aria-label={label}
        placeholder="1–30"
      />
    </Field>
  );
}

function escape(value: string) { return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"); }
function sentenceHtml(value: string) { return value.split(/(\{\{[^{}]+\}\})/g).map((part) => part.startsWith("{{") && part.endsWith("}}") ? `<mark data-answer="true">${escape(part.slice(2, -2))}</mark>` : escape(part)).join(""); }
function sentenceText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  if (node.tagName === "BR") return "\n";
  const value = Array.from(node.childNodes).map(sentenceText).join("");
  return node.matches("mark[data-answer]") ? `{{${value}}}` : value;
}

function FillSentence({ value, index, onChange, onRemove }: { value: string; index: number; onChange: (value: string) => void; onRemove: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  useEffect(() => { if (ref.current && sentenceText(ref.current) !== value) ref.current.innerHTML = sentenceHtml(value); }, [value]);
  const mark = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !ref.current) return;
    const range = selection.getRangeAt(0);
    if (!ref.current.contains(range.commonAncestorContainer) || !selection.toString().trim()) { setMessage("Selecciona una palabra dentro de la oración."); return; }
    const selectedMarks = Array.from(ref.current.querySelectorAll("mark[data-answer]")).filter((element) => range.intersectsNode(element));
    if (selectedMarks.length) { for (const element of selectedMarks) element.replaceWith(document.createTextNode(element.textContent ?? "")); }
    else { const span = document.createElement("mark"); span.dataset.answer = "true"; span.textContent = selection.toString(); range.deleteContents(); range.insertNode(span); }
    selection.removeAllRanges(); onChange(sentenceText(ref.current)); setMessage("");
  };
  return <div className="studio-sentence"><div className="studio-sentence-toolbar"><span>Oración {index + 1}</span><div><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={mark}>Crear / quitar espacio</button><button type="button" className="studio-icon-button" aria-label={`Quitar oración ${index + 1}`} onClick={onRemove}><StudioIcon name="close" /></button></div></div><div ref={ref} role="textbox" aria-label={`Texto de la oración ${index + 1}`} aria-multiline="true" contentEditable suppressContentEditableWarning className="studio-sentence-input" data-placeholder="Escribe una oración y selecciona la palabra que se completará…" onInput={() => { if (ref.current) onChange(sentenceText(ref.current)); }} onPaste={(event) => { event.preventDefault(); const text = event.clipboardData.getData("text/plain"); const selection = window.getSelection(); if (!selection?.rangeCount || !ref.current?.contains(selection.anchorNode)) return; const range = selection.getRangeAt(0); range.deleteContents(); const inserted = document.createTextNode(text); range.insertNode(inserted); range.setStartAfter(inserted); range.collapse(true); selection.removeAllRanges(); selection.addRange(range); if (ref.current) onChange(sentenceText(ref.current)); }} />{message && <p className="hint" role="status">{message}</p>}</div>;
}

function CrosswordEditor({ config, onChange, marker }: { config: ExerciseConfig; onChange: (config: ExerciseConfig) => void; marker?: string }) {
  const crossword = config.crossword ?? emptyActivityConfig("crossword").crossword!;
  const [selected, setSelected] = useState(0);
  const patch = (changes: Partial<typeof crossword>) => onChange({ ...config, crossword: { ...crossword, ...changes } });
  const patchEntry = (index: number, changes: Partial<(typeof crossword.entries)[number]>) => patch({ entries: crossword.entries.map((entry, i) => i === index ? { ...entry, ...changes } : entry) });
  const letters = new Map<string, string>();
  for (const entry of crossword.entries) for (const [i, char] of [...entry.word.toUpperCase()].entries()) letters.set(`${entry.row + (entry.direction === "down" ? i : 0)}:${entry.col + (entry.direction === "across" ? i : 0)}`, char);
  const conflicts = crosswordConflicts(crossword.entries);
  return <div className="space-y-5">{marker && <p className="text-sm text-ink-soft"><Marker>{marker}</Marker>Configuración del crucigrama</p>}<div className="grid grid-cols-2 gap-3"><GridDimensionInput label="Filas" value={crossword.rows} onChange={(rows) => patch({ rows })} /><GridDimensionInput label="Columnas" value={crossword.cols} onChange={(cols) => patch({ cols })} /></div><p className="hint">Selecciona una palabra y luego su casilla inicial en la cuadrícula. Puedes escribir 5 después de borrar el valor anterior.</p>{conflicts.size > 0 && <p className="form-error" role="status">Hay celdas con letras distintas entre dos palabras. Las celdas en rojo marcan el choque; ajusta la letra o la posición.</p>}<div className="studio-crossword-scroll"><div className="studio-crossword-grid" style={{ gridTemplateColumns: `repeat(${Math.min(30, crossword.cols)}, 26px)` }}>{Array.from({ length: Math.min(30, crossword.rows) * Math.min(30, crossword.cols) }, (_, i) => { const row = Math.floor(i / Math.min(30, crossword.cols)); const col = i % Math.min(30, crossword.cols); const active = crossword.entries[selected]?.row === row && crossword.entries[selected]?.col === col; const conflict = conflicts.has(`${row}:${col}`); return <button type="button" key={i} className={`${active ? "is-selected" : ""} ${conflict ? "is-conflict" : ""}`} aria-label={`Colocar palabra en fila ${row + 1}, columna ${col + 1}${conflict ? ". Conflicto de letras" : ""}`} onClick={() => patchEntry(selected, { row, col })}>{letters.get(`${row}:${col}`) ?? ""}</button>; })}</div></div>{crossword.entries.map((entry, i) => <div className={`studio-crossword-entry ${selected === i ? "is-selected" : ""}`} key={i}><div className="flex items-center justify-between"><button type="button" className="studio-text-button" aria-pressed={selected === i} onClick={() => setSelected(i)}>Palabra {i + 1}{selected === i ? " · Seleccionada" : ""}</button><button type="button" className="studio-icon-button" aria-label={`Quitar palabra ${i + 1}`} onClick={() => { patch({ entries: crossword.entries.filter((_, n) => n !== i) }); setSelected(0); }}><StudioIcon name="close" /></button></div><div className="grid grid-cols-2 gap-3"><Field label="Palabra"><input className="field" value={entry.word} onChange={(e) => patchEntry(i, { word: e.target.value.toUpperCase() })} /></Field><Field label="Pista"><textarea rows={2} className="field" value={entry.clue} onChange={(e) => patchEntry(i, { clue: e.target.value })} /></Field></div><div className="grid grid-cols-3 gap-3"><GridDimensionInput label="Fila" value={entry.row + 1} onChange={(next) => patchEntry(i, { row: next - 1 })} /><GridDimensionInput label="Columna" value={entry.col + 1} onChange={(next) => patchEntry(i, { col: next - 1 })} /><Field label="Dirección"><select className="field" value={entry.direction} onChange={(e) => patchEntry(i, { direction: e.target.value as "across" | "down" })}><option value="across">Horizontal</option><option value="down">Vertical</option></select></Field></div></div>)}<button type="button" className="studio-add" onClick={() => { patch({ entries: [...crossword.entries, { word: "", clue: "", row: 0, col: 0, direction: "across" }] }); setSelected(crossword.entries.length); }}><StudioIcon name="plus" />Agregar palabra</button></div>;
}

export function ActivityConfigEditor({ type, config, order, onConfigChange, onOrderChange, marker }: { type: ExerciseType; config: ExerciseConfig; order: string[]; onConfigChange: (config: ExerciseConfig) => void; onOrderChange: (order: string[]) => void; marker?: string }) {
  if (type === "order") return <SequenceEditor values={order} onChange={onOrderChange} marker={marker} />;
  if (type === "match") return <PairsEditor pairs={config.pairs ?? []} onChange={(pairs) => onConfigChange({ ...config, pairs })} marker={marker} />;
  if (type === "crossword") return <CrosswordEditor config={config} onChange={onConfigChange} marker={marker} />;
  const sentences = config.sentences ?? [""];
  return <div className="space-y-5"><div><h3 className="studio-field-heading">{marker && <Marker>{marker}</Marker>}Oraciones</h3><p className="hint">Selecciona una palabra y pulsa Crear espacio. Las palabras marcadas serán las respuestas. No escribas llaves.</p></div>{sentences.map((value, index) => <FillSentence key={index} value={value} index={index} onChange={(value) => onConfigChange({ ...config, sentences: sentences.map((v, i) => i === index ? value : v) })} onRemove={() => onConfigChange({ ...config, sentences: sentences.filter((_, i) => i !== index) })} />)}<button type="button" className="studio-add" onClick={() => onConfigChange({ ...config, sentences: [...sentences, ""] })}><StudioIcon name="plus" />Agregar oración</button><details className="studio-details"><summary>Palabras adicionales <span>Opcional</span></summary><div className="pt-4"><TextList label="Distractores del banco" values={config.bank ?? []} onChange={(bank) => onConfigChange({ ...config, bank })} placeholder="Palabra adicional" hint="Las respuestas correctas se toman de las palabras que marcaste." /></div></details></div>;
}
