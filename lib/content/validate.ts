import { isImageMime, youtubeVideoId } from "./media";
import {
  EVALUATION_EXERCISE_COUNT,
  EVALUATION_QUESTION_COUNT,
} from "./evaluation-policy";
import type {
  ActivityType,
  CoreCourse,
  CoreReference,
  ExerciseConfig,
  ExerciseExample,
  ExerciseStep,
  ExerciseType,
} from "./model";
import { normalizedDoi } from "./references";

export type ExerciseInput = {
  type: ExerciseType;
  prompt: string;
  instructions: string;
  correctOrder: string[];
  config: ExerciseConfig;
  explanation: string;
  example: ExerciseExample | null;
};

export type ExampleInput = {
  type: ExerciseType;
  title: string;
  prompt: string;
  config: ExerciseConfig;
  steps: ExerciseStep[];
  hints: string[];
  explanation: string;
};

export type ReferenceInput = Omit<CoreReference, "content_id">;

type Parsed<T> = { value: T } | { error: string };
type Options = { strict?: boolean; normalize?: boolean };

const EXERCISE_TYPES: ExerciseType[] = ["order", "fill", "match", "crossword"];
const ACTIVITY_TYPES: ActivityType[] = [...EXERCISE_TYPES, "mcq"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === "string" ? item.trim() : ""));
}

function isExerciseType(value: unknown): value is ExerciseType {
  return typeof value === "string" && EXERCISE_TYPES.includes(value as ExerciseType);
}

function isActivityType(value: unknown): value is ActivityType {
  return typeof value === "string" && ACTIVITY_TYPES.includes(value as ActivityType);
}

function assertOrder(items: string[], label: string): string | null {
  if (items.length < 2) return `${label}: agrega al menos 2 elementos.`;
  if (items.some((item) => !item)) return `${label}: hay un elemento vacío.`;
  if (new Set(items).size !== items.length) return `${label}: hay elementos repetidos.`;
  return null;
}

function parseSteps(raw: unknown, opts: Options): Parsed<ExerciseStep[]> {
  if (!Array.isArray(raw)) return { error: "Los pasos deben ser una lista." };

  const steps: ExerciseStep[] = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      return { error: "Un paso tiene formato inválido." };
    }
    const textValue = text(item.text);
    const why = text(item.why);
    if (!textValue && !why && !opts.strict) continue;
    if (!textValue || !why) {
      return { error: "Cada paso necesita texto y explicación." };
    }
    steps.push({ text: textValue, why });
  }

  if (steps.length === 0) return { error: "Agrega al menos un paso." };
  return { value: steps };
}

function parseHints(raw: unknown, opts: Options): Parsed<string[]> {
  if (raw === undefined || raw === null) {
    return opts.strict ? { error: "Las pistas deben ser una lista." } : { value: [] };
  }
  if (!Array.isArray(raw)) return { error: "Las pistas deben ser una lista." };
  const hints = list(raw);
  if (opts.strict && hints.some((hint) => !hint)) {
    return { error: "Hay una pista vacía." };
  }
  return { value: hints.filter(Boolean) };
}

function parseExampleBlock(raw: unknown, opts: Options): Parsed<ExerciseExample | null> {
  if (raw === undefined || raw === null) return { value: null };
  if (!isRecord(raw)) return { error: "El ejemplo tiene formato inválido." };

  const title = text(raw.title);
  if (!title) return { error: "El ejemplo necesita un título." };

  const steps = parseSteps(raw.steps, opts);
  if ("error" in steps) return steps;
  const hints = parseHints(raw.hints, opts);
  if ("error" in hints) return hints;

  return { value: { title, steps: steps.value, hints: hints.value } };
}

function parsePairs(raw: unknown, opts: Options): Parsed<ExerciseConfig> {
  if (!Array.isArray(raw)) return { error: "Los pares deben ser una lista." };

  const pairs: { left: string; right: string }[] = [];
  for (const item of raw) {
    if (!isRecord(item)) return { error: "Un par tiene formato inválido." };
    const left = text(item.left);
    const right = text(item.right);
    if (!left && !right && !opts.strict) continue;
    if (!left || !right) return { error: "Cada par necesita izquierda y derecha." };
    if (pairs.some((pair) => pair.left === left || pair.right === right)) {
      return { error: `Par repetido: ${left} / ${right}.` };
    }
    pairs.push({ left, right });
  }

  if (pairs.length < 2) return { error: "Agrega al menos 2 pares." };
  return { value: { pairs } };
}

