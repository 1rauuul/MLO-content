import assert from "node:assert/strict";
import test from "node:test";
import { uniqueStudioExercises, uniqueStudioQuestions, type StudioQuestion, type StudioExercise } from "./studio";

test("el banco no duplica una pregunta copiada a varias evaluaciones y prefiere el original", () => {
  const original: StudioQuestion = { id: "bank:q1", source: "bank", type: "mcq", prompt: "¿Qué es un requisito?", options: ["Una necesidad", "Un color"], answer: 0, config: {}, explanation: "" };
  const result = uniqueStudioQuestions([original, { ...original, id: "evaluation:q2", source: "evaluation" }, { ...original, id: "evaluation:q3", source: "evaluation" }]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, original.id);
  assert.deepEqual(result[0].sourceIds, [original.id, "evaluation:q2", "evaluation:q3"]);
  assert.equal(uniqueStudioQuestions([original, { ...original, id: "bank:q2", answer: 1 }]).length, 2);
});
test("las copias de un ejercicio en grupos no se ofrecen como actividades diferentes", () => {
  const original: StudioExercise = { id: "x1", type: "order", prompt: "Ordena las etapas", instructions: "", correct_order: ["Analizar", "Validar"], config: {}, explanation: "" };
  assert.equal(uniqueStudioExercises([original, { ...original, id: "x2" }]).length, 1);
  assert.equal(uniqueStudioExercises([original, { ...original, id: "x2", correct_order: ["Validar", "Analizar"] }]).length, 2);
});
