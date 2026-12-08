import type { CrosswordEntry } from "./model";

/** Celdas donde dos palabras escriben letras distintas, con clave `fila:columna`. */
export function crosswordConflicts(
  entries: Pick<CrosswordEntry, "word" | "row" | "col" | "direction">[],
): Set<string> {
  const letters = new Map<string, Set<string>>();
  for (const entry of entries) {
    for (const [index, letter] of [...entry.word.toUpperCase()].entries()) {
      const row = entry.row + (entry.direction === "down" ? index : 0);
      const col = entry.col + (entry.direction === "across" ? index : 0);
      const key = `${row}:${col}`;
      const values = letters.get(key) ?? new Set<string>();
      values.add(letter);
      letters.set(key, values);
    }
  }

  return new Set(
    [...letters.entries()]
      .filter(([, values]) => values.size > 1)
      .map(([key]) => key),
  );
}
