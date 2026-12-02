import type postgres from "postgres";

type Transaction = postgres.TransactionSql;

/**
 * Borra la unidad y su contenido. El orden respeta las FKs: las actividades y
 * lecciones primero, luego los subtemas, y al final la unidad.
 */
export async function deleteUnitContent(
  tx: Transaction,
  courseId: string,
  unitId: string,
): Promise<void> {
  await tx`
    delete from evaluations
     where topic_id in (
       select id from topics where unit_id = ${unitId} and course_id = ${courseId}
     )`;
  await tx`
    delete from examples
     where topic_id in (
       select id from topics where unit_id = ${unitId} and course_id = ${courseId}
     )`;
  await tx`
    delete from exercises
     where topic_id in (
       select id from topics where unit_id = ${unitId} and course_id = ${courseId}
     )`;
  await tx`
    delete from lessons
     where unit_id = ${unitId}
        or topic_id in (
          select id from topics where unit_id = ${unitId} and course_id = ${courseId}
        )`;
  await tx`
    delete from topics
     where unit_id = ${unitId} and course_id = ${courseId}`;
  await tx`
    delete from units
     where id = ${unitId} and course_id = ${courseId}`;
}