function parseCrossword(raw: unknown, opts: Options): Parsed<ExerciseConfig> {
  if (!isRecord(raw)) return { error: "El crucigrama tiene formato inválido." };
  const rows = Number(raw.rows);
  const cols = Number(raw.cols);
  if (!Number.isInteger(rows) || rows <= 0 || !Number.isInteger(cols) || cols <= 0) {
    return { error: "El crucigrama necesita filas y columnas positivas." };
  }

  if (!Array.isArray(raw.entries)) {
    return { error: "El crucigrama necesita entradas." };
  }

  const entries: NonNullable<ExerciseConfig["crossword"]>["entries"] = [];
  const letters = new Map<string, string>();
  const directions = new Map<string, Set<"across" | "down">>();

  for (const item of raw.entries) {
    if (!isRecord(item)) return { error: "Una entrada tiene formato inválido." };
    const originalWord = text(item.word);
    const clue = text(item.clue);
    if (!originalWord && !clue && !opts.strict) continue;
    const word = opts.normalize ? originalWord.toUpperCase() : originalWord;
    if (!clue) return { error: `La entrada ${word || "(sin palabra)"} necesita pista.` };
    if (!/^[A-ZÑ]+$/.test(word)) {
      return { error: `Palabra de crucigrama inválida: ${word || "(vacía)"}.` };
    }

    const row = Number(item.row);
    const col = Number(item.col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) {
      return { error: `Posición inválida para ${word}.` };
    }
    const direction = item.direction;
    if (direction !== "across" && direction !== "down") {
      return { error: `Dirección inválida para ${word}.` };
    }

    const stepRow = direction === "down" ? 1 : 0;
    const stepCol = direction === "across" ? 1 : 0;
    for (let offset = 0; offset < word.length; offset += 1) {
      const cellRow = row + stepRow * offset;
      const cellCol = col + stepCol * offset;
      if (cellRow >= rows || cellCol >= cols) {
        return { error: `${word} se sale de la cuadrícula.` };
      }
      const key = `${cellRow}-${cellCol}`;
      const letter = word[offset];
      const existing = letters.get(key);
      if (existing !== undefined && existing !== letter) {
        const row = cellRow + 1;
        const col = cellCol + 1;
        const overlaps = directions.get(key)?.has(direction);
        return {
          error: overlaps
            ? `${word} se superpone con otra palabra en la fila ${row}, columna ${col}.`
            : `${word} no coincide en el cruce fila ${row}, columna ${col}; revisa la letra o cambia la posición.`,
        };
      }
      letters.set(key, letter);
      const cellDirections = directions.get(key) ?? new Set<"across" | "down">();
      cellDirections.add(direction);
      directions.set(key, cellDirections);
    }

    entries.push({ word, clue, row, col, direction });
  }

  if (entries.length === 0) return { error: "Agrega al menos una entrada." };
  if (letters.size === 0) return { error: "El crucigrama no tiene celdas." };

  const bank = list(raw.bank ?? [])
    .filter(Boolean)
    .map((word) => (opts.normalize ? word.toUpperCase() : word));

  return { value: { crossword: { rows, cols, entries }, bank } };
}

