import { getBaseCourseId } from "@/lib/access";
import { requireTeacher } from "@/lib/auth";
import { listEditableClasses } from "@/lib/classes";
import type { StudioGroup, StudioTopic, StudioUnit } from "@/lib/studio";
import { db } from "@/lib/db";

import { ContentStudio } from "./content-studio";

type StudioTopicRow = {
  id: string;
  course_id: string;
  title: string;
  unit_id: string;
  unit_number: number;
  unit_title: string;
};

type StudioUnitRow = {
  id: string;
  course_id: string;
  title: string;
  number: number;
};

export default async function ContenidoExtraPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string; topicId?: string }>;
}) {
  const teacher = await requireTeacher();
  const { classId, topicId } = await searchParams;

  const [classes, baseId] = await Promise.all([
    listEditableClasses(teacher),
    getBaseCourseId(),
  ]);

  const parentIds = [...new Set(classes.map((klass) => klass.course_id))];
  const parents = parentIds.length
    ? await db()<{ id: string; uses_base: boolean; owner_id: string | null; archived_at: Date | null }[]>`
        select id, uses_base, owner_id, archived_at from courses where id in ${db()(parentIds)}`
    : [];
  const usesBase = new Map(parents.map((parent) => [parent.id, parent.uses_base]));
  const canEditStructure = new Map(
    parents.map((parent) => [
      parent.id,
      !parent.archived_at && (teacher.role === "admin" || parent.owner_id === teacher.id),
    ]),
  );

  const scopes = new Map<string, string[]>();
  for (const klass of classes) {
    scopes.set(klass.id, [
      klass.course_id,
      ...(usesBase.get(klass.course_id) && baseId ? [baseId] : []),
    ]);
  }
  const sourceIds = [...new Set([...scopes.values()].flat())];

  const topicRows = sourceIds.length
    ? await db()<StudioTopicRow[]>`
        select t.id, t.course_id, t.title,
               t.unit_id, u.number as unit_number, u.title as unit_title
          from topics t
          join units u on u.id = t.unit_id
         where t.course_id in ${db()(sourceIds)}
           and t.archived_at is null
           and u.archived_at is null
         order by u.number, t.position, t.id`
    : [];
  const unitRows = sourceIds.length
    ? await db()<StudioUnitRow[]>`
        select id, course_id, number, title
          from units
         where course_id in ${db()(sourceIds)}
           and archived_at is null
         order by number, position, id`
    : [];

  const studioGroups: StudioGroup[] = classes.map((klass) => {
    const scope = new Set(scopes.get(klass.id) ?? [klass.course_id]);
    return {
      id: klass.id,
      name: klass.name,
      courseId: klass.content_course_id,
      sourceCourseId: klass.course_id,
      courseTitle: klass.course_title,
      canEditStructure: canEditStructure.get(klass.course_id) ?? false,
      units: unitRows
        .filter((unit) => scope.has(unit.course_id))
        .map(
          (unit): StudioUnit => ({
            id: unit.id,
            title: unit.title,
            number: unit.number,
            courseId: unit.course_id,
          }),
        ),
      topics: topicRows
        .filter((topic) => scope.has(topic.course_id))
        .map(
          (topic): StudioTopic => ({
            id: topic.id,
            title: topic.title,
            unitId: topic.unit_id,
            unitNumber: topic.unit_number,
            unitTitle: topic.unit_title,
          }),
        ),
    };
  });

  const selectedClass = classes.find((klass) => klass.id === classId);

  return (
    <div className="studio-page">
      <ContentStudio
        groups={studioGroups}
        initialGroupId={selectedClass?.id}
        initialTopicId={topicId}
      />
    </div>
  );
}
