# Modelo de datos — MLO CMS

- **Fuente de verdad:** `supabase/migrations/` aplicado en orden.
- **Corte:** 2026-12-02, 38 migraciones.

PostgreSQL es la única base del panel y de la API. Las tablas viven en
`public`, tienen RLS activado y **no tienen políticas**: el acceso directo de
`anon`/`authenticated` de Supabase queda bloqueado. La aplicación se conecta
con un rol propietario que no pasa por RLS. En un PostgreSQL propio sin roles
de Supabase, la protección debe darse por red, credenciales y permisos.

## Diagrama por dominios

```mermaid
erDiagram
  teachers ||--o{ sessions : "sesión"
  teachers ||--o{ teacher_tokens : "invitación/reset"
  teachers ||--o{ courses : "dueño"
  teachers ||--o{ classes : "docente"
  teachers ||--o{ lesson_extras : "crea"

  courses ||--o{ units : "unidades"
  courses ||--o{ topics : "temas"
  courses ||--o{ lessons : "lecciones"
  courses ||--o{ evaluations : "evaluaciones"
  courses ||--o{ exercises : "ejercicios"
  courses ||--o{ examples : "ejemplos"
  courses ||--o{ releases : "release v2 histórico"
  courses ||--o{ releases_v3 : "release actual"

  units ||--o{ topics : "contiene"
  topics ||--o{ lessons : "contiene"
  lessons ||--o{ exercises : "tiene"
  lessons ||--o{ examples : "tiene"
  topics ||--o{ evaluations : "tiene"
  evaluations ||--o{ questions : "tiene"
  evaluations ||--o{ evaluation_exercises : "selecciona"
  exercises ||--o{ evaluation_exercises : "seleccionado"

  classes ||--o{ class_members : "alumnos"
  students ||--o{ class_members : "pertenece"
  classes ||--o{ class_releases : "v2 histórico"
  classes ||--o{ class_releases_v3 : "release actual"
  classes ||--o{ class_invitations : "invitaciones"
  classes ||--o{ class_content_changes : "cambios pendientes"

  students ||--o| student_accounts : "cuenta remota"
  students ||--o{ student_sessions : "sesiones"
  students ||--o| student_progress : "progreso"
```

## Docentes y sesiones

| Tabla | Función | Claves y reglas |
| --- | --- | --- |
| `teachers` | Admin y maestros. | `email` UNIQUE; `role` `admin`/`maestro`; `activated_at` y `password_hash` deben estar ambos presentes o ambos vacíos. |
| `sessions` | Sesión del panel. | `token_hash` PK; `teacher_id` FK; expira a los 7 días. |
| `teacher_tokens` | Invitación y recuperación. | `purpose` `invite`/`reset`; solo hash; único pendiente por maestro/propósito. |

## Cursos y contenido editorial

| Tabla | Función | Claves y reglas |
| --- | --- | --- |
| `courses` | Curso base, curso de maestro o curso interno de grupo. | `key` UNIQUE (`base` o 5 caracteres); `is_base`, `is_group`, `uses_base`, `status`, `level`, `icon`, `archived_at`. Un solo `is_base`. |
| `units` | Unidad del curso. | `content_id` único por curso; `number`, `position`, `archived_at`. |
| `topics` | Subtema. | `unit_id`, `content_id`; agrupa lecciones y actividades. |
| `lessons` | Lección. | `topic_id`, `code`, bloques `content`, `synthesis`, `archived_at`. |
| `examples` | Ejemplo independiente. | `content_id` único por lección; `steps`, `hints`, `config`, `archived_at`. |
| `exercises` | Ejercicio. | Tipos `order`, `fill`, `match`, `crossword`; `example` embebido opcional. |
| `evaluations` | Evaluación. | `topic_id`; `question_count` y `exercise_count`; `archived_at`. |
| `questions` | Pregunta. | `evaluation_id`; `type`, `options`, `answer`, `config`, `position`. |
| `evaluation_exercises` | Ejercicios elegidos para una evaluación. | PK compuesta. |
| `question_bank` | Preguntas reutilizables del maestro por subtema. | `teacher_id`, `topic_id`, tipo y contenido. No forma parte directa de un release hasta usarse. |