function parseConfig(type: ExerciseType, raw: unknown, opts: Options): Parsed<ExerciseConfig> {
  if (type === "order") return { value: {} };
  const config = isRecord(raw) ? raw : {};

  if (type === "fill") {
    if (!Array.isArray(config.sentences)) {
      return { error: "Completar necesita oraciones." };
    }
    const sentences: string[] = [];
    for (const item of config.sentences) {
      if (typeof item !== "string") {
        if (opts.strict) return { error: "Una oración no es texto." };
        continue;
      }
      const sentence = item.trim();
      if (!sentence && !opts.strict) continue;
      if (!sentence) return { error: "Hay una oración vacía." };
      const matches = [...sentence.matchAll(/\{\{(.+?)\}\}/g)];
      if (matches.length === 0 || matches.some((match) => !match[1].trim())) {
        return { error: `La oración necesita un espacio {{…}} válido: ${sentence}` };
      }
      sentences.push(sentence);
    }
    if (sentences.length === 0) return { error: "Agrega al menos una oración." };
    if (opts.strict && !Array.isArray(config.bank)) {
      return { error: "El banco de palabras debe ser una lista." };
    }
    return { value: { sentences, bank: list(config.bank).filter(Boolean) } };
  }

  if (type === "match") {
    return parsePairs(config.pairs, opts);
  }

  return parseCrossword(config.crossword, opts);
}

export function parseExerciseInput(raw: unknown, opts: Options = {}): Parsed<ExerciseInput> {
  if (!isRecord(raw)) return { error: "El ejercicio tiene formato inválido." };
  if (!isExerciseType(raw.type)) return { error: "Elige un tipo de ejercicio válido." };

  const prompt = text(raw.prompt);
  if (!prompt) return { error: "Escribe el enunciado." };
  const instructions = text(raw.instructions);
  const explanation = text(raw.explanation);

  let correctOrder: string[] = [];
  if (raw.type === "order") {
    const values = list(raw.correctOrder);
    correctOrder = opts.strict ? values : values.filter(Boolean);
    const orderError = assertOrder(correctOrder, "Orden");
    if (orderError) return { error: orderError };
  }

  const config = parseConfig(raw.type, raw.config, opts);
  if ("error" in config) return config;

  const example = parseExampleBlock(raw.example, opts);
  if ("error" in example) return example;

  return {
    value: {
      type: raw.type,
      prompt,
      instructions,
      correctOrder,
      config: config.value,
      explanation,
      example: example.value,
    },
  };
}

export function parseExampleInput(raw: unknown, opts: Options = {}): Parsed<ExampleInput> {
  if (!isRecord(raw)) return { error: "El ejemplo tiene formato inválido." };
  if (!isExerciseType(raw.type)) return { error: "Elige un tipo de ejemplo válido." };
  if (raw.type === "order") {
    return {
      error: "Un ejemplo independiente no puede ser de ordenar: usa un ejercicio con ejemplo.",
    };
  }

  const title = text(raw.title);
  if (!title) return { error: "Escribe el título del ejemplo." };
  const prompt = text(raw.prompt);
  if (!prompt) return { error: "Escribe el enunciado del ejemplo." };
  const explanation = text(raw.explanation);

  const config = parseConfig(raw.type, raw.config, opts);
  if ("error" in config) return config;

  const steps = parseSteps(raw.steps, opts);
  if ("error" in steps) return steps;

  const hints = parseHints(raw.hints, opts);
  if ("error" in hints) return hints;

  return {
    value: {
      type: raw.type,
      title,
      prompt,
      config: config.value,
      steps: steps.value,
      hints: hints.value,
      explanation,
    },
  };
}

/**
 * DEC-07: el docente captura metadatos, no el texto final. El año vacío se
 * guarda como `null` y se publica como «s. f.».
 */
