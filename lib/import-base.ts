import type postgres from "postgres";

import type { CoreCourse } from "./content/model";
import { buildLessonCode } from "./content/lesson-code";

type Sql = postgres.TransactionSql;

function required<T>(map: Map<string, T>, key: string, label: string): T {
  const value = map.get(key);
  if (!value) throw new Error(`Falta ${label}: ${key}`);
  return value;
}

function unique(values: string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`${label} repetido: ${value}`);
    seen.add(value);
  }
}

function validate(data: CoreCourse): void {
  if (data.schemaVersion !== 2) throw new Error("schemaVersion distinta de 2.");
  unique(data.units.map((unit) => unit.content_id), "Unidad");
  unique(data.lessons.map((lesson) => lesson.content_id), "Lección");
  unique(data.evaluations.map((evaluation) => evaluation.content_id), "Evaluación");
  unique(data.exercises.map((exercise) => exercise.content_id), "Ejercicio");
  unique(data.examples.map((example) => example.content_id), "Ejemplo");
  unique(data.questions.map((question) => question.content_id), "Pregunta");

  const units = new Set(data.units.map((unit) => unit.content_id));
  const lessons = new Set(data.lessons.map((lesson) => lesson.content_id));
  for (const lesson of data.lessons) {
    if (!units.has(lesson.unit_content_id)) {
      throw new Error(`La lección ${lesson.content_id} apunta a una unidad inexistente.`);
    }
  }
  for (const evaluation of data.evaluations) {
    if (!lessons.has(evaluation.lesson_content_id)) {
      throw new Error(`La evaluación ${evaluation.content_id} apunta a una lección inexistente.`);
    }
    if (!data.questions.some((question) => question.evaluation_content_id === evaluation.content_id)) {
      throw new Error(`La evaluación ${evaluation.content_id} no tiene preguntas.`);
    }
  }
  for (const exercise of data.exercises) {
    if (!lessons.has(exercise.lesson_content_id)) {
      throw new Error(`El ejercicio ${exercise.content_id} apunta a una lección inexistente.`);
    }
  }
  for (const example of data.examples) {
    if (!lessons.has(example.lesson_content_id)) {
      throw new Error(`El ejemplo ${example.content_id} apunta a una lección inexistente.`);
    }
  }
  const evaluations = new Set(data.evaluations.map((evaluation) => evaluation.content_id));
  for (const question of data.questions) {
    if (!evaluations.has(question.evaluation_content_id)) {
      throw new Error(`La pregunta ${question.content_id} apunta a una evaluación inexistente.`);
    }
  }
}

/**
 * Aplica el fixture al curso conservando los ids existentes de unidades, temas
 * y lecciones: `lesson_extras` y `class_content_changes` apuntan a ellos.
 * Solo borra los hijos (se recrean) y las filas que ya no están en el fixture.
 */
