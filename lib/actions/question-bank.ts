"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { resolveContentTargets, topicScopeForCourse } from "@/lib/access";
import { requireTeacher } from "@/lib/auth";
import { db } from "@/lib/db";
import { EVALUATION_EXERCISE_COUNT, EVALUATION_QUESTION_COUNT } from "@/lib/content/evaluation-policy";
import { parseCompleteEvaluation } from "@/lib/content/evaluation-builder";
import { parseQuestionInput } from "@/lib/content/validate";
import type { CoreExercise } from "@/lib/content/model";
import type { StudioQuestion, StudioResources } from "@/lib/studio";
import { uniqueStudioExercises, uniqueStudioQuestions } from "@/lib/studio";

export type BankResult = { ok?: boolean; error?: string; evaluationId?: string };

function json(form: FormData): unknown {
  try { return JSON.parse(String(form.get("data") ?? "")); } catch { return null; }
}

async function authorizedTargets(form: FormData) {
  const teacher = await requireTeacher();
  const classIds = [...new Set(form.getAll("classIds").map(String).filter(Boolean))];
  const targets = await resolveContentTargets(teacher, classIds, String(form.get("courseId") ?? ""), String(form.get("topicId") ?? ""));
  if ("error" in targets) return { error: targets.error };
  if (classIds.length && targets.length !== classIds.length) return { error: "Uno de los grupos no está disponible para editar." };
  return { teacher, targets };
}

async function resources(scope: Exclude<Awaited<ReturnType<typeof authorizedTargets>>, { error: string }>): Promise<StudioResources> {
  const scopes = await Promise.all(scope.targets.map((target) => topicScopeForCourse(target.course)));
  const courseIds = [...new Set(scopes.flat())];
  const topicId = scope.targets[0].topicId;
  const [bank, existing, exercises] = await Promise.all([
    db()<Omit<StudioQuestion, "source">[]>`
      select id, type, prompt, options, answer, config, explanation from question_bank
       where topic_id = ${topicId} and teacher_id = ${scope.teacher.id}
       order by created_at desc, id`,
    db()<Omit<StudioQuestion, "source">[]>`
      select q.id, q.type, q.prompt, q.options, q.answer, q.config, q.explanation
        from questions q join evaluations e on e.id = q.evaluation_id
       where e.topic_id = ${topicId} and e.course_id in ${db()(courseIds)}
         and q.course_id = e.course_id and q.archived_at is null and e.archived_at is null
       order by e.title, q.position, q.id`,
    db()<StudioResources["exercises"]>`
      select id, type, prompt, instructions, config, correct_order, explanation from exercises
       where topic_id = ${topicId} and course_id in ${db()(courseIds)} and archived_at is null
       order by position, id`,
  ]);
  return {
    questions: uniqueStudioQuestions([...bank.map((q) => ({ ...q, id: `bank:${q.id}`, source: "bank" as const })), ...existing.map((q) => ({ ...q, id: `evaluation:${q.id}`, source: "evaluation" as const }))]),
    exercises: uniqueStudioExercises(exercises),
  };
}

export async function loadStudioResources(form: FormData): Promise<StudioResources> {
  const scope = await authorizedTargets(form);
  if ("error" in scope) return { questions: [], exercises: [], error: scope.error };
  try { return await resources(scope); } catch {
    return { questions: [], exercises: [], error: "No pudimos cargar el banco. Intenta actualizarlo en unos momentos." };
  }
}

export async function saveBankQuestion(_prev: BankResult, form: FormData): Promise<BankResult> {
  const scope = await authorizedTargets(form);
  if ("error" in scope) return { error: scope.error };
  const parsed = parseQuestionInput(json(form), { normalize: true, strict: true });
  if ("error" in parsed) return { error: parsed.error };
  const question = parsed.value;
  try {
    await db()`insert into question_bank (teacher_id, topic_id, type, prompt, options, answer, config, explanation)
      values (${scope.teacher.id}, ${scope.targets[0].topicId}, ${question.type}, ${question.prompt},
              ${db().json(question.options)}, ${question.answer}, ${db().json(question.config)}, ${question.explanation})`;
  } catch { return { error: "No se pudo guardar la pregunta. Tu contenido sigue en el editor; inténtalo de nuevo." }; }
  revalidatePath("/contenido-extra");
  return { ok: true };
}

