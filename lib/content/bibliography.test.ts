import assert from "node:assert/strict";
import test from "node:test";
import { parseBibliography } from "./bibliography";

test("omitir el campo conserva referencias; enviar una lista vacía permite quitarlas", () => {
  assert.deepEqual(parseBibliography(null), { entries: undefined });
  assert.deepEqual(parseBibliography("[]"), { entries: [] });
});

test("citas pegadas conservan saltos y puntuación, descartan campos vacíos y duplicados", () => {
  const text = "Autor. (2026). Título.\nEditorial. https://example.org/fuente";
  assert.deepEqual(parseBibliography(JSON.stringify([
    { id: "ref-1", text: `  ${text}  ` }, { text: " " }, { text },
  ])), { entries: [{ id: "ref-1", text }] });
});

test("rechaza referencias malformadas y limita cantidad y tamaño", () => {
  for (const value of ["null", "{", "{}", '[{"text":2}]', '[{"text":"x","id":4}]',
    JSON.stringify([{ text: "x".repeat(10001) }]),
    JSON.stringify(Array.from({ length: 51 }, () => ({ text: "Cita" })))]) {
    assert.ok("error" in parseBibliography(value));
  }
});