export async function applyCourseContent(
  tx: Sql,
  courseId: string,
  data: CoreCourse,
): Promise<void> {
  validate(data);

  const unitNumbers = new Map(data.units.map((unit) => [unit.content_id, unit.number]));
  const unitIds = new Map<string, string>();
  for (const unit of data.units) {
    const [row] = await tx<{ id: string }[]>`
      insert into units
        (course_id, content_id, number, title, description, difficulty, color, position)
      values
        (${courseId}, ${unit.content_id}, ${unit.number}, ${unit.title},
         ${unit.description}, ${unit.difficulty}, ${unit.color}, ${unit.position})
      on conflict (course_id, content_id) do update
        set number = excluded.number,
            title = excluded.title,
            description = excluded.description,
            difficulty = excluded.difficulty,
            color = excluded.color,
            position = excluded.position,
            archived_at = null
      returning id`;
    unitIds.set(unit.content_id, row.id);
  }

  const topicIds = new Map<string, string>();
  for (const lesson of data.lessons) {
    const unitId = required(unitIds, lesson.unit_content_id, "unidad");
    const [topic] = await tx<{ id: string }[]>`
      insert into topics (course_id, unit_id, content_id, title, summary, position)
      values
        (${courseId}, ${unitId}, ${`t-${lesson.content_id}`}, ${lesson.title}, '',
         ${lesson.position})
      on conflict (course_id, content_id) do update
        set unit_id = excluded.unit_id,
            title = excluded.title,
            summary = excluded.summary,
            position = excluded.position,
            archived_at = null
      returning id`;
    topicIds.set(lesson.content_id, topic.id);
  }

  const lessonIds = new Map<string, string>();
  for (const lesson of data.lessons) {
    const unitId = required(unitIds, lesson.unit_content_id, "unidad");
    const unitNumber = required(unitNumbers, lesson.unit_content_id, "unidad");
    const topicId = required(topicIds, lesson.content_id, "subtema");
    const code = buildLessonCode(unitNumber, lesson.position + 1, 1);
    const [row] = await tx<{ id: string }[]>`
      insert into lessons
        (course_id, unit_id, topic_id, content_id, code, title, eyebrow, body, code_sample,
         context_title, context_body, synthesis, content, position)
      values
        (${courseId}, ${unitId}, ${topicId},
         ${lesson.content_id}, ${code}, ${lesson.title}, ${lesson.eyebrow},
         ${lesson.body}, ${lesson.code_sample}, ${lesson.context_title},
         ${lesson.context_body}, ${tx.json(lesson.synthesis as never)},
         ${tx.json(lesson.content as never)}, ${lesson.position})
      on conflict (course_id, content_id) do update
        set unit_id = excluded.unit_id,
            topic_id = excluded.topic_id,
            code = excluded.code,
            title = excluded.title,
            eyebrow = excluded.eyebrow,
            body = excluded.body,
            code_sample = excluded.code_sample,
            context_title = excluded.context_title,
            context_body = excluded.context_body,
            synthesis = excluded.synthesis,
            content = excluded.content,
            position = excluded.position,
            archived_at = null
      returning id`;
    lessonIds.set(lesson.content_id, row.id);
  }

  // Las lecciones ya conservan su id; los hijos se recrean como antes.
  await tx`delete from questions where course_id = ${courseId}`;
  await tx`delete from examples where course_id = ${courseId}`;
  await tx`delete from exercises where course_id = ${courseId}`;
  await tx`delete from evaluations where course_id = ${courseId}`;

  const lessonByEvaluation = new Map<string, string>();
  const evaluationIds = new Map<string, string>();
  for (const [evaluationIndex, evaluation] of data.evaluations.entries()) {
    const lessonId = required(lessonIds, evaluation.lesson_content_id, "lección");
    const [row] = await tx<{ id: string }[]>`
      insert into evaluations
        (course_id, lesson_id, topic_id, content_id, title, description,
         question_count, exercise_count, position)
      values
        (${courseId}, ${lessonId},
         ${required(topicIds, evaluation.lesson_content_id, "subtema")},
         ${evaluation.content_id}, ${evaluation.title}, ${evaluation.description},
         ${evaluation.question_count}, ${evaluation.exercise_count}, ${evaluationIndex})
      returning id`;
    lessonByEvaluation.set(evaluation.content_id, evaluation.lesson_content_id);
    evaluationIds.set(evaluation.content_id, row.id);
  }

  for (const exercise of data.exercises) {
    await tx`insert into exercises
        (course_id, lesson_id, topic_id, content_id, type, prompt, instructions,
         correct_order, config, explanation, example, position)
      values
        (${courseId}, ${required(lessonIds, exercise.lesson_content_id, "lección")},
         ${required(topicIds, exercise.lesson_content_id, "subtema")},
         ${exercise.content_id}, ${exercise.type}, ${exercise.prompt}, ${exercise.instructions},
         ${tx.json(exercise.correct_order as never)}, ${tx.json(exercise.config as never)},
         ${exercise.explanation},
         ${exercise.example ? tx.json(exercise.example as never) : null}, ${exercise.position})`;
  }

  for (const example of data.examples) {
    await tx`insert into examples
        (course_id, lesson_id, topic_id, content_id, type, title, prompt, config, steps,
         hints, explanation, position)
      values
        (${courseId}, ${required(lessonIds, example.lesson_content_id, "lección")},
         ${required(topicIds, example.lesson_content_id, "subtema")},
         ${example.content_id}, ${example.type}, ${example.title}, ${example.prompt},
         ${tx.json(example.config as never)}, ${tx.json(example.steps as never)},
         ${tx.json(example.hints as never)}, ${example.explanation}, ${example.position})`;
  }

  for (const question of data.questions) {
    const lessonContentId = required(
      lessonByEvaluation,
      question.evaluation_content_id,
      "evaluación",
    );
    await tx`insert into questions
        (course_id, lesson_id, evaluation_id, content_id, type, prompt, options,
         answer, config, explanation, position)
      values
        (${courseId}, ${required(lessonIds, lessonContentId, "lección")},
         ${required(evaluationIds, question.evaluation_content_id, "evaluación")},
         ${question.content_id}, ${question.type}, ${question.prompt},
         ${tx.json(question.options as never)}, ${question.answer},
         ${tx.json(question.config as never)}, ${question.explanation},
         ${question.position})`;
  }

  await tx`
    insert into evaluation_exercises (evaluation_id, exercise_id)
    select e.id, selected.id
      from evaluations e
      join lateral (
        select x.id
          from exercises x
         where x.lesson_id = e.lesson_id
           and x.archived_at is null
         order by x.position, x.content_id
         limit e.exercise_count
      ) selected on true
     where e.course_id = ${courseId}
       and e.archived_at is null
    on conflict do nothing`;

  // Filas que ya no están en el fixture: primero hijos, luego padres.
  await tx`
    delete from lessons
     where course_id = ${courseId}
       and content_id not in (
         select value from jsonb_array_elements_text(
           ${tx.json(data.lessons.map((lesson) => lesson.content_id))}
         )
       )`;
  await tx`
    delete from topics
     where course_id = ${courseId}
       and content_id not in (
         select value from jsonb_array_elements_text(
           ${tx.json(data.lessons.map((lesson) => `t-${lesson.content_id}`))}
         )
       )`;
  await tx`
    delete from units
     where course_id = ${courseId}
       and content_id not in (
         select value from jsonb_array_elements_text(
           ${tx.json(data.units.map((unit) => unit.content_id))}
         )
       )`;
}
