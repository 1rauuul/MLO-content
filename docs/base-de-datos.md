# Base de datos

## 1. Fuente de verdad

El esquema vigente está en `supabase/migrations/` y se aplica en orden con:

```bash
npm run db:migrate -- --status
npm run db:migrate
```

Cada archivo se ejecuta en una transacción y queda registrado en
`schema_migrations`. No edites una migración ya aplicada: crea una nueva.

PostgreSQL 16 o 17. `lib/db.ts`:

- Lee `DATABASE_URL`.
- Mantiene un máximo de 5 conexiones por proceso.
- Usa `prepare: false` porque el pooler de Supabase en modo transacción no admite
  prepared statements.
- Fuerza `ssl: "require"`.

`DATABASE_URL_DIRECT` aparece en `.env.example`, pero el código actual no la lee.
`db:migrate` usa `DATABASE_URL`; para migrar usa una conexión directa o un pooler con
soporte para transacciones.

## 2. RLS y rol de aplicación

Todas las tablas de negocio tienen RLS activado y **sin políticas**. Esto impide que
la API pública de Supabase (`anon`, `authenticated`) lea o escriba directamente.

La aplicación necesita un rol que:

- Sea propietario de las tablas, o
- Tenga `BYPASSRLS`.

Un `GRANT SELECT` no basta. En Supabase, el rol `postgres` cumple esta condición.
En PostgreSQL propio hay que crear un rol equivalente y no exponer la base a Internet.

## 3. Diagrama lógico

```mermaid
erDiagram
  teachers ||--o{ sessions : "teacher_id"
  teachers ||--o{ teacher_tokens : "teacher_id"
  teachers ||--o{ courses : "owner_id"
  teachers ||--o{ classes : "teacher_id"
  teachers ||--o{ lesson_extras : "teacher_id"
  teachers ||--o{ class_invitations : "created_by"

  courses ||--o{ units : "course_id"
  units ||--o{ topics : "unit_id"
  topics ||--o{ lessons : "topic_id"
  topics ||--o{ exercises : "topic_id"
  topics ||--o{ examples : "topic_id"
  topics ||--o{ evaluations : "topic_id"
  evaluations ||--o{ questions : "evaluation_id"
  evaluations ||--o{ evaluation_exercises : "evaluation_id"
  exercises ||--o{ evaluation_exercises : "exercise_id"

  courses ||--o{ releases : "course_id"
  courses ||--o{ releases_v3 : "course_id"
  courses ||--o{ course_access : "course_id"
  students ||--o{ course_access : "student_id"

  classes ||--o{ class_members : "class_id"
  students ||--o{ class_members : "student_id"
  classes ||--o{ class_releases : "class_id"
  classes ||--o{ class_releases_v3 : "class_id"
  classes ||--o{ class_invitations : "class_id"
  classes ||--o{ extra_classes : "class_id"
  lesson_extras ||--o{ extra_classes : "extra_id"

  students ||--o| student_accounts : "student_id"
  students ||--o{ student_sessions : "student_id"
  students ||--o| student_progress : "student_id"
  students ||--o{ student_link_codes : "student_id"
  students ||--o{ student_password_resets : "student_id"
```

## 4. Identidad y sesiones

| Tabla | Propósito | Datos clave |
|---|---|---|
| `teachers` | Cuentas del panel | `email` único, `role` (`admin`/`maestro`), `password_hash`, `activated_at` |
| `sessions` | Sesión web | `token_hash` (PK), `teacher_id`, `expires_at` |
| `teacher_tokens` | Invitación y recuperación | `purpose`, `token_hash`, `expires_at`, `used_at`, `revoked_at`, `sent_at` |
| `students` | Identidad estable | `external_key` único, `name` |
| `student_accounts` | Cuenta en nube | `username` único, `email` opcional único, `password_hash` |
| `student_sessions` | Bearer de alumno | `token_hash` (PK), `expires_at` (30 días) |
| `student_auth_attempts` | Límite de login de alumno | `username`, `created_at` |
| `student_link_codes` | Vincular cuenta local | `code_hash`, `expires_at`, `attempts`, `used_at` |
| `student_password_resets` | Recuperación de alumno | `code_hash`, `expires_at`, `attempts`, `used_at` |
| `auth_rate_limits` | Rate limit de auth/join | `scope`, `key`, `created_at` |

