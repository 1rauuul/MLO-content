import assert from "node:assert/strict";
import test from "node:test";

import { crosswordConflicts } from "./crossword";

test("marca las celdas donde dos palabras tienen letras distintas", () => {
  const conflicts = crosswordConflicts([
    { word: "SOL", row: 0, col: 0, direction: "across" },
    { word: "SAL", row: 0, col: 1, direction: "down" },
  ]);

  assert.deepEqual([...conflicts], ["0:1"]);
});

test("no marca un cruce cuando la letra coincide", () => {
  const conflicts = crosswordConflicts([
    { word: "SOL", row: 0, col: 0, direction: "across" },
    { word: "OLA", row: 0, col: 1, direction: "down" },
  ]);

  assert.deepEqual([...conflicts], []);
});