### Referencias bibliográficas

| Tabla | Función |
| --- | --- |
| `content_references` | Metadatos APA 7 y `citation_text`; pertenece a un curso. |
| `lesson_references` | Enlaces lección → referencia. |
| `evaluation_references` | Enlaces evaluación → referencia. |
| `question_references` | Enlaces pregunta → referencia. |
| `exercise_references` | Enlaces ejercicio → referencia. |
| `example_references` | Enlaces ejemplo → referencia. |

Las tablas puente permiten que un release incluya solo las referencias
adjuntas a elementos publicados.

## Publicación

| Tabla | Función | Reglas |
| --- | --- | --- |
| `releases` | Snapshot v2 histórico. | Inmutable; `(course_id, version)` único. No se sirve por la API actual. |
| `releases_v3` | Snapshot v3 vigente. | `snapshot` JSONB; hash; `(course_id, version)` único. La API lee el último. |
| `class_releases` | Snapshot v2 histórico de grupo. | Conservado por compatibilidad. |
| `class_releases_v3` | Snapshot v3 de grupo. | `snapshot` JSONB con `kind = group`; `(class_id, version)` único. |
| `class_content_changes` | Marca temas modificados desde la última publicación. | Se llena por triggers de lecciones, ejemplos, ejercicios, evaluaciones y estructura. |

Los snapshots no se editan. Publicar de nuevo crea otra fila con una versión
mayor.

## Alumnos y acceso

| Tabla | Función | Reglas |
| --- | --- | --- |
| `students` | Identidad estable del alumno. | `external_key` UUID UNIQUE; nombre. |
| `student_accounts` | Usuario y contraseña remotos. | `student_id` PK; `username` UNIQUE; `email` UNIQUE parcial; hash scrypt. |
| `student_sessions` | Token Bearer. | Solo hash; expira a los 30 días. |
| `student_auth_attempts` | Intentos fallidos de login. | Se limpia por ventana y retención. |
| `student_password_resets` | Códigos de recuperación. | Código de 6 dígitos hasheado; vence; límite de intentos. |
| `student_link_codes` | Vinculación de cuentas locales antiguas. | Código de un solo uso; solo hash; lo emite un admin. |
| `student_progress` | Respaldo v5 del progreso. | `payload` JSONB por alumno; máximo 2 MB en API. |
| `course_access` | Acceso explícito a un curso. | PK curso/alumno; se concede al unirse a una clase. |

## Clases

| Tabla | Función | Reglas |
| --- | --- | --- |
| `classes` | Grupo del docente. | `join_code` UNIQUE de 6; `course_id` padre; `content_course_id` interno; `capacity`; `archived_at`. |
| `class_members` | Membresía. | PK grupo/alumno; `course_id`, `active`; un grupo activo por alumno y curso. |
| `class_invitations` | Invitación por correo. | Token hasheado; vence; se puede revocar; un solo uso. |
| `lesson_extras` | Contenido adicional legacy del maestro. | Tipo `lesson`, `example` o `exercise`; payload JSONB. |
| `extra_classes` | Asignación de extras a grupos. | PK extra/grupo. |

## Medios e infraestructura

| Tabla | Función | Reglas |
| --- | --- | --- |
| `media` | Imágenes en PostgreSQL. | `sha256` UNIQUE; MIME limitado; bytes y dimensiones. |
| `auth_rate_limits` | Rate limiting. | `scope`, `key`, `created_at`; limpieza global. |
| `schema_migrations` | Migraciones aplicadas. | `filename` PK; RLS y permisos restringidos. |

## Reglas de integridad

- Todo cambio de contenido editorial debe pasar validación antes de publicar.
- Los ids publicados son `{key}-{contentId}`; el core conserva ids sin prefijo.
- El curso base es único y no puede pertenecer a un maestro.
- Un curso interno de grupo (`is_group`) no se publica como curso.
- Un grupo no se sirve si está archivado o no tiene release publicado.
- Un alumno no puede tener dos grupos activos del mismo curso.
- Las migraciones se aplican en orden y se registran; no se editan archivos ya
  aplicados.
- Las tablas con RLS sin políticas no son una API pública. No habilitar
  PostgREST sobre ellas sin diseñar políticas y permisos.
