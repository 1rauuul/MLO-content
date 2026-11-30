import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { db } from "./db";
import type { BibliographyEntry } from "./content/bibliography";
import type { CoreReference } from "./content/model";
import { apa7Text } from "./content/references";

type Kind = "lesson" | "example" | "exercise";
const links = {
  lesson: { table: "lesson_references", column: "lesson_id" },
  example: { table: "example_references", column: "example_id" },
  exercise: { table: "exercise_references", column: "exercise_id" },
} as const;

/** Call only after authorizing the containing course/element. */
export async function loadBibliography(kind: Kind, elementId: string, courseId: string): Promise<BibliographyEntry[]> {
  const sql = db();
  const { table, column } = links[kind];
  const rows = await sql<(CoreReference & { id: string })[]>`
    select r.* from content_references r
    join ${sql(table)} l on l.reference_id = r.id
    where l.${sql(column)} = ${elementId} and r.course_id = ${courseId}
      and r.archived_at is null order by r.content_id`;
  return rows.map((row) => ({ id: row.content_id, text: apa7Text(row) }));
}

/** Runs inside the content save transaction; never modifies a shared citation. */
export async function saveBibliography(tx: TransactionSql, kind: Kind, elementId: string, courseId: string, entries: BibliographyEntry[] | undefined): Promise<boolean> {
  const { table, column } = links[kind];
  if (entries === undefined) {
    const existing = await tx`select 1 from ${tx(table)} l
      join content_references r on r.id = l.reference_id
      where l.${tx(column)} = ${elementId} and r.course_id = ${courseId}
        and r.archived_at is null limit 1`;
    return existing.length > 0;
  }
  const ids: string[] = [];
  for (const entry of entries) {
    // Reuse only a citation from this course whose displayed text is unchanged.
    const matches = entry.id ? await tx<(CoreReference & { id: string })[]>`
      select * from content_references where course_id = ${courseId}
        and content_id = ${entry.id} and archived_at is null` : [];
    let id = matches[0] && apa7Text(matches[0]) === entry.text ? matches[0].id : undefined;
    if (!id) {
      const [created] = await tx<{ id: string }[]>`insert into content_references
        (course_id, content_id, title, citation_text)
        values (${courseId}, ${`ref-${randomUUID()}`}, ${entry.text.slice(0, 200)}, ${entry.text}) returning id`;
      id = created.id;
    }
    if (!ids.includes(id)) ids.push(id);
  }
  await tx`delete from ${tx(table)} where ${tx(column)} = ${elementId}`;
  for (const id of ids) {
    await tx`insert into ${tx(table)} (${tx(column)}, reference_id) values (${elementId}, ${id})`;
  }
  return ids.length > 0;
}
