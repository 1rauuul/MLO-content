# Tope de 10 preguntas y 5 ejercicios por evaluación

## Intención

Al construir o editar una evaluación desde el CMS, no permitir más de 10 preguntas
ni más de 5 ejercicios. Hoy solo existen mínimos (10/5) y el máximo técnico es
200/200, por eso se puede guardar una evaluación de 16 elementos.

## Alcance

- `/contenido-extra` → “Construir evaluación completa”: selección del banco,
  preguntas nuevas y ejercicios.
- Página de la evaluación del curso: alta de preguntas una a una y selección de
  ejercicios.

## Reglas

- Una evaluación guardada desde el CMS queda con **exactamente 10 preguntas y 5
  ejercicios**. El mínimo ya era 10/5, así que el tope convierte ambos en exactos.
- La interfaz impide seleccionar o crear de más y muestra el conteo.
- El servidor rechaza cualquier guardado por encima del tope; la UI no es la
  única defensa.
- Las evaluaciones existentes con más de 10/5 no se migran ni se recortan, y su
  publicación no se bloquea. Si se vuelven a guardar desde el editor, deben
  quedar en 10/5.
- La validación de publicación (`lib/content/validate.ts`) conserva los mínimos:
  no se aplica el tope a datos históricos.

## No objetivos

- Cambiar el contrato v3 ni la app MLO.
- Migrar evaluaciones existentes.
- Cambiar la política por intento (sigue siendo 10 preguntas y 5 ejercicios).

## Enfoques considerados

1. **Solo UI**: barato, pero evitable con una petición manual. Rechazado.
2. **Solo servidor**: seguro, pero deja seleccionar de más y fallar hasta guardar.
   Rechazado.
3. **UI + servidor en ambos flujos** (elegido): la defensa más pequeña que cumple,
   reutilizando las constantes de política existentes.

## Implementación

- Reutilizar `EVALUATION_QUESTION_COUNT` y `EVALUATION_EXERCISE_COUNT` de
  `lib/content/evaluation-policy.ts`.
- `lib/content/evaluation-builder.ts`: rechazar más de 10 preguntas o más de 5
  ejercicios; el límite 200/200 desaparece.
- `app/(panel)/contenido-extra/evaluation-studio.tsx`: deshabilitar checkboxes,
  “Crear pregunta” y “Agregar a la evaluación” al llegar al tope; actualizar
  textos y el estado `ready` a igualdad exacta.
- `lib/actions/topics.ts` (`updateEvaluation` y `saveQuestion`): rechazar un sexto
  ejercicio y una undécima pregunta nueva.
- `app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/evaluation-edit-form.tsx`:
  impedir marcar un sexto ejercicio.
- `app/(panel)/cursos/[id]/temas/[topicId]/evaluaciones/[evaluationId]/page.tsx`:
  ocultar el formulario de nueva pregunta al llegar a 10.
- Tests: actualizar `lib/content/evaluation-builder.test.ts` (el caso que hoy
  acepta 12 preguntas pasa a esperar error) y añadir los casos de 11 preguntas y
  6 ejercicios.
