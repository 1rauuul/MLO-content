import Link from "next/link";

import { BackLink } from "@/app/(panel)/back-link";
import { MoveButtons } from "@/app/(panel)/move-buttons";
import { moveTopic, moveUnit } from "@/lib/actions/content";
import { archive } from "@/lib/actions/publish";
import { canEditCourse, getBaseCourseId, getCourseForRead } from "@/lib/access";
import { requireTeacher } from "@/lib/auth";
import { UNIT_COLOR_LABELS } from "@/lib/content/unit-colors";
import { editorCourseIds } from "@/lib/content/x03";
import { db } from "@/lib/db";
import { backTo } from "@/lib/navigation";

import { CreateTopicForm } from "./create-topic-form";
import { SaveCourseForm } from "./save-course-form";
import { StopPropagation } from "./stop-propagation";
import { TopicContentLink } from "./topic-content-link";
import { TopicEditForm } from "./temas/[topicId]/topic-edit-form";
import { CreateUnitForm } from "./unit-form";
import { DeleteUnitButton } from "./delete-unit-button";
import { UnitEditToggle } from "./unit-edit-toggle";

type UnitRow = {
  id: string;
  course_id: string;
  number: number;
  title: string;
  description: string;
  difficulty: string;
  color: string;
};

type TopicRow = {
  id: string;
  course_id: string;
  unit_id: string;
  title: string;
  summary: string;
  position: number;
};

type ClassRow = {
  id: string;
  name: string;
  course_id: string;
  content_course_id: string | null;
};

const UNIT_COLOR_SWATCH: Record<string, string> = {
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  orange: "bg-orange-500",
  rose: "bg-rose-500",
  teal: "bg-teal-500",
};

