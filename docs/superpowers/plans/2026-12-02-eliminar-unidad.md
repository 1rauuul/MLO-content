# Eliminar unidades — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Confirmar visualmente el alta de una unidad y permitir eliminar una unidad propia con todo su contenido desde la página del curso.

**Architecture:** La confirmación es un aviso de estado en el formulario existente. El borrado usa un helper transaccional (`deleteUnitContent`) que limpia las dependencias en orden antes de borrar la unidad, y una acción de servidor protegida por las mismas comprobaciones de acceso que el resto del curso. La UI solo muestra el botón para unidades editables y no base.

**Tech Stack:** Next.js 16, React 19, TypeScript, postgres.js, node:test + tsx.

**Spec:** `docs/superpowers/specs/2026-12-02-eliminar-unidad-design.md`

## Global Constraints

- El borrado es permanente y no tiene deshacer.
- Nunca se eliminan unidades del curso base (`courses.is_base`).
- La unidad debe pertenecer al curso indicado (`units.course_id = course.id`).
- El borrado respeta `lessons.unit_id on delete restrict`: primero se borran las dependencias, después la unidad.
- Las demás unidades conservan su número; no se renumera.
- Los mensajes al usuario van en español, con el mismo tono del CMS.
- Los releases publicados no se modifican.

## Review Focus

- Una unidad con subtemas, lecciones, ejercicios, evaluaciones y preguntas se borra sin violar FKs y sin dejar filas huérfanas.
- Una unidad de otro curso o del curso base no se borra con una petición manual.
- El aviso `Unidad creada.` no se queda pegado mientras se escribe la siguiente unidad.
- Crear una unidad después de borrar la última reutiliza el número libre.
- El borrado no altera otras unidades ni los releases publicados.

---

### Task 1: Aviso de unidad creada

**Files:**
- Modify: `app/(panel)/cursos/[id]/unit-form.tsx`

**Interfaces:**
- Consumes: `state.ok` de `useActionState` y `hasDraft(draft)` ya existentes.
- Produces: sin nuevas interfaces.

- [ ] **Step 1: Añadir el aviso de éxito**

En `app/(panel)/cursos/[id]/unit-form.tsx`, después del botón de submit y antes de la nota de campo obligatorio, añadir:

```tsx
{state.ok && !hasDraft(draft) && (
  <p className="form-ok" role="status">Unidad creada.</p>
)}
```

El formulario ya limpia `draft` y `localStorage` en el efecto de `state.ok`. La dependencia del efecto debe ser el objeto `state` completo: dos altas seguidas vuelven a devolver `{ ok: true }` y `state.ok` no cambia, así que una dependencia de solo `ok` no limpia la segunda.

- [ ] **Step 2: Verificar lint**

Run: `npm run lint`
Expected: sin errores.

- [ ] **Step 3: Prueba manual**

Con `npm run dev`, en `/cursos/[id]`:

1. Crear una unidad: debe aparecer `Unidad creada.` y los campos deben quedar vacíos.
2. Empezar a escribir otra unidad: el aviso debe desaparecer.

- [ ] **Step 4: Commit**

```bash
git add "app/(panel)/cursos/[id]/unit-form.tsx"
git commit -m "feat: confirmar el alta de una unidad"
```

---

### Task 2: Helper transaccional de borrado + test DB

**Files:**
- Create: `lib/content/unit-delete.ts`
- Create: `lib/content/unit-delete.db.test.ts`
- Modify: `package.json` (`test:db`)

**Interfaces:**
- Produces: `deleteUnitContent(tx: postgres.TransactionSql, courseId: string, unitId: string): Promise<void>`.
- Consumes: nada de tareas anteriores.

- [ ] **Step 1: Escribir el test que falla**

Crear `lib/content/unit-delete.db.test.ts`:

```ts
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
```

- [ ] **Step 2: Verificar que falla**

Run: `node --env-file=.env.local --import tsx --test lib/content/unit-delete.db.test.ts`
Expected: FAIL porque `./unit-delete` no existe.

- [ ] **Step 3: Implementar el helper**

Crear `lib/content/unit-delete.ts`:

```ts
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
```

- [ ] **Step 4: Verificar que pasa**

Run: `node --env-file=.env.local --import tsx --test lib/content/unit-delete.db.test.ts`
Expected: PASS.

- [ ] **Step 5: Añadir el test al script DB**

En `package.json`, añadir `lib/content/unit-delete.db.test.ts` al final de la lista de `test:db`.

- [ ] **Step 6: Commit**

```bash
git add lib/content/unit-delete.ts lib/content/unit-delete.db.test.ts package.json
git commit -m "test: cubrir el borrado transaccional de unidades"
```

---

### Task 3: Acción y botón para eliminar unidades

**Files:**
- Modify: `lib/actions/content.ts`
- Create: `app/(panel)/cursos/[id]/delete-unit-button.tsx`
- Modify: `app/(panel)/cursos/[id]/page.tsx`
- Modify: `app/(panel)/cursos/[id]/unit-edit-toggle.tsx`