export function parseReferenceInput(raw: unknown): Parsed<ReferenceInput> {
  if (!isRecord(raw)) return { error: "La referencia tiene formato inválido." };

  if (raw.citation_text !== undefined && typeof raw.citation_text !== "string") {
    return { error: "La cita bibliográfica debe ser texto." };
  }
  const citation = text(raw.citation_text);
  if (citation) {
    if (citation.length > 10000) return { error: "La cita no puede superar 10 000 caracteres." };
    return { value: { authors: [], year: null, title: citation.slice(0, 200), source: "", edition: "", doi: "", url: "", citation_text: citation } };
  }

  let authors: string[] = [];
  if (raw.authors !== undefined && raw.authors !== null) {
    if (!Array.isArray(raw.authors)) return { error: "Los autores deben ser una lista." };
    for (const author of raw.authors) {
      if (typeof author !== "string") return { error: "Cada autor debe ser texto." };
    }
    authors = list(raw.authors).filter(Boolean);
  }
  if (authors.length === 0) return { error: "Agrega al menos un autor." };

  const title = text(raw.title);
  if (!title) return { error: "Escribe el título de la referencia." };

  let year: number | null = null;
  if (raw.year !== undefined && raw.year !== null && String(raw.year).trim() !== "") {
    year = Number(raw.year);
    if (!Number.isInteger(year) || year < 1000 || year > 2999) {
      return { error: "El año debe ser un entero de cuatro dígitos o quedar vacío." };
    }
  }

  const source = text(raw.source);
  const edition = text(raw.edition);
  const doi = text(raw.doi);
  const url = text(raw.url);
  if (url && !/^https?:\/\/\S+$/i.test(url)) {
    return { error: "La URL debe empezar por http:// o https://." };
  }
  if (doi && !/^10\.\S+\/\S+$/i.test(normalizedDoi(doi))) {
    return { error: "El DOI debe tener la forma 10.xxxx/número." };
  }

  return { value: { authors, year, title, source, edition, doi, url } };
}

function validateBlocks(content: unknown, lessonId: string): void {
  if (!Array.isArray(content)) {
    throw new Error(`Lección ${lessonId}: el contenido no es una lista.`);
  }
  for (const [index, block] of content.entries()) {
    const where = `Lección ${lessonId}, bloque ${index + 1}`;
    if (!isRecord(block) || typeof block.type !== "string") {
      throw new Error(`${where}: bloque inválido.`);
    }
    if (block.type === "p" || block.type === "h") {
      if (!text(block.text)) throw new Error(`${where}: texto vacío.`);
      continue;
    }
    if (block.type === "bullets" || block.type === "numbers") {
      if (!Array.isArray(block.items) || block.items.length === 0) {
        throw new Error(`${where}: lista vacía.`);
      }
      if (block.items.some((item) => !text(item))) {
        throw new Error(`${where}: elemento vacío.`);
      }
      continue;
    }
    if (block.type === "table") {
      if (!Array.isArray(block.header) || block.header.length === 0) {
        throw new Error(`${where}: tabla sin encabezados.`);
      }
      if (!Array.isArray(block.rows) || block.rows.length === 0) {
        throw new Error(`${where}: tabla sin filas.`);
      }
      if (block.header.some((cell) => !text(cell))) {
        throw new Error(`${where}: encabezado vacío.`);
      }
      for (const row of block.rows) {
        if (!Array.isArray(row) || row.length !== block.header.length) {
          throw new Error(`${where}: fila con columnas distintas.`);
        }
        if (row.some((cell) => !text(cell))) {
          throw new Error(`${where}: celda vacía.`);
        }
      }
      continue;
    }
    if (block.type === "image") {
      if (typeof block.mediaId !== "string" || !block.mediaId) {
        throw new Error(`${where}: imagen sin identificador.`);
      }
      if (!isImageMime(block.mime)) {
        throw new Error(`${where}: formato de imagen no permitido.`);
      }
      if (
        !Number.isInteger(block.width) ||
        !Number.isInteger(block.height) ||
        (block.width as number) < 1 ||
        (block.height as number) < 1 ||
        (block.width as number) > 10000 ||
        (block.height as number) > 10000
      ) {
        throw new Error(`${where}: dimensiones de imagen inválidas.`);
      }
      if (!text(block.alt)) {
        throw new Error(`${where}: texto alternativo vacío.`);
      }
      continue;
    }
    if (block.type === "video") {
      if (typeof block.url !== "string" || !youtubeVideoId(block.url)) {
        throw new Error(`${where}: enlace de video inválido.`);
      }
      if (!text(block.title)) {
        throw new Error(`${where}: título de video vacío.`);
      }
      continue;
    }
    throw new Error(`${where}: tipo desconocido.`);
  }
}

export type QuestionInput = {
  type: ActivityType;
  prompt: string;
  options: string[];
  answer: number;
  config: ExerciseConfig;
  explanation: string;
};

