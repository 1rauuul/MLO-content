import assert from "node:assert/strict";
import test from "node:test";

import { buildLessonCode, renumberLessonCodes } from "./lesson-code";

test("construye el código con unidad, subtema y lección", () => {
  assert.equal(buildLessonCode(1, 1, 1), "1.1.1");
  assert.equal(buildLessonCode(1, 1, 3), "1.1.3");
  assert.equal(buildLessonCode(2, 2, 10), "2.2.10");
});

test("renumera por posición y usa código e id como desempate", () => {
  assert.deepEqual(
    renumberLessonCodes(
      [
        { id: "b", position: 1, code: "1.2.2" },
        { id: "a", position: 0, code: "1.2.1" },
        { id: "c", position: 1, code: "1.2.3" },
      ],
      1,
      2,
    ),
    [
      { id: "a", code: "1.2.1" },
      { id: "b", code: "1.2.2" },
      { id: "c", code: "1.2.3" },
    ],
  );
});