**Interfaces:**
- Consumes: `deleteUnitContent(tx, courseId, unitId)` de Task 2.
- Produces: `deleteUnit(formData: FormData): Promise<void>`; `DeleteUnitButton` con props `{ courseId: string; unitId: string; unitTitle: string; topicCount: number }`.

- [ ] **Step 1: Añadir la acción de servidor**

En `lib/actions/content.ts`:

1. Importar `deleteUnitContent` desde `@/lib/content/unit-delete`.
2. Añadir después de `updateUnit`:

```ts
export async function deleteUnit(formData: FormData): Promise<void> {
  const teacher = await requireTeacher();
  const courseId = String(formData.get("courseId") ?? "");
  const unitId = String(formData.get("unitId") ?? "");
  const course = await requireEditableCourse(teacher, courseId);

  if (course.is_base) return;

  await db().begin(async (tx) => {
    const [unit] = await tx<{ id: string }[]>`
      select id from units
       where id = ${unitId} and course_id = ${course.id}
       limit 1`;
    if (!unit) return;
    await deleteUnitContent(tx, course.id, unitId);
  });

  revalidatePath(`/cursos/${courseId}`);
}
```

- [ ] **Step 2: Crear el botón con confirmación**

Crear `app/(panel)/cursos/[id]/delete-unit-button.tsx`:

```tsx
"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/app/(panel)/confirm-dialog";
import { deleteUnit } from "@/lib/actions/content";

export function DeleteUnitButton({
  courseId,
  unitId,
  unitTitle,
  topicCount,
}: {
  courseId: string;
  unitId: string;
  unitTitle: string;
  topicCount: number;
}) {
  const [open, setOpen] = useState(false);
  const content =
    topicCount === 0
      ? "La unidad no tiene subtemas."
      : `Se eliminarán también ${topicCount} ${
          topicCount === 1 ? "subtema" : "subtemas"
        } y todo su contenido.`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-danger btn-sm"
      >
        Eliminar
      </button>
      {open && (
        <ConfirmDialog
          open
          title="Eliminar unidad"
          description={`¿Eliminar «${unitTitle}»? ${content} Esta acción no se puede deshacer.`}
          action={deleteUnit}
          hiddenFields={{ courseId, unitId }}
          confirmLabel="Eliminar unidad"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
```

- [ ] **Step 3: Mostrar el botón en la vista normal**

En `app/(panel)/cursos/[id]/page.tsx`:

1. Importar `DeleteUnitButton`.
2. En la rama que no es `isStructure`, dentro del condicional `canEdit && !isArchived && !isCore`, envolver `MoveButtons` y el botón en un contenedor flex y añadir:

```tsx
<DeleteUnitButton
  courseId={course.id}
  unitId={unit.id}
  unitTitle={unit.title}
  topicCount={unitTopics.length}
/>
```

Renderizar el botón solo si `!course.is_base`; `MoveButtons` se conserva igual.

- [ ] **Step 4: Mostrar el botón en la vista de estructura**

En `app/(panel)/cursos/[id]/unit-edit-toggle.tsx`:

1. Importar `DeleteUnitButton`.
2. Añadir `topicCount` y `canDelete` a las props.
3. En la fila del botón `Editar`, envolver `Editar` y `DeleteUnitButton` en un contenedor `ml-auto flex flex-wrap items-center gap-2` y pasar `courseId`, `unit.id`, `unit.title` y `topicCount`; renderizar `DeleteUnitButton` solo si `canDelete`.
4. En `page.tsx`, pasar `topicCount={unitTopics.length}` y `canDelete={!course.is_base}` al `UnitEditToggle`.

- [ ] **Step 5: Verificar tipos, lint y tests**

Run: `npx tsc --noEmit`
Expected: sin errores.

Run: `npm run lint`
Expected: sin errores.

Run: `npm test`
Expected: todos los tests en verde.

- [ ] **Step 6: Prueba manual del borrado**

Con `npm run dev`:

1. Crear una unidad duplicada; abrir su tarjeta y pulsar `Eliminar`: debe aparecer el diálogo con el título y la advertencia.
2. Confirmar: la unidad desaparece y la página se revalida.
3. Eliminar una unidad con un subtema y una lección: no debe dar error de FK y el contenido debe desaparecer.
4. Abrir una unidad del curso base: no debe mostrar `Eliminar`.
5. Crear una unidad después de borrar la última: debe tomar el número libre.

- [ ] **Step 7: Commit**

```bash
git add lib/actions/content.ts "app/(panel)/cursos/[id]/delete-unit-button.tsx" "app/(panel)/cursos/[id]/page.tsx" "app/(panel)/cursos/[id]/unit-edit-toggle.tsx"
git commit -m "feat: eliminar unidades con su contenido"
```
