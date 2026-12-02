import assert from "node:assert/strict";
import test, { after } from "node:test";

import { db } from "../db";

after(async () => {
  await db().end({ timeout: 5 });
});

test("todos los códigos de lección siguen unidad.subtema.lección", async () => {
  const mismatches = await db()`
    with expected as (
      select c.key as course_key, u.number as unit_number,
             t.position + 1 as topic_number,
             row_number() over (
               partition by l.topic_id
               order by l.position, l.code, l.id
             ) as lesson_number,
             l.code
        from lessons l
        join courses c on c.id = l.course_id
        join units u on u.id = l.unit_id
        join topics t on t.id = l.topic_id
       where l.archived_at is null
    )
    select course_key, unit_number, topic_number, lesson_number, code
      from expected
     where code <> unit_number || '.' || topic_number || '.' || lesson_number
     order by course_key, unit_number, topic_number, lesson_number
  `;
  assert.equal(mismatches.length, 0, JSON.stringify(mismatches));

  const duplicates = await db()`
    select c.key as course_key, l.code, count(*)::int as count
      from lessons l
      join courses c on c.id = l.course_id
     where l.archived_at is null
     group by c.key, l.code
    having count(*) > 1
     order by c.key, l.code
  `;
  assert.equal(duplicates.length, 0, JSON.stringify(duplicates));

  const positions = await db()`
    select c.key as course_key, l.topic_id, l.position, count(*)::int as count
      from lessons l
      join courses c on c.id = l.course_id
     where l.archived_at is null
     group by c.key, l.topic_id, l.position
    having count(*) > 1
     order by c.key, l.topic_id, l.position
  `;
  assert.equal(positions.length, 0, JSON.stringify(positions));
});
