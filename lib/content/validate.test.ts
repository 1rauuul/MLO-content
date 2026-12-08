import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import type { CoreCourse } from "./model";
import { EXAMPLE_SAMPLES, EXERCISE_SAMPLES } from "./samples";
import {
  parseExampleInput,
  parseExerciseInput,
  parseQuestionInput,
  validateCatalogForPublish,
} from "./validate";

const fixture = JSON.parse(
  readFileSync(join(process.cwd(), "scripts/fixtures/base-course.json"), "utf8"),
) as CoreCourse;

const crossword = {
  crossword: {
    rows: 8,
    cols: 8,
    entries: [
      { word: "SOL", clue: "Astro del día", row: 0, col: 0, direction: "across" },
      { word: "SAL", clue: "Condimento", row: 0, col: 0, direction: "down" },
    ],
  },
  bank: ["LUNA"],
};

test("acepta un ejercicio de cada tipo", () => {
  const order = parseExerciseInput({
    type: "order",
    prompt: "Ordena",
    instructions: "",
    correctOrder: ["Uno", "Dos"],
    explanation: "",
    example: null,
  });
  assert.ok("value" in order);

  const fill = parseExerciseInput({
    type: "fill",
    prompt: "Completa",
    instructions: "",
    config: { sentences: ["El {{sol}} sale."], bank: ["luna"] },
    explanation: "",
    example: null,
  });
  assert.ok("value" in fill);

  const match = parseExerciseInput({
    type: "match",
    prompt: "Enlaza",
    instructions: "",
    config: { pairs: [{ left: "A", right: "1" }, { left: "B", right: "2" }] },
    explanation: "",
    example: null,
  });
  assert.ok("value" in match);

  const cross = parseExerciseInput({
    type: "crossword",
    prompt: "Crucigrama",
    instructions: "",
    config: crossword,
    explanation: "",
    example: null,
  });
  assert.ok("value" in cross);
});

test("rechaza los casos inválidos de cada tipo", () => {
  const order = parseExerciseInput({
    type: "order",
    prompt: "Ordena",
    correctOrder: ["Uno", "Uno"],
  });
  assert.ok("error" in order);

  const fill = parseExerciseInput({
    type: "fill",
    prompt: "Completa",
    config: { sentences: ["Sin espacio"], bank: [] },
  });
  assert.ok("error" in fill);

  const match = parseExerciseInput({
    type: "match",
    prompt: "Enlaza",
    config: { pairs: [{ left: "A", right: "1" }, { left: "A", right: "2" }] },
  });
  assert.ok("error" in match);

  const cross = parseExerciseInput({
    type: "crossword",
    prompt: "Crucigrama",
    config: {
      crossword: {
        rows: 5,
        cols: 5,
        entries: [
          { word: "SOL", clue: "Uno", row: 0, col: 0, direction: "across" },
          { word: "SAL", clue: "Otro", row: 0, col: 1, direction: "down" },
        ],
      },
    },
  });
  assert.ok("error" in cross);
});

test("explica el choque del crucigrama con filas y columnas en base uno", () => {
  const result = parseExerciseInput({
    type: "crossword",
    prompt: "Crucigrama",
    config: {
      crossword: {
        rows: 5,
        cols: 5,
        entries: [
          { word: "SOL", clue: "Uno", row: 0, col: 0, direction: "across" },
          { word: "SAL", clue: "Otro", row: 0, col: 1, direction: "down" },
        ],
      },
    },
  });

  assert.ok("error" in result);
  assert.match(result.error, /fila 1, columna 2/);
});

test("normaliza el crucigrama al guardar y lo exige en mayúsculas al publicar", () => {
  const raw = {
    type: "crossword",
    prompt: "Crucigrama",
    config: {
      crossword: {
        rows: 5,
        cols: 5,
        entries: [{ word: "sol", clue: "Astro", row: 0, col: 0, direction: "across" }],
      },
      bank: ["luna"],
    },
  };
  const normalized = parseExerciseInput(raw, { normalize: true });
  assert.ok("value" in normalized);
  assert.equal(normalized.value.config.crossword?.entries[0]?.word, "SOL");

  const strict = parseExerciseInput(raw, { strict: true });
  assert.ok("error" in strict);
});

