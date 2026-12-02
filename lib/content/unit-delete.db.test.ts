import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

import { db } from "../db";
import { deleteUnitContent } from "./unit-delete";

after(async () => {
  await db().end({ timeout: 5 });
});

test("deleteUnitContent borra la unidad con su contenido y respeta las demás", async () => {
  await assert.rejects(
    db().begin(async (tx) => {
      const [teacher] = await tx<{ id: string }[]>`
        insert into teachers (name, email, password_hash, role, activated_at)
        values ('Delete unit test', ${`delete-unit-${randomUUID()}@test.dev`},
                'scrypt$test$test', 'maestro', now())
        returning id`;
      const [course] = await tx<{ id: string }[]>`
        insert into courses (key, title, owner_id, uses_base)
        values (${randomUUID().slice(0, 5)}, 'Curso de prueba', ${teacher.id}, false)
        returning id`;
      const [unit] = await tx<{ id: string }[]>`
        insert into units (course_id, content_id, number, title, difficulty, color)
        values (${course.id}, 'u1', 1, 'Unidad 1', 'Fundamental', 'blue')
        returning id`;
      const [keptUnit] = await tx<{ id: string }[]>`
        insert into units (course_id, content_id, number, title, difficulty, color)
        values (${course.id}, 'u2', 2, 'Unidad 2', 'Fundamental', 'blue')
        returning id`;
      const [topic] = await tx<{ id: string }[]>`
        insert into topics (course_id, unit_id, content_id, title)
        values (${course.id}, ${unit.id}, 't-1', 'Subtema 1')
        returning id`;
      const [keptTopic] = await tx<{ id: string }[]>`
        insert into topics (course_id, unit_id, content_id, title)
        values (${course.id}, ${keptUnit.id}, 't-2', 'Subtema 2')
        returning id`;
      const [lesson] = await tx<{ id: string }[]>`
        insert into lessons (course_id, unit_id, topic_id, content_id, code, title)
        values (${course.id}, ${unit.id}, ${topic.id}, 'l1', '1.1.1', 'Lección')
        returning id`;
      await tx`
        insert into exercises (course_id, lesson_id, topic_id, content_id, type, prompt)
        values (${course.id}, ${lesson.id}, ${topic.id}, 'x1', 'fill', 'Ejercicio')`;
      const [evaluation] = await tx<{ id: string }[]>`
        insert into evaluations (course_id, lesson_id, topic_id, content_id, title)
        values (${course.id}, ${lesson.id}, ${topic.id}, 'e1', 'Evaluación')
        returning id`;
      await tx`
        insert into questions (course_id, evaluation_id, content_id, type, prompt)
        values (${course.id}, ${evaluation.id}, 'q1', 'mcq', 'Pregunta')`;

      await deleteUnitContent(tx, course.id, unit.id);

      const goneUnit = await tx<{ id: string }[]>`
        select id from units where id = ${unit.id}`;
      assert.equal(goneUnit.length, 0, "la unidad debe borrarse");

      const goneTopics = await tx<{ count: number }[]>`
        select count(*)::int as count from topics where unit_id = ${unit.id}`;
      assert.equal(goneTopics[0].count, 0, "los subtemas deben borrarse");

      const remaining = await tx<{ count: number }[]>`
        select (
          (select count(*) from lessons where unit_id = ${unit.id}) +
          (select count(*) from exercises where topic_id = ${topic.id}) +
          (select count(*) from evaluations where topic_id = ${topic.id}) +
          (select count(*) from questions where evaluation_id = ${evaluation.id})
        )::int as count`;
      assert.equal(remaining[0].count, 0, "el contenido debe borrarse");

      const [kept] = await tx<{ id: string }[]>`
        select id from units where id = ${keptUnit.id}`;
      assert.ok(kept, "la otra unidad debe conservarse");

      const [keptTopicRow] = await tx<{ id: string }[]>`
        select id from topics where id = ${keptTopic.id}`;
      assert.ok(keptTopicRow, "el subtema de la otra unidad debe conservarse");

      throw new Error("rollback de la prueba");
    }),
    /rollback de la prueba/,
  );
});
