/** Código visible de lección: unidad.subtema.lección. */
export function buildLessonCode(
  unitNumber: number,
  topicNumber: number,
  lessonNumber: number,
): string {
  return `${unitNumber}.${topicNumber}.${lessonNumber}`;
}

export interface LessonCodeSource {
  id: string;
  position: number;
  code: string;
}

/** Códigos nuevos para las lecciones de un subtema, en el orden visible. */
export function renumberLessonCodes(
  lessons: LessonCodeSource[],
  unitNumber: number,
  topicNumber: number,
): { id: string; code: string }[] {
  return [...lessons]
    .sort(
      (a, b) =>
        a.position - b.position ||
        a.code.localeCompare(b.code) ||
        a.id.localeCompare(b.id),
    )
    .map((lesson, index) => ({
      id: lesson.id,
      code: buildLessonCode(unitNumber, topicNumber, index + 1),
    }));
}
