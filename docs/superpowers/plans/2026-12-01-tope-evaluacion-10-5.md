# Tope de evaluación 10/5 — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Impedir que una evaluación del CMS tenga más de 10 preguntas o más de 5 ejercicios, tanto al construirla en `/contenido-extra` como al editarla en la página del curso.

**Architecture:** El tope se aplica en dos capas por cada flujo: la interfaz deshabilita la selección/alta al llegar al límite y el servidor rechaza el guardado por encima. Se reutilizan las constantes `EVALUATION_QUESTION_COUNT` y `EVALUATION_EXERCISE_COUNT`.

**Tech Stack:** Next.js 16, React 19, TypeScript, postgres.js, node:test + tsx.

**Spec:** `docs/superpowers/specs/2026-12-01-tope-evaluacion-10-5-design.md`

## Global Constraints

- Preguntas por evaluación: `EVALUATION_QUESTION_COUNT = 10`.
- Ejercicios por evaluación: `EVALUATION_EXERCISE_COUNT = 5`.
- La validación de publicación (`lib/content/validate.ts`) no cambia: conserva mínimos para no bloquear evaluaciones históricas.
- No se migran ni recortan datos existentes.
- Los mensajes de error van en español, con el mismo tono del CMS.

## Review Focus

- Una evaluación existente con más de 10 preguntas o 5 ejercicios debe poder editarse y reducirse al tope; no debe recortarse ni romperse sola.
- Con 10 preguntas seleccionadas, marcar una undécima no debe cambiar el estado ni enviar datos de más.
- Con 5 ejercicios marcados, marcar un sexto no debe cambiar el estado.
- El límite exacto (10 preguntas y 5 ejercicios) debe seguir guardando.
- Las validaciones de duplicados y preguntas incompletas deben seguir ejecutándose después del tope.

---

### Task 1: Tope en “Construir evaluación completa”

**Files:**
- Modify: `lib/content/evaluation-builder.ts`
- Test: `lib/content/evaluation-builder.test.ts`
- Modify: `app/(panel)/contenido-extra/evaluation-studio.tsx`

**Interfaces:**
- Consumes: `EVALUATION_QUESTION_COUNT`, `EVALUATION_EXERCISE_COUNT` de `lib/content/evaluation-policy.ts`.
- Produces: `parseCompleteEvaluation` sigue devolviendo `{ value } | { error }`; ahora rechaza `questionIds.length + questions.length > 10` y `exerciseIds.length > 5`.

- [ ] **Step 1: Escribir los tests que fallan**

En `lib/content/evaluation-builder.test.ts`, reemplazar el test “acepta bancos mayores al cupo…” por estos dos:

```ts
test("no habilita guardar al banco por un string", () => {
  const result = parseCompleteEvaluation({ ...input(), saveToBank: "true" });
  assert.ok("value" in result);
  assert.equal(result.value.saveToBank, false);
});

test("rechaza más de 10 preguntas y más de 5 ejercicios", () => {
  const tooManyQuestions = parseCompleteEvaluation({
    ...input(),
    questionIds: Array.from({ length: 10 }, (_, i) => `bank:q${i}`),
  });
  assert.ok("error" in tooManyQuestions);
  assert.match(tooManyQuestions.error, /10 preguntas/);

  const tooManyExercises = parseCompleteEvaluation({
    ...input(),
    exerciseIds: ["x1", "x2", "x3", "x4", "x5", "x6"],
  });
  assert.ok("error" in tooManyExercises);
  assert.match(tooManyExercises.error, /5 ejercicios/);
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `node --import tsx --test lib/content/evaluation-builder.test.ts`
Expected: FAIL; los dos casos “demasiados” devuelven `value` en vez de `error`.

- [ ] **Step 3: Implementar el tope en el parser**

En `lib/content/evaluation-builder.ts`, sustituir la comprobación de 200 por:

```ts
if (questionIds.length + data.questions.length > EVALUATION_QUESTION_COUNT) {
  return { error: `Selecciona como máximo ${EVALUATION_QUESTION_COUNT} preguntas.` };
}
if (exerciseIds.length > EVALUATION_EXERCISE_COUNT) {
  return { error: `Selecciona como máximo ${EVALUATION_EXERCISE_COUNT} ejercicios.` };
}
```

Mantener las comprobaciones de mínimo existentes; juntas dejan el conteo exacto.

- [ ] **Step 4: Verificar que pasan**

Run: `node --import tsx --test lib/content/evaluation-builder.test.ts`
Expected: PASS.

- [ ] **Step 5: Aplicar el tope en la UI del estudio**

En `app/(panel)/contenido-extra/evaluation-studio.tsx` (`CompleteEvaluationForm`):

- Añadir `const questionsFull = questionCount >= EVALUATION_QUESTION_COUNT;` y `const exercisesFull = exerciseIds.length >= EVALUATION_EXERCISE_COUNT;`.
- Cambiar `ready` a igualdad exacta: `questionCount === EVALUATION_QUESTION_COUNT && exerciseIds.length === EVALUATION_EXERCISE_COUNT && title.trim().length >= 3`.
- En `addQuestion`, antes de parsear: si `questionsFull`, `setError` con “La evaluación solo admite 10 preguntas.” y `return`.
- Deshabilitar el botón “Crear pregunta” y “Agregar a la evaluación” cuando `questionsFull`.
- En cada checkbox del banco: `disabled={!checked && questionsFull}` y en el `onChange`, ignorar si `checked && questionsFull`.
- En cada checkbox de ejercicios: `disabled={!checked && exercisesFull}` y en el `onChange`, ignorar si `checked && exercisesFull`.
- Actualizar textos: “Mínimo 10” → “Máximo 10”, “Mínimo 5” → “Máximo 5”, “Selecciona al menos 10” → “Selecciona exactamente 10”, “Elige al menos 5” → “Elige exactamente 5”, y los conteos a `{questionCount} de 10` / `{exerciseIds.length} de 5`.

- [ ] **Step 6: Verificar tipos, lint y tests**

Run: `npx tsc --noEmit`
Expected: sin errores.

Run: `npm run lint`
Expected: sin errores.

Run: `npm test`
Expected: todos los tests en verde.

- [ ] **Step 7: Commit**

```bash
git add lib/content/evaluation-builder.ts lib/content/evaluation-builder.test.ts "app/(panel)/contenido-extra/evaluation-studio.tsx"
git commit -m "feat: limitar evaluación a 10 preguntas y 5 ejercicios en el estudio"
```

---

### Task 2: Tope en el editor de la evaluación del curso

**Files:**
- Modify: `lib/actions/topics.ts` (`updateEvaluation`, `saveQuestion`)
- Modify: `app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/evaluation-edit-form.tsx`
- Modify: `app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/page.tsx`

**Interfaces:**
- Consumes: `EVALUATION_QUESTION_COUNT` y `EVALUATION_EXERCISE_COUNT` ya importados en `topics.ts`; la página importará el de preguntas.
- Produces: `updateEvaluation` rechaza más de 5 ejercicios; `saveQuestion` rechaza una pregunta nueva cuando ya hay 10.

- [ ] **Step 1: Rechazar el sexto ejercicio en el servidor**

En `updateEvaluation` (`lib/actions/topics.ts`), después de calcular `requested` y antes de consultar ejercicios:

```ts
if (requested.length > EVALUATION_EXERCISE_COUNT) {
  return { error: `Selecciona como máximo ${EVALUATION_EXERCISE_COUNT} ejercicios para la evaluación.` };
}
```

- [ ] **Step 2: Rechazar la undécima pregunta en el servidor**

En `saveQuestion`, dentro de la rama `else` que inserta una pregunta nueva y antes del `insert`:

```ts
const [questionTotal] = await db()<{ count: number }[]>`
  select count(*)::int as count from questions
   where evaluation_id = ${evaluation.id} and archived_at is null`;
if (questionTotal.count >= EVALUATION_QUESTION_COUNT) {
  return { error: `Esta evaluación ya tiene ${EVALUATION_QUESTION_COUNT} preguntas; elimina una para agregar otra.` };
}
```

No aplicar el tope cuando se edita una pregunta existente (`questionId` presente).

- [ ] **Step 3: Impedir el sexto ejercicio en el formulario**

En `evaluation-edit-form.tsx`:

- Añadir `const exercisesFull = exerciseIds.length >= EVALUATION_EXERCISE_COUNT;`.
- En `toggle`, si `checked && exercisesFull`, retornar sin cambiar el estado.
- En cada checkbox, `disabled={!exerciseIds.includes(exercise.content_id) && exercisesFull}`.
- Cambiar el texto “Elige al menos 5…” por “Elige exactamente 5…” y mostrar el conteo en la leyenda: `Banco de ejercicios para la evaluación ({exerciseIds.length}/5)`.

- [ ] **Step 4: Ocultar “Nueva pregunta” al llegar a 10**

En la página de la evaluación, importar `EVALUATION_QUESTION_COUNT` y, en el bloque de “Nueva pregunta”, renderizar el formulario solo si `questions.length < EVALUATION_QUESTION_COUNT`; si no, mostrar:

```tsx
<p className="hint">
  Esta evaluación ya tiene las {EVALUATION_QUESTION_COUNT} preguntas permitidas.
  Elimina una para agregar otra.
</p>
```

- [ ] **Step 5: Verificar tipos, lint y tests**

Run: `npx tsc --noEmit`
Expected: sin errores.

Run: `npm run lint`
Expected: sin errores.

Run: `npm test`
Expected: todos los tests en verde.

- [ ] **Step 6: Prueba manual del flujo**

Con `npm run dev`:

1. Crear una evaluación en `/contenido-extra` con 10 preguntas y 5 ejercicios: debe guardar.
2. Intentar seleccionar una pregunta o un ejercicio extra: el checkbox debe quedar deshabilitado y el conteo no debe subir.
3. En la página de una evaluación con 10 preguntas, el formulario “Nueva pregunta” no debe aparecer.
4. En una evaluación con 5 ejercicios marcados, el sexto checkbox debe quedar deshabilitado.
5. En una evaluación histórica con más de 10/5, desmarcar hasta el tope y guardar: debe guardar.

- [ ] **Step 7: Commit**

```bash
git add lib/actions/topics.ts "app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/evaluation-edit-form.tsx" "app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/page.tsx"
git commit -m "feat: limitar preguntas y ejercicios al editar una evaluación"
```