Reglas:

- Nunca se guarda el token en claro; solo SHA-256.
- `teachers` pendiente tiene `password_hash = ''` y `activated_at = null`.
- La recuperación y las invitaciones reemplazan el token pendiente anterior.
- Los códigos de vinculación y recuperación tienen límite de intentos y vencimiento.
- `student_accounts.email` es opcional hasta que el alumno lo agrega desde MLO.

## 5. Contenido editorial

| Tabla | Propósito | Relaciones |
|---|---|---|
| `courses` | Curso base, curso propio o curso interno de grupo | `owner_id`, `is_base`, `is_group`, `uses_base`, `status`, `archived_at` |
| `units` | Unidad | `course_id`, `number`, `position`, `color`, `archived_at` |
| `topics` | Subtema | `unit_id`, `course_id`, `position`, `archived_at` |
| `lessons` | Contenido de lectura | `unit_id`, `topic_id`, `code`, `content` JSONB |
| `exercises` | Ejercicio | `topic_id`; `lesson_id` nullable por compatibilidad |
| `examples` | Ejemplo independiente | `topic_id`; `lesson_id` nullable |
| `evaluations` | Evaluación de un subtema | `topic_id`, `position`; `lesson_id` nullable |
| `questions` | Pregunta | `evaluation_id`; `lesson_id` nullable |
| `evaluation_exercises` | Selección de ejercicios | PK `(evaluation_id, exercise_id)` |
| `question_bank` | Preguntas reutilizables | `teacher_id`, `topic_id`; no se publica por separado |
| `content_references` | Bibliografía estructurada | `course_id`, `content_id` |
| `lesson_references`, `evaluation_references`, etc. | Vínculo bibliografía-elemento | Una tabla por tipo |

Notas:

- `course_id` está denormalizado en el contenido para filtros y cascadas.
- `content_id` es el ID estable que viaja al release. La PK UUID es interna.
- `archived_at` es borrado lógico; los publicadores excluyen filas archivadas.
- `position` da orden determinista y evita cambios de hash artificiales.
- `units.color` admite `blue`, `violet`, `green`, `amber`, `orange`, `rose`, `teal`.
- `evaluations` ya no está limitada a una por lección; el modelo vigente permite N
  evaluaciones por subtema.

### `content` de una lección

`lessons.content` es un arreglo de bloques. Los tipos válidos y sus reglas están en
`lib/content.ts` y `lib/content/validate.ts`: párrafo, subtítulo, lista, tabla, imagen
y video de YouTube. Las imágenes se publican con URL firmada.

## 6. Grupos y alumnos

| Tabla | Propósito | Datos clave |
|---|---|---|
| `classes` | Aula del docente | `teacher_id`, `course_id`, `content_course_id`, `join_code`, `capacity`, `archived_at` |
| `class_members` | Membresía | `(class_id, student_id)` PK, `course_id`, `active`, `joined_at` |
| `class_invitations` | Invitación de alumno | `class_id`, `course_id`, `email`, `token_hash`, estados y entrega |
| `lesson_extras` | Aportación legacy por lección | `teacher_id`, `lesson_id`, `type`, `payload` |
| `extra_classes` | Asignación del extra | `(extra_id, class_id)` |
| `course_access` | Autorización explícita | `(course_id, student_id)`, `granted_by` |
| `class_content_changes` | Cambios pendientes por subtema | `(class_id, topic_id)`, `changed_at` |

Reglas:

- `classes.course_id` es el curso padre; `content_course_id` es el curso interno del
  grupo, donde se guarda el contenido propio.