export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ volver?: string | string[]; vista?: string | string[] }>;
}) {
  const teacher = await requireTeacher();
  const { id } = await params;
  const { volver, vista } = await searchParams;

  const course = await getCourseForRead(teacher, id);
  const canEdit = canEditCourse(teacher, course);
  const isArchived = Boolean(course.archived_at);
  const isStructure = vista === "estructura";
  const back = backTo(volver);
  const [coreId] = editorCourseIds(
    course.is_group,
    course.uses_base,
    course.id,
    await getBaseCourseId(),
  );
  const [units, topics, assignedGroups] = await Promise.all([
    db()<UnitRow[]>`
    select id, course_id, number, title, description, difficulty, color
      from units
     where course_id in (${course.id}, ${coreId})
       and archived_at is null
     order by number, position, id`,
    db()<TopicRow[]>`
    select id, course_id, unit_id, title, summary, position
      from topics
     where course_id in (${course.id}, ${coreId})
       and archived_at is null
     order by position, id`,
    db()<ClassRow[]>`
      select id, name, course_id, content_course_id
        from classes
       where (course_id = ${course.id} or content_course_id = ${course.id})
         and archived_at is null
       order by name`,
  ]);

  const contentGroups = assignedGroups.filter((group) =>
    course.is_group ? group.content_course_id === course.id : group.course_id === course.id,
  );
  const contentGroup =
    contentGroups.find((group) => group.content_course_id) ?? contentGroups[0];

  return (
    <div className="space-y-6">
      <header>
        <BackLink href={back ?? "/mis-cursos"}>
          {back ? "Volver al grupo" : "Mis cursos"}
        </BackLink>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="page-title">{course.title}</h1>
          {course.is_group && <span className="badge badge-neutral">Grupo</span>}
          {isStructure && <span className="badge badge-neutral">Estructura</span>}
          {!canEdit && <span className="badge badge-warning">Solo lectura</span>}
          {canEdit && !course.is_group && !isArchived && !isStructure && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {!course.is_base && (
                <form action={archive}>
                  <input type="hidden" name="courseId" value={course.id} />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    Archivar
                  </button>
                </form>
              )}
              <SaveCourseForm courseId={course.id} />
            </div>
          )}
        </div>
        {course.description && <p className="page-lead">{course.description}</p>}
      </header>

      {!isStructure && (
        <div
          className={
            canEdit && !isArchived ? "grid gap-6 lg:grid-cols-2 lg:items-start" : ""
          }
        >
          {canEdit && !isArchived && <CreateUnitForm courseId={course.id} />}

          <details className="card group overflow-hidden">
            <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
              <div>
                <h2 className="text-sm font-semibold text-ink">Grupos asignados</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Estos grupos dependen de este curso para su contenido.
                </p>
              </div>
              {canEdit && !isArchived && (
                <StopPropagation className="ml-auto">
                  <Link
                    href={`/grupos?courseId=${encodeURIComponent(course.id)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Crear grupo
                  </Link>
                </StopPropagation>
              )}
              <span
                className={`flex shrink-0 items-center gap-2 pt-0.5 text-xs tabular-nums text-ink-muted ${
                  canEdit && !isArchived ? "" : "ml-auto"
                }`}
              >
                {assignedGroups.length}{" "}
                {assignedGroups.length === 1 ? "grupo" : "grupos"}
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </summary>

            <div className="border-t border-line px-5 pb-5">
              {assignedGroups.length === 0 ? (
                <div className="empty mt-3">
                  <p>Todavía no hay grupos asignados a este curso.</p>
                  {canEdit && !isArchived && (
                    <Link
                      href={`/grupos?courseId=${encodeURIComponent(course.id)}`}
                      className="btn btn-primary btn-sm mt-3"
                    >
                      Crear grupo
                    </Link>
                  )}
                </div>
              ) : (
                <ul className="mt-1 max-h-64 divide-y divide-line overflow-y-auto">
                  {assignedGroups.map((group) => (
                    <li
                      key={group.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <Link
                        href={`/grupos/${group.id}`}
                        className="text-ink-soft underline-offset-4 hover:underline"
                      >
                        {group.name}
                      </Link>
                      {group.content_course_id === course.id && (
                        <span className="text-xs text-ink-faint">Contenido propio</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        </div>
      )}

      {units.length === 0 ? (
        <p className="empty">Este curso todavía no tiene unidades.</p>
      ) : (
        <div className="space-y-4">
          {units.map((unit) => {
            const unitTopics = topics.filter((topic) => topic.unit_id === unit.id);
            const isCore = unit.course_id !== course.id;
            const colorLabel = UNIT_COLOR_LABELS[unit.color as keyof typeof UNIT_COLOR_LABELS] ?? unit.color;
            const colorSwatch = UNIT_COLOR_SWATCH[unit.color] ?? UNIT_COLOR_SWATCH.blue;

            return (
              <details
                key={unit.id}
                className="card group overflow-hidden"
                data-empty-unit={
                  canEdit && !isArchived && !isCore && unitTopics.length === 0
                    ? "true"
                    : undefined
                }
                open={canEdit && !isArchived && !isCore && unitTopics.length === 0 ? true : undefined}
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
                  <span className="text-ink-faint transition-transform group-open:rotate-90" aria-hidden="true">
                    ▸
                  </span>
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface-soft font-mono text-xs font-medium text-ink-soft ring-1 ring-line">
                    {unit.number}
                  </span>
                  <h2 className="text-sm font-semibold text-ink">{unit.title}</h2>
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
                    <span className={`size-2 rounded-full ${colorSwatch}`} aria-hidden="true" />
                    {unit.difficulty} · {colorLabel}
                  </span>
                  {isCore && <span className="text-[11px] text-ink-faint">Contenido base</span>}
                  <span className="text-xs text-ink-faint">
                    {unitTopics.length} {unitTopics.length === 1 ? "subtema" : "subtemas"}
                  </span>
                  {isStructure && canEdit && !isArchived && !isCore && (
                    <StopPropagation className="ml-auto">
                      <MoveButtons
                        action={moveUnit}
                        fields={{ courseId: course.id, unitId: unit.id }}
                      />
                    </StopPropagation>
                  )}
                </summary>

                <div className="border-t border-line px-5 pb-5">
                  {isStructure ? (
                    !isCore && canEdit && !isArchived ? (
                      <UnitEditToggle
                        courseId={course.id}
                        unit={{
                          id: unit.id,
                          title: unit.title,
                          description: unit.description,
                        }}
                        topicCount={unitTopics.length}
                        canDelete={!course.is_base}
                      />
                    ) : (
                      unit.description && (
                        <p className="mt-3 text-sm text-ink-muted">{unit.description}</p>
                      )
                    )
                  ) : (
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                      {unit.description && (
                        <p className="text-sm text-ink-muted">{unit.description}</p>
                      )}
                      {canEdit && !isArchived && !isCore && (
                        <div className="flex flex-wrap items-center gap-2">
                          <MoveButtons
                            action={moveUnit}
                            fields={{ courseId: course.id, unitId: unit.id }}
                          />
                          {!course.is_base && (
                            <DeleteUnitButton
                              courseId={course.id}
                              unitId={unit.id}
                              unitTitle={unit.title}
                              topicCount={unitTopics.length}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {unitTopics.length > 0 && (
                    <ul className="mt-4 divide-y divide-line border-t border-line">
                      {unitTopics.map((topic, index) => {
                        const own = topic.course_id === course.id;
                        const canEditTopic = canEdit && !isArchived && own;
                        return isStructure && canEditTopic ? (
                          <li key={topic.id}>
                            <details className="group/topic">
                              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-surface [&::-webkit-details-marker]:hidden">
                                <span className="min-w-0 text-ink-soft">
                                  <span className="mr-2 font-mono text-xs text-ink-faint">
                                    {unit.number}.{index + 1}
                                  </span>
                                  {topic.title}
                                </span>
                                <span className="flex flex-wrap items-center gap-2">
                                  <StopPropagation>
                                    <MoveButtons
                                      action={moveTopic}
                                      fields={{ courseId: course.id, topicId: topic.id }}
                                    />
                                  </StopPropagation>
                                  <span className="flex items-center gap-1 text-xs text-ink-faint">
                                    Editar
                                    <svg
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      className="size-3.5 transition-transform group-open/topic:rotate-180"
                                      aria-hidden="true"
                                    >
                                      <path d="m6 9 6 6 6-6" />
                                    </svg>
                                  </span>
                                </span>
                              </summary>
                              <div className="px-2 pb-3">
                                <TopicEditForm
                                  courseId={course.id}
                                  topic={{
                                    id: topic.id,
                                    title: topic.title,
                                    summary: topic.summary,
                                  }}
                                />
                              </div>
                            </details>
                          </li>
                        ) : (
                          <li
                            key={topic.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                          >
                            <span className="min-w-0 text-ink-soft">
                              <span className="mr-2 font-mono text-xs text-ink-faint">
                                {unit.number}.{index + 1}
                              </span>
                              {topic.title}
                            </span>
                            <span className="flex flex-wrap items-center gap-2">
                              {canEdit && !isArchived && contentGroup && !isStructure && (
                                <TopicContentLink
                                  topicId={topic.id}
                                  topicTitle={topic.title}
                                  classId={contentGroup.id}
                                />
                              )}
                              {canEditTopic && (
                                <MoveButtons
                                  action={moveTopic}
                                  fields={{ courseId: course.id, topicId: topic.id }}
                                />
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {unitTopics.length === 0 && canEdit && !isArchived && !isCore && (
                    <p className="mt-3 text-xs text-ink-muted">
                      Esta unidad no tiene subtemas; usa el formulario de abajo.
                    </p>
                  )}
                  {canEdit && !isArchived && !isStructure && <CreateTopicForm courseId={course.id} unitId={unit.id} />}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