export async function createCompleteEvaluation(_prev: BankResult, form: FormData): Promise<BankResult> {
  const scope = await authorizedTargets(form);
  if ("error" in scope) return { error: scope.error };
  const parsed = parseCompleteEvaluation(json(form));
  if ("error" in parsed) return { error: parsed.error };
  const input = parsed.value;
  try {
    const available = await resources(scope);
    const selectedQuestions = input.questionIds.map((id) => available.questions.find((q) => q.id === id || q.sourceIds?.includes(id)));
    if (selectedQuestions.some((q) => !q)) return { error: "Una pregunta ya no está disponible. Actualiza el banco y revisa tu selección." };
    const selectedExercises = input.exerciseIds.map((id) => available.exercises.find((x) => x.id === id || x.sourceIds?.includes(id)));
    if (selectedExercises.some((x) => !x)) return { error: "Un ejercicio no pertenece al subtema o ya no está disponible." };
    if (new Set(selectedQuestions.map((q) => q!.id)).size !== selectedQuestions.length || new Set(selectedExercises.map((x) => x!.id)).size !== selectedExercises.length) return { error: "La selección contiene copias de una misma pregunta o ejercicio. Selecciona reactivos diferentes." };
    const questions = [...selectedQuestions, ...input.questions].map((q) => parseQuestionInput(q, { normalize: true, strict: true }));
    if (questions.some((q) => "error" in q)) return { error: "Revisa las preguntas seleccionadas: una de ellas está incompleta." };
    const exercises = await db()<(CoreExercise & { id: string; course_id: string })[]>`
      select id, course_id, content_id, type, prompt, instructions, correct_order, config, explanation, example
        from exercises where id in ${db()(input.exerciseIds)} and archived_at is null`;
    if (exercises.length !== input.exerciseIds.length) return { error: "Un ejercicio dejó de estar disponible. Actualiza la selección." };
    let firstId = "";
    await db().begin(async (tx) => {
      // La escritura es atómica para todos los grupos: no quedan evaluaciones a medias.
      if (input.saveToBank) for (const q of input.questions) {
        await tx`insert into question_bank (teacher_id, topic_id, type, prompt, options, answer, config, explanation)
          values (${scope.teacher.id}, ${scope.targets[0].topicId}, ${q.type}, ${q.prompt}, ${tx.json(q.options)}, ${q.answer}, ${tx.json(q.config)}, ${q.explanation})`;
      }
      for (const target of scope.targets) {
        const [next] = await tx<{ position: number }[]>`select coalesce(max(position), -1) + 1 as position from evaluations where topic_id = ${target.topicId} and course_id = ${target.course.id}`;
        const [evaluation] = await tx<{ id: string }[]>`
          insert into evaluations (course_id, lesson_id, topic_id, content_id, title, description, question_count, exercise_count, position)
          values (${target.course.id}, ${null}, ${target.topicId}, ${`ev-${randomUUID()}`}, ${input.title}, ${input.description}, ${EVALUATION_QUESTION_COUNT}, ${EVALUATION_EXERCISE_COUNT}, ${next.position}) returning id`;
        if (!firstId) firstId = evaluation.id;
        for (const [index, parsedQuestion] of questions.entries()) {
          if (!("value" in parsedQuestion)) throw new Error("Invalid question");
          const q = parsedQuestion.value;
          await tx`insert into questions (course_id, lesson_id, evaluation_id, content_id, type, prompt, options, answer, config, explanation, position)
            values (${target.course.id}, ${null}, ${evaluation.id}, ${`q-${index + 1}`}, ${q.type}, ${q.prompt}, ${tx.json(q.options)}, ${q.answer}, ${tx.json(q.config)}, ${q.explanation}, ${index})`;
        }
        for (const exercise of exercises) {
          let exerciseId = exercise.id;
          // Cada release de grupo contiene sus ejercicios. Copiar los heredados
          // evita referencias a ejercicios que no existen en ese release.
          if (exercise.course_id !== target.course.id) {
            const [copy] = await tx<{ id: string }[]>`
              insert into exercises (course_id, lesson_id, topic_id, content_id, type, prompt, instructions, correct_order, config, explanation, example, position)
              values (${target.course.id}, ${null}, ${target.topicId}, ${`x-${randomUUID()}`}, ${exercise.type}, ${exercise.prompt}, ${exercise.instructions}, ${tx.json(exercise.correct_order)}, ${tx.json(exercise.config)}, ${exercise.explanation}, ${exercise.example ? tx.json(exercise.example) : null}, ${0}) returning id`;
            exerciseId = copy.id;
          }
          await tx`insert into evaluation_exercises (evaluation_id, exercise_id) values (${evaluation.id}, ${exerciseId})`;
        }
      }
    });
    revalidatePath("/contenido-extra");
    for (const target of scope.targets) revalidatePath(`/cursos/${target.course.id}`);
    return { ok: true, evaluationId: firstId };
  } catch { return { error: "No se pudo guardar la evaluación. No se guardaron cambios parciales; revisa el banco e inténtalo de nuevo." }; }
}
