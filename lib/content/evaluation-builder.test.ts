import assert from "node:assert/strict";
import test from "node:test";
import { hasQuestionContent, parseCompleteEvaluation } from "./evaluation-builder";

const question = { type: "mcq" as const, prompt: "¿Qué describe un requisito funcional?", options: ["Una acción", "Una cualidad"], answer: 0, config: {}, explanation: "Describe lo que hace el sistema." };
const input = () => ({ title: "Requisitos del sistema", description: "Repaso", questionIds: Array.from({ length: 9 }, (_, i) => `bank:q${i}`), questions: [question], exerciseIds: ["x1", "x2", "x3", "x4", "x5"], saveToBank: true });

test("permite construir una evaluación combinando preguntas del banco y nuevas", () => {
  const result = parseCompleteEvaluation(input());
  assert.ok("value" in result);
  assert.equal(result.value.questionIds.length + result.value.questions.length, 10);
  assert.equal(result.value.saveToBank, true);
});
test("no permite guardar una evaluación incompleta ni inflar su banco con IDs repetidos", () => {
  assert.ok("error" in parseCompleteEvaluation({ ...input(), questionIds: ["bank:q0"] }));
  assert.ok("error" in parseCompleteEvaluation({ ...input(), exerciseIds: ["x1"] }));
  assert.ok("error" in parseCompleteEvaluation({ ...input(), questionIds: Array(10).fill("bank:q0") }));
  assert.ok("error" in parseCompleteEvaluation({ ...input(), exerciseIds: Array(5).fill("x1") }));
});
test("rechaza opciones vacías en vez de desplazar el índice de la respuesta correcta", () => {
  const result = parseCompleteEvaluation({ ...input(), questions: [{ ...question, options: ["", "Una acción", "Una cualidad"], answer: 1 }] });
  assert.ok("error" in result);
});
test("exige seleccionar explícitamente la opción correcta", () => {
  const result = parseCompleteEvaluation({ ...input(), questions: [{ ...question, answer: -1 }] });
  assert.ok("error" in result);
  assert.match(result.error, /opción correcta/);
});
test("valida también las preguntas interactivas nuevas", () => {
  assert.ok("error" in parseCompleteEvaluation({ ...input(), questions: [{ ...question, type: "fill", options: [], config: { sentences: ["Sin espacios"], bank: [] } }] }));
});
test("no habilita guardar al banco por un string", () => {
  const result = parseCompleteEvaluation({ ...input(), saveToBank: "true" });
  assert.ok("value" in result);
  assert.equal(result.value.saveToBank, false);
});
test("rechaza más de 10 preguntas y más de 5 ejercicios", () => {
  const tooManyQuestions = parseCompleteEvaluation({
    ...input(),
    questionIds: Array.from({ length: 10 }, (_, i) => `bank:q${i}`),
  });
  assert.ok("error" in tooManyQuestions);
  assert.match(tooManyQuestions.error, /10 preguntas/);

  const tooManyExercises = parseCompleteEvaluation({
    ...input(),
    exerciseIds: ["x1", "x2", "x3", "x4", "x5", "x6"],
  });
  assert.ok("error" in tooManyExercises);
  assert.match(tooManyExercises.error, /5 ejercicios/);
});
test("rechaza datos malformados y cargas ilimitadas", () => {
  for (const value of [null, [], "x", { ...input(), questions: null }, { ...input(), questionIds: [1] }, { ...input(), title: "" }, { ...input(), questions: Array(201).fill(question) }]) {
    assert.ok("error" in parseCompleteEvaluation(value));
  }
});

test("hasQuestionContent ignora dimensiones y entradas vacías del crucigrama", () => {
  const emptyCrossword = {
    type: "crossword" as const,
    prompt: "",
    options: [],
    answer: 0,
    config: {
      crossword: {
        rows: 15,
        cols: 15,
        entries: [{ word: "", clue: "", row: 0, col: 0, direction: "across" as const }],
      },
    },
    explanation: "",
  };

  assert.equal(hasQuestionContent(emptyCrossword), false);
  assert.equal(
    hasQuestionContent({
      ...emptyCrossword,
      config: {
        crossword: {
          ...emptyCrossword.config.crossword,
          entries: [{ ...emptyCrossword.config.crossword.entries[0], word: "SOLID" }],
        },
      },
    }),
    true,
  );
});

test("hasQuestionContent reconoce opciones y texto real", () => {
  const empty = { ...question, prompt: "", options: ["", ""], explanation: "" };
  assert.equal(hasQuestionContent(empty), false);
  assert.equal(hasQuestionContent({ ...empty, options: ["Una acción", ""] }), true);
});
