import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { validateRelease } from "./contract-v3";
import type { CoreCourse } from "./model";
import {
  accessControlEnabled,
  buildAuthorizedCourseList,
  buildV3Release,
  canAccessCourse,
  computeEmpty,
  type CourseCandidate,
} from "./v3";
import { buildX02Fixtures } from "./x02-fixtures";

const fixtures = join(process.cwd(), "docs/contracts/fixtures/x02");
const readJson = (file: string): unknown =>
  JSON.parse(readFileSync(join(fixtures, file), "utf8"));

function candidate(overrides: Partial<CourseCandidate>): CourseCandidate {
  return {
    catalogId: "demo",
    title: "Curso",
    level: "Fundamental",
    icon: "code",
    status: "published",
    usesBase: false,
    isBase: false,
    hasAccess: false,
    version: 1,
    hash: "a".repeat(64),
    publishedAt: "2026-11-06T00:00:00.000Z",
    empty: true,
    ...overrides,
  };
}

test("el release v3 de X-02 es metadata válida y sin jerarquía", () => {
  const { manifest } = buildX02Fixtures();
  const result = validateRelease(manifest);
  if (!result.ok) assert.fail(result.error);

  assert.deepEqual(manifest.units, []);
  assert.deepEqual(manifest.topics, []);
  assert.deepEqual(manifest.lessons, []);
  assert.deepEqual(manifest.exercises, []);
  assert.deepEqual(manifest.examples, []);
  assert.deepEqual(manifest.evaluations, []);
  assert.deepEqual(manifest.questions, []);
  assert.equal(manifest.kind, "course");
  assert.equal(manifest.releaseId, "demo-1");
});

test("los fixtures x02 se generan con los mismos builders", () => {
  const expected = buildX02Fixtures();
  assert.deepEqual(readJson("manifest-empty.json"), expected.manifest);
  assert.deepEqual(readJson("course-list.json"), expected.courseList);
});

test("acceso: un curso adicional siempre exige concesión", () => {
  assert.equal(
    canAccessCourse({
      isBase: false,
      status: "published",
      hasGrant: true,
      accessControlOn: false,
    }),
    true,
  );
  assert.equal(
    canAccessCourse({
      isBase: false,
      status: "published",
      hasGrant: false,
      accessControlOn: false,
    }),
    false,
  );
});

test("acceso: el base respeta el flag de piloto", () => {
  assert.equal(
    canAccessCourse({
      isBase: true,
      status: "published",
      hasGrant: false,
      accessControlOn: false,
    }),
    true,
  );
  assert.equal(
    canAccessCourse({
      isBase: true,
      status: "published",
      hasGrant: false,
      accessControlOn: true,
    }),
    false,
  );
  assert.equal(
    canAccessCourse({
      isBase: true,
      status: "published",
      hasGrant: true,
      accessControlOn: true,
    }),
    true,
  );
  assert.equal(accessControlEnabled("on"), true);
  assert.equal(accessControlEnabled(undefined), false);
});

test("borradores y despublicados no se exponen aunque tengan acceso", () => {
  for (const status of ["draft", "unpublished"] as const) {
    assert.equal(
      canAccessCourse({
        isBase: false,
        status,
        hasGrant: true,
        accessControlOn: false,
      }),
      false,
    );
  }
});

test("la lista omite borradores, despublicados y cursos sin concesión", () => {
  const response = buildAuthorizedCourseList(
    [
      candidate({ catalogId: "base", isBase: true, hasAccess: false }),
      candidate({ catalogId: "granted", hasAccess: true }),
      candidate({ catalogId: "no-grant", hasAccess: false }),
      candidate({ catalogId: "draft", status: "draft", hasAccess: true }),
      candidate({ catalogId: "hidden", status: "unpublished", hasAccess: true }),
      candidate({ catalogId: "no-meta", version: null, hash: null, publishedAt: null }),
    ],
    false,
  );

  assert.deepEqual(
    response.courses.map((course) => course.catalogId),
    ["base", "granted"],
  );
  assert.equal(response.schemaVersion, 3);
});

test("ids de preguntas únicos entre evaluaciones del mismo subtema", () => {
  const course: CoreCourse = {
    schemaVersion: 2,
    title: "Curso",
    units: [
      {
        content_id: "u1",
        number: 1,
        title: "Unidad",
        description: "",
        difficulty: "Fundamental",
        color: "blue",
        position: 0,
      },
    ],
    topics: [
      {
        content_id: "t1",
        unit_content_id: "u1",
        title: "Subtema",
        summary: "",
        position: 0,
      },
    ],
    lessons: [],
    evaluations: [
      {
        content_id: "ev1",
        lesson_content_id: "",
        topic_content_id: "t1",
        title: "Evaluación 1",
        description: "",
        question_count: 1,
        exercise_count: 0,
        position: 0,
      },
      {
        content_id: "ev2",
        lesson_content_id: "",
        topic_content_id: "t1",
        title: "Evaluación 2",
        description: "",
        question_count: 1,
        exercise_count: 0,
        position: 1,
      },
    ],
    exercises: [],
    examples: [],
    questions: [
      {
        content_id: "q-1",
        evaluation_content_id: "ev1",
        type: "mcq",
        prompt: "Pregunta 1",
        options: ["Correcta", "Distractor"],
        answer: 0,
        config: {},
        explanation: "",
        position: 0,
      },
      {
        content_id: "q-1",
        evaluation_content_id: "ev2",
        type: "mcq",
        prompt: "Pregunta 2",
        options: ["Correcta", "Distractor"],
        answer: 0,
        config: {},
        explanation: "",
        position: 0,
      },
    ],
  };

  const release = buildV3Release({
    catalogId: "g",
    courseId: "c",
    version: 1,
    publishedAt: "2026-11-30T00:00:00.000Z",
    title: course.title,
    baseRef: null,
    course,
  });
  const result = validateRelease(release);
  if (!result.ok) assert.fail(result.error);

  const built = release as unknown as {
    questions: { id: string }[];
    evaluations: { questionIds: string[] }[];
  };
  const ids = built.questions.map((question) => question.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(built.evaluations[0].questionIds, ["g-q-1"]);
  assert.deepEqual(built.evaluations[1].questionIds, ["g-ev2-q-1"]);
});

test("empty distingue curso base y curso con referencia al base", () => {
  assert.equal(
    computeEmpty({ isBase: true, usesBase: false, ownLessons: 0, baseLessons: 3 }),
    true,
  );
  assert.equal(
    computeEmpty({ isBase: false, usesBase: true, ownLessons: 0, baseLessons: 3 }),
    false,
  );
  assert.equal(
    computeEmpty({ isBase: false, usesBase: true, ownLessons: 0, baseLessons: 0 }),
    true,
  );
  assert.equal(
    computeEmpty({ isBase: false, usesBase: false, ownLessons: 0, baseLessons: 3 }),
    true,
  );
  assert.equal(
    computeEmpty({ isBase: false, usesBase: false, ownLessons: 1, baseLessons: 3 }),
    false,
  );
});