test("valida los pasos y las pistas del ejemplo", () => {
  const exercise = parseExerciseInput({
    type: "order",
    prompt: "Ordena",
    correctOrder: ["Uno", "Dos"],
    example: { title: "Ejemplo", steps: [{ text: "Paso", why: "Porque sí" }], hints: [] },
  });
  assert.ok("value" in exercise);

  const noSteps = parseExerciseInput({
    type: "order",
    prompt: "Ordena",
    correctOrder: ["Uno", "Dos"],
    example: { title: "Ejemplo", steps: [], hints: [] },
  });
  assert.ok("error" in noSteps);

  const blankWhy = parseExampleInput({
    type: "fill",
    title: "Ejemplo",
    prompt: "Completa",
    config: { sentences: ["El {{sol}}."], bank: [] },
    steps: [{ text: "Paso", why: "" }],
    hints: [],
    explanation: "",
  });
  assert.ok("error" in blankWhy);
});

test("un ejemplo independiente no puede ser de ordenar", () => {
  const orderExample = parseExampleInput({
    type: "order",
    title: "Ejemplo de ordenar",
    prompt: "Ordena",
    config: {},
    steps: [{ text: "Paso", why: "Porque sí" }],
    hints: [],
    explanation: "",
  });
  assert.ok("error" in orderExample);

  const orderExercise = parseExerciseInput({
    type: "order",
    prompt: "Ordena",
    correctOrder: ["Uno", "Dos"],
    example: { title: "Ejemplo", steps: [{ text: "Paso", why: "Porque sí" }], hints: [] },
  });
  assert.ok("value" in orderExercise);
});

test("el core completo pasa la validación de publicación", () => {
  validateCatalogForPublish(fixture);
});

test("la publicación rechaza un ejercicio inválido", () => {
  const broken: CoreCourse = {
    ...fixture,
    exercises: fixture.exercises.map((exercise, index) =>
      index === 0 ? { ...exercise, correct_order: ["Uno"] } : exercise,
    ),
  };
  assert.throws(() => validateCatalogForPublish(broken), /Ejercicio/);
});

test("la publicación rechaza preguntas mcq y bloques inválidos", () => {
  const brokenQuestion: CoreCourse = {
    ...fixture,
    questions: fixture.questions.map((question, index) =>
      index === 0 && question.type === "mcq"
        ? { ...question, options: ["Solo una"], answer: 0 }
        : question,
    ),
  };
  assert.throws(() => validateCatalogForPublish(brokenQuestion));

  const brokenBlock: CoreCourse = {
    ...fixture,
    lessons: fixture.lessons.map((lesson, index) =>
      index === 0 ? { ...lesson, content: [{ type: "p", text: "" }] } : lesson,
    ),
  };
  assert.throws(() => validateCatalogForPublish(brokenBlock));
});

test("la publicación exige una evaluación de 10 preguntas y 5 ejercicios", () => {
  assert.ok(fixture.evaluations.length > 0);
  const pure: CoreCourse = {
    ...fixture,
    evaluations: fixture.evaluations.map((evaluation, index) =>
      index === 0 ? { ...evaluation, exercise_count: 0 } : evaluation,
    ),
  };
  assert.throws(
    () => validateCatalogForPublish(pure),
    /debe configurarse con 10 preguntas y 5 ejercicios/,
  );

  const invalid: CoreCourse = {
    ...fixture,
    evaluations: fixture.evaluations.map((evaluation, index) =>
      index === 0 ? { ...evaluation, exercise_count: -1 } : evaluation,
    ),
  };
  assert.throws(
    () => validateCatalogForPublish(invalid),
    /debe configurarse con 10 preguntas y 5 ejercicios/,
  );
});

test("la publicación no acepta una selección de ejercicios menor que el cupo declarado", () => {
  const evaluation = fixture.evaluations[0];
  const incomplete: CoreCourse = {
    ...fixture,
    evaluations: fixture.evaluations.map((item) =>
      item.content_id === evaluation.content_id
        ? { ...item, exercise_content_ids: [fixture.exercises[0]!.content_id] }
        : item,
    ),
  };

  assert.throws(
    () => validateCatalogForPublish(incomplete),
    /requiere al menos 5 ejercicios/,
  );
});

test("la publicación rechaza una evaluación sin preguntas", () => {
  const evaluation = fixture.evaluations[0];
  const empty: CoreCourse = {
    ...fixture,
    questions: fixture.questions.filter(
      (question) => question.evaluation_content_id !== evaluation.content_id,
    ),
  };
  assert.throws(
    () => validateCatalogForPublish(empty),
    /necesita al menos una pregunta/,
  );
});