export function parseQuestionInput(
  raw: unknown,
  opts: Options = {},
): Parsed<QuestionInput> {
  if (!isRecord(raw)) return { error: "La pregunta tiene formato inválido." };
  if (!isActivityType(raw.type)) return { error: "Elige un tipo de pregunta válido." };

  const type = raw.type;
  const prompt = text(raw.prompt);
  if (!prompt) return { error: "Escribe el enunciado." };

  const options = opts.strict ? list(raw.options) : list(raw.options).filter(Boolean);
  const answer = raw.answer === undefined ? 0 : Number(raw.answer);
  if (!Number.isInteger(answer) || answer < 0) {
    return { error: type === "mcq" ? "Elige la opción correcta de la pregunta." : "Revisa la respuesta de la pregunta." };
  }
  const explanation = text(raw.explanation);

  if (type === "mcq") {
    if (options.length < 2) return { error: "La pregunta necesita al menos 2 opciones." };
    if (options.some((option) => !option)) return { error: "Hay una opción vacía." };
    if (new Set(options).size !== options.length) {
      return { error: "Las opciones no pueden repetirse." };
    }
    if (answer >= options.length) return { error: "La respuesta está fuera de rango." };
    return { value: { type, prompt, options, answer, config: {}, explanation } };
  }

  if (type === "order") {
    const orderError = assertOrder(options, "Orden");
    if (orderError) return { error: orderError };
    if (answer !== 0) return { error: "La respuesta debe ser 0." };
    return { value: { type, prompt, options, answer, config: {}, explanation } };
  }

  if (options.length !== 0) {
    return { error: `La pregunta ${type} no usa opciones.` };
  }
  if (answer !== 0) return { error: `La respuesta de ${type} debe ser 0.` };
  const config = parseConfig(type, raw.config ?? {}, opts);
  if ("error" in config) return config;

  return { value: { type, prompt, options, answer, config: config.value, explanation } };
}

function validateQuestion(question: CoreCourse["questions"][number]): void {
  const where = `Pregunta ${question.content_id}`;
  if (!isActivityType(question.type)) throw new Error(`${where}: tipo inválido.`);
  if (!text(question.prompt)) throw new Error(`${where}: enunciado vacío.`);

  if (question.type === "mcq") {
    const options = list(question.options);
    if (options.length < 2) throw new Error(`${where}: necesita al menos 2 opciones.`);
    if (options.some((option) => !option)) throw new Error(`${where}: opción vacía.`);
    if (new Set(options).size !== options.length) {
      throw new Error(`${where}: opciones repetidas.`);
    }
    if (
      !Number.isInteger(question.answer) ||
      question.answer < 0 ||
      question.answer >= options.length
    ) {
      throw new Error(`${where}: respuesta fuera de rango.`);
    }
    return;
  }

  if (question.type === "order") {
    const orderError = assertOrder(list(question.options), `Pregunta ${question.content_id}`);
    if (orderError) throw new Error(orderError);
    if (question.answer !== 0) throw new Error(`${where}: answer debe ser 0.`);
    return;
  }

  const config = parseConfig(question.type, question.config, { strict: true });
  if ("error" in config) throw new Error(`${where}: ${config.error}`);
}