- Un estudiante puede estar en grupos de varios cursos, pero solo en **una clase
  activa por curso**.
- Unirse a una clase concede `course_access` al curso padre y al base.
- Salir retira el acceso concedido por la clase si no quedan otras membresías y el
  acceso no lo concedió un docente.
- `class_invitations` usa tokens de un solo uso, vence a los 3 días y tiene un límite
  de 10 intentos de reclamo.
- `lesson_extras` sigue existiendo para contenido extra histórico; el editor nuevo
  también usa el curso interno del grupo (`content_course_id`).

## 7. Releases

| Tabla | Contenido | Estado |
|---|---|---|
| `releases` | Release v2 histórico del curso | Se sigue escribiendo por compatibilidad; no se sirve por API |
| `releases_v3` | Release v3 del curso | Fuente de `/catalogs/{id}/manifest` |
| `class_releases` | Snapshot v2 histórico del grupo | Usado por piezas internas y datos antiguos |
| `class_releases_v3` | Release v3 del grupo | Fuente de `/classes/{code}/release` |

Cada tabla guarda `version`, `content_hash`, `published_at`, `published_by` y
`snapshot` JSONB.

- La versión es única por curso o grupo.
- Los snapshots son inmutables.
- La versión de curso es compartida entre v2 y v3.
- El hash se calcula con `lib/content/hash.ts`.
- Un release existe aunque no haya contenido; un curso sin lecciones puede publicar
  un v3 vacío.

No borres releases para “limpiar” un curso: son el historial que permite que una app
offline conserve una copia coherente.

## 8. Multicontenido y formatos JSONB

Formas principales, definidas en `lib/content/model.ts`:

- `lessons.synthesis`: `string[]`.
- `lessons.content`: `ContentBlock[]`.
- `exercises.config`, `questions.config`, `examples.config`: configuración según tipo.
- `exercises.example`: ejemplo embebido o `null`.
- `examples.steps`: `{ text, why }[]`.
- `examples.hints`: `string[]`.
- `releases*.snapshot`: `{ release }` en v3; forma histórica en v2.

Antes de cambiar una forma JSONB:

1. Actualiza el tipo en `lib/content/model.ts`.
2. Actualiza el validador de entrada.
3. Actualiza la serialización y el contrato.
4. Añade fixtures válidos e inválidos.
5. Actualiza MLO en el mismo cambio.

## 9. Consultas de diagnóstico

Con una conexión de administración:

```sql
-- Migraciones aplicadas
select filename, applied_at from schema_migrations order by filename;

-- Últimos releases por curso
select c.key, r.version, r.published_at, left(r.content_hash, 12) as hash
  from releases_v3 r
  join courses c on c.id = r.course_id
 order by r.published_at desc
 limit 20;

-- Grupos y versión publicada
select c.name, c.join_code, v3.version, v2.version as v2_version
  from classes c
  left join lateral (
    select version from class_releases_v3
     where class_id = c.id order by version desc limit 1
  ) v3 on true
  left join lateral (
    select version from class_releases
     where class_id = c.id order by version desc limit 1
  ) v2 on true
 where c.archived_at is null
 order by c.created_at desc;

-- Alumnos por grupo
select c.name, count(m.student_id) filter (where m.active) as activos
  from classes c
  left join class_members m on m.class_id = c.id
 group by c.id, c.name
 order by c.name;
```

## 10. Respaldos

Respaldar al menos:

- Dump completo de PostgreSQL.
- `MEDIA_SECRET`.
- Variables de entorno y secretos de correo.
- Configuración de dominio.

Las imágenes viven en la base (`media.bytes`), así que un dump incluye el contenido
multimedia. Prueba una restauración en una base temporal antes de considerar el respaldo
válido. No hay una copia de imágenes en object storage.

Para el procedimiento completo, usa
[`despliegue/README.md`](./despliegue/README.md) y
[`operacion.md`](./operacion.md).
