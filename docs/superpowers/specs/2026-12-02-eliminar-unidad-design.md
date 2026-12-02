# Eliminar unidades y confirmar su creación

## Intención

Al crear una unidad desde la página del curso, confirmar que se creó y dejar el
formulario listo para otra. Poder eliminar una unidad duplicada o equivocada,
junto con su contenido, desde la misma página.

## Alcance

- `app/(panel)/cursos/[id]/unit-form.tsx`: mensaje de éxito tras crear.
- `app/(panel)/cursos/[id]/page.tsx`: botón Eliminar en las unidades propias.
- `app/(panel)/cursos/[id]/unit-edit-toggle.tsx`: botón Eliminar en la vista de estructura.
- `lib/actions/content.ts`: acción `deleteUnit`.
- `lib/content/unit-delete.ts`: borrado transaccional del contenido.
- Test DB del borrado.

## Reglas

- El alta ya limpia los campos y el borrador de `localStorage`; solo falta el aviso visible.
- El aviso `Unidad creada.` se muestra cuando la acción responde `ok` y el borrador está vacío; desaparece al escribir de nuevo.
- El aviso debe funcionar en altas consecutivas: el efecto depende del resultado completo de la acción, no solo de `ok`, porque dos altas seguidas vuelven a devolver `{ ok: true }`.
- Solo se pueden eliminar unidades de un curso editable y que pertenezcan a ese curso.
- Las unidades del curso base (`is_base`) no se pueden eliminar desde aquí; el botón se oculta en ambas vistas y el servidor también lo rechaza.
- El borrado es permanente y elimina evaluaciones, ejemplos, ejercicios, lecciones, subtemas y la unidad. Se confirma en un diálogo que indica cuántos subtemas se pierden.
- El borrado se hace en una transacción y en orden de dependencias para respetar `lessons.unit_id on delete restrict`.
- Las demás unidades conservan su número; si la eliminada no era la última, queda un hueco.
- No se tocan releases publicados: son snapshots inmutables.
- El aviso de cambios pendientes de los grupos no se actualiza con este borrado; el grupo debe publicarse manualmente.

## No objetivos

- Renumerar automáticamente las unidades restantes.
- Archivar/restaurar unidades.
- Eliminar subtemas o lecciones por separado.
- Cambiar el contrato de publicación.

## Enfoques considerados

1. **Archivar (`archived_at`)**: reversible y sin riesgo de FKs, pero deja la unidad y su número reservados. Se descartó porque el duplicado debe desaparecer y liberar el número.
2. **Borrar solo si está vacía**: seguro, pero no resuelve un duplicado con contenido. Se descartó.
3. **Borrado real transaccional (elegido)**: el botón Eliminar con confirmación y un helper testeable que limpia las dependencias antes de borrar la unidad.

## Implementación

- `lib/content/unit-delete.ts`: `deleteUnitContent(tx, courseId, unitId)` borra evaluaciones, ejemplos, ejercicios, lecciones, subtemas y la unidad.
- `lib/actions/content.ts`: `deleteUnit(formData)` valida el curso editable, rechaza el curso base, verifica la unidad y llama al helper dentro de una transacción; revalida `/cursos/[id]`.
- `delete-unit-button.tsx`: botón `Eliminar` + `ConfirmDialog`; recibe `courseId`, `unitId`, `unitTitle` y `topicCount`.
- Se renderiza en la vista normal junto a `MoveButtons` y en la vista de estructura junto a `Editar`.
- Test `lib/content/unit-delete.db.test.ts`: crea una unidad con contenido y otra unidad, borra la primera dentro de una transacción y comprueba que solo desaparece la primera; hace rollback.
