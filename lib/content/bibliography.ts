export type BibliographyEntry = { id?: string; text: string };

export const MISSING_REFERENCES_WARNING =
  "Guardado sin referencias bibliográficas. Puedes añadirlas después al editar el contenido.";

/** Missing fields preserve links from editors that do not submit bibliography yet. */
export function parseBibliography(value: FormDataEntryValue | null):
  { entries: BibliographyEntry[] | undefined } | { error: string } {
  if (value === null) return { entries: undefined };
  try {
    const raw: unknown = JSON.parse(String(value));
    if (!Array.isArray(raw) || raw.length > 50) throw new Error();
    const entries: BibliographyEntry[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object" || typeof item.text !== "string" ||
          (item.id !== undefined && typeof item.id !== "string")) throw new Error();
      const text = item.text.trim();
      if (text.length > 10000) throw new Error();
      if (text && !entries.some((entry) => entry.text === text)) {
        entries.push({ ...(item.id ? { id: item.id } : {}), text });
      }
    }
    return { entries };
  } catch {
    return { error: "Revisa las referencias: admite hasta 50 citas de 10 000 caracteres cada una." };
  }
}
