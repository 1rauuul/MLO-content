import assert from "node:assert/strict";
import test from "node:test";

import { normalizeGridDimension } from "./grid-dimension";

test("normalizeGridDimension conserva el valor anterior si el campo queda vacío", () => {
  assert.equal(normalizeGridDimension("", 8), 8);
  assert.equal(normalizeGridDimension("   ", 8), 8);
});

test("normalizeGridDimension acepta un valor escrito después de borrar", () => {
  assert.equal(normalizeGridDimension("5", 8), 5);
});

test("normalizeGridDimension limita al rango 1–30", () => {
  assert.equal(normalizeGridDimension("0", 8), 1);
  assert.equal(normalizeGridDimension("-4", 8), 1);
  assert.equal(normalizeGridDimension("31", 8), 30);
  assert.equal(normalizeGridDimension("30", 8), 30);
});

test("normalizeGridDimension ignora valores inválidos", () => {
  assert.equal(normalizeGridDimension("abc", 8), 8);
  assert.equal(normalizeGridDimension("5.5", 8), 8);
  assert.equal(normalizeGridDimension(null, 8), 8);
});