/** Valida todo el catálogo antes de crear un release. */
export function validateCatalogForPublish(course: CoreCourse): void {
  const referenceIds = new Set<string>();
  for (const reference of course.references ?? []) {
    const parsed = parseReferenceInput(reference);
    if ("error" in parsed) {
      throw new Error(`Referencia ${reference.content_id}: ${parsed.error}`);
    }
    if (referenceIds.has(reference.content_id)) {
      throw new Error(`Referencia repetida: ${reference.content_id}`);
    }
    referenceIds.add(reference.content_id);
  }

  const assertLinks = (label: string, ids: string[] | undefined): void => {
    for (const id of ids ?? []) {
      if (!referenceIds.has(id)) {
        throw new Error(`${label}: referencia inexistente (${id}).`);
      }
    }
  };
  for (const lesson of course.lessons) {
    assertLinks(`Lección ${lesson.content_id}`, lesson.reference_content_ids);
  }
  for (const evaluation of course.evaluations) {
    assertLinks(`Evaluación ${evaluation.content_id}`, evaluation.reference_content_ids);
  }
  for (const question of course.questions) {
    assertLinks(`Pregunta ${question.content_id}`, question.reference_content_ids);
  }
  for (const exercise of course.exercises) {
    assertLinks(`Ejercicio ${exercise.content_id}`, exercise.reference_content_ids);
  }
  for (const example of course.examples) {
    assertLinks(`Ejemplo ${example.content_id}`, example.reference_content_ids);
  }

  for (const lesson of course.lessons) {
    validateBlocks(lesson.content, lesson.content_id);
  }

  for (const exercise of course.exercises) {
    const parsed = parseExerciseInput(
      {
        type: exercise.type,
        prompt: exercise.prompt,
        instructions: exercise.instructions,
        correctOrder: exercise.correct_order,
        config: exercise.config,
        explanation: exercise.explanation,
        example: exercise.example,
      },
      { strict: true },
    );
    if ("error" in parsed) throw new Error(`Ejercicio ${exercise.content_id}: ${parsed.error}`);
  }

  for (const example of course.examples) {
    const parsed = parseExampleInput(
      {
        type: example.type,
        title: example.title,
        prompt: example.prompt,
        config: example.config,
        steps: example.steps,
        hints: example.hints,
        explanation: example.explanation,
      },
      { strict: true },
    );
    if ("error" in parsed) throw new Error(`Ejemplo ${example.content_id}: ${parsed.error}`);
  }

  const evaluationsWithQuestions = new Set(
    course.questions.map((question) => question.evaluation_content_id),
  );
  const questionsByEvaluation = new Map<string, CoreCourse["questions"]>();
  for (const question of course.questions) {
    const questions = questionsByEvaluation.get(question.evaluation_content_id) ?? [];
    questions.push(question);
    questionsByEvaluation.set(question.evaluation_content_id, questions);
  }
  const exercisesById = new Map(course.exercises.map((exercise) => [exercise.content_id, exercise]));
  const exercisesByLesson = new Map<string, CoreCourse["exercises"]>();
  for (const exercise of course.exercises) {
    const exercises = exercisesByLesson.get(exercise.lesson_content_id) ?? [];
    exercises.push(exercise);
    exercisesByLesson.set(exercise.lesson_content_id, exercises);
  }
  for (const evaluation of course.evaluations) {
    if (!evaluationsWithQuestions.has(evaluation.content_id)) {
      throw new Error(
        `Evaluación ${evaluation.content_id}: necesita al menos una pregunta.`,
      );
    }
    if (
      evaluation.question_count !== EVALUATION_QUESTION_COUNT ||
      evaluation.exercise_count !== EVALUATION_EXERCISE_COUNT
    ) {
      throw new Error(
        `Evaluación ${evaluation.content_id}: debe configurarse con ${EVALUATION_QUESTION_COUNT} preguntas y ${EVALUATION_EXERCISE_COUNT} ejercicios.`,
      );
    }
    const questions = questionsByEvaluation.get(evaluation.content_id) ?? [];
    if (questions.length < evaluation.question_count) {
      throw new Error(
        `Evaluación ${evaluation.content_id}: requiere al menos ${evaluation.question_count} preguntas.`,
      );
    }
    const selectedIds = evaluation.exercise_content_ids ?? [];
    if (new Set(selectedIds).size !== selectedIds.length) {
      throw new Error(`Evaluación ${evaluation.content_id}: contiene ejercicios repetidos.`);
    }
    const candidates = selectedIds.length
      ? selectedIds.map((id) => {
          const exercise = exercisesById.get(id);
          if (!exercise || exercise.lesson_content_id !== evaluation.lesson_content_id) {
            throw new Error(`Evaluación ${evaluation.content_id}: ejercicio inexistente (${id}).`);
          }
          return exercise;
        })
      : exercisesByLesson.get(evaluation.lesson_content_id) ?? [];
    if (candidates.length < evaluation.exercise_count) {
      throw new Error(
        `Evaluación ${evaluation.content_id}: requiere al menos ${evaluation.exercise_count} ejercicios.`,
      );
    }
  }

  for (const question of course.questions) {
    validateQuestion(question);
  }
}