test("parseQuestionInput acepta mcq, order, fill, match y crossword", () => {  const mcq = parseQuestionInput({
    type: "mcq",
    prompt: "¿Cuál?",
    options: ["A", "B"],
    answer: 1,
  });
  assert.ok("value" in mcq);
  assert.equal(mcq.value.answer, 1);

  const order = parseQuestionInput({
    type: "order",
    prompt: "Ordena",
    options: ["A", "B", "C"],
    answer: 0,
  });
  assert.ok("value" in order);

  const fill = parseQuestionInput({
    type: "fill",
    prompt: "Completa",
    options: [],
    answer: 0,
    config: { sentences: ["El {{requisito}} importa."], bank: [] },
  });
  assert.ok("value" in fill);

  const match = parseQuestionInput({
    type: "match",
    prompt: "Relaciona",
    options: [],
    answer: 0,
    config: {
      pairs: [
        { left: "A", right: "1" },
        { left: "B", right: "2" },
      ],
    },
  });
  assert.ok("value" in match);

  const crossword = parseQuestionInput({
    type: "crossword",
    prompt: "Crucigrama",
    options: [],
    answer: 0,
    config: {
      crossword: {
        rows: 3,
        cols: 3,
        entries: [{ word: "SOL", clue: "Estrella", row: 0, col: 0, direction: "across" }],
      },
    },
  });
  assert.ok("value" in crossword);
});

test("parseQuestionInput bloquea preguntas inválidas", () => {
  const missingAnswer = parseQuestionInput({
    type: "mcq",
    prompt: "¿Cuál es la respuesta?",
    options: ["A", "B"],
    answer: -1,
  });
  assert.ok("error" in missingAnswer);
  assert.match(missingAnswer.error, /opción correcta/);

  assert.ok("error" in parseQuestionInput({ type: "mcq", prompt: "x", options: ["A"], answer: 0 }));
  assert.ok(
    "error" in parseQuestionInput({ type: "mcq", prompt: "x", options: ["A", "A"], answer: 0 }),
  );
  assert.ok(
    "error" in parseQuestionInput({ type: "mcq", prompt: "x", options: ["A", "B"], answer: 2 }),
  );
  assert.ok(
    "error" in parseQuestionInput({ type: "fill", prompt: "x", options: [], answer: 0, config: {} }),
  );
  assert.ok(
    "error" in
      parseQuestionInput({
        type: "match",
        prompt: "x",
        options: [],
        answer: 0,
        config: { pairs: [{ left: "A", right: "1" }] },
      }),
  );
  assert.ok(
    "error" in
      parseQuestionInput({
        type: "crossword",
        prompt: "x",
        options: [],
        answer: 0,
        config: {
          crossword: {
            rows: 1,
            cols: 1,
            entries: [{ word: "SOL", clue: "Estrella", row: 0, col: 0, direction: "across" }],
          },
        },
      }),
  );
  assert.ok("error" in parseQuestionInput({ type: "nope", prompt: "x" }));
});

test("las muestras del editor pasan la validación estricta", () => {
  for (const sample of Object.values(EXERCISE_SAMPLES)) {
    const parsed = parseExerciseInput(
      {
        type: sample.type,
        prompt: sample.prompt,
        instructions: sample.instructions,
        correctOrder: sample.correctOrder,
        config: sample.config,
        explanation: sample.explanation,
        example: null,
      },
      { strict: true },
    );
    assert.ok(
      "value" in parsed,
      `Muestra ${sample.type}: ${"error" in parsed ? parsed.error : ""}`,
    );
  }

  for (const sample of Object.values(EXAMPLE_SAMPLES)) {
    const parsed =
      sample.type === "order"
        ? parseExerciseInput(
            {
              type: sample.type,
              prompt: sample.prompt,
              instructions: sample.instructions,
              correctOrder: sample.correctOrder,
              config: sample.config,
              explanation: sample.explanation,
              example: { title: sample.title, steps: sample.steps, hints: sample.hints },
            },
            { strict: true },
          )
        : parseExampleInput(
            {
              type: sample.type,
              title: sample.title,
              prompt: sample.prompt,
              config: sample.config,
              steps: sample.steps,
              hints: sample.hints,
              explanation: sample.explanation,
            },
            { strict: true },
          );
    assert.ok(
      "value" in parsed,
      `Muestra de ejemplo ${sample.type}: ${"error" in parsed ? parsed.error : ""}`,
    );
  }
});
