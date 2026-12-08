# Arquitectura de MLO CMS

**Corte:** 2026-12-02, commit `589aa24`.

Este documento describe el panel docente, la API v3, el modelo de publicación y
las reglas de seguridad que debe respetar cualquier cambio. Para recetas
operativas, véase [`mantenimiento.md`](./mantenimiento.md).

## 1. Contexto

El CMS es un único servicio Next.js que atiende tres superficies:

1. **Panel autenticado** para admin y maestros.
2. **Páginas públicas** de login, invitación, recuperación y unión a clase.
3. **API móvil v3** y entrega firmada de imágenes.

La app móvil es un cliente independiente. No hay una API GraphQL ni un CMS
externo. El contenido se guarda en PostgreSQL y se publica como snapshots JSON
inmutables.

## 2. Stack y ejecución

| Componente | Tecnología |
| --- | --- |
| Framework | Next.js `16.4.6`, App Router |
| UI | React `19.3.0`, Tailwind CSS 4 |
| Runtime | Node.js 22+ |
| Base de datos | PostgreSQL 16/17 |
| Driver | `postgres` con `prepare: false` por el pooler |
| Autenticación | Sesiones propias; scrypt para contraseñas |
| Correo | Resend por HTTP |
| Imágenes | `bytea` en PostgreSQL + URLs HMAC |
| Pruebas | `node:test` con `tsx`; pruebas de base y E2E aparte |
| Despliegue | Next.js; Vercel, Cloud Run, contenedor o servidor propio |

`next.config.ts` desactiva `cacheComponents`: el panel es dinámico y
autenticado. Las rutas de la API declaran `dynamic = "force-dynamic"`.

## 3. Capas y dependencias

```text
app/(panel)  ──► lib/actions ──► lib/auth, lib/access, lib/content, lib/classes
app/(public) ──► lib/auth, lib/teacher-accounts, lib/student-*
app/api/mlо/v3 ─► lib/student-*, lib/content/v3-api, lib/classes
                         │
                         ▼
                    lib/db.ts (postgres)
                         │
                         ▼
                    PostgreSQL
```

Convenciones:

- Las páginas no deben contener SQL de negocio; delegan en `lib/`.
- Las mutaciones del panel usan Server Actions en `lib/actions/`.
- Toda acción del panel debe autenticar y autorizar antes de escribir.
- La API v3 resuelve la identidad del alumno antes de leer o escribir.
- La lógica de composición, hash y validación es pura y se prueba sin Next.js.

## 4. Autenticación

### Maestros y administradores

- Cookie `mlo_session`, `httpOnly`, `SameSite=Lax`, `Secure` en producción,
  duración de 7 días.
- La cookie contiene un token aleatorio. En `sessions` solo se guarda su
  SHA-256.
- El maestro se crea pendiente; se activa al aceptar una invitación y fijar
  contraseña.
- Un maestro desactivado, sin `activated_at`, no puede iniciar sesión.
- El admin puede gestionar maestros y el curso base.
- La recuperación invalida sesiones existentes y usa tokens de un solo uso.

### Alumnos

- Cuenta en `student_accounts`, ligada a `students.external_key`.
- Contraseñas con scrypt; sesión Bearer de 30 días en `student_sessions`.
- El token se guarda hasheado; el cliente conserva el valor en claro.
- Login, registro, vinculación y unión a clase tienen rate limit en base.
- La recuperación usa un código de 6 dígitos, con vencimiento y límite de
  intentos; en base solo queda el hash.
- `X-MLO-Student-Key` se acepta solo para identidades sin cuenta remota. Una
  cuenta existente debe usar Bearer.

## 5. Autorización

- `requireTeacher()` redirige al login sin sesión.
- `requireAdmin()` devuelve 404 para un maestro no admin.
- `getCourseForRead()` permite al admin, al dueño del curso y al curso base.
- `canEditCourse()` solo permite al admin o al dueño.
- El maestro no puede editar el curso base ni cursos de otro maestro.
- `resolveContentTargets()` valida cada grupo y subtema antes de crear
  contenido adicional.

Un grupo tiene:

- `course_id`: curso padre que el alumno ve;
- `content_course_id`: curso interno donde vive el contenido propio del grupo.

El curso interno se marca `is_group` y no se publica como curso independiente.

## 6. Modelo de datos

El detalle está en [`modelo-datos.md`](./modelo-datos.md). Los dominios son:

| Dominio | Tablas principales |
| --- | --- |
| Docentes | `teachers`, `sessions`, `teacher_tokens` |
| Cursos | `courses`, `units`, `topics`, `lessons` |
| Actividades | `exercises`, `examples`, `evaluations`, `questions`, `evaluation_exercises`, `question_bank` |
| Biblioteca | `content_references` y tablas puente por tipo |
| Alumnos | `students`, `student_accounts`, `student_sessions`, `student_auth_attempts`, `student_link_codes`, `student_password_resets`, `student_progress` |
| Clases | `classes`, `class_members`, `class_invitations`, `class_content_changes`, `lesson_extras`, `extra_classes` |
| Publicación | `releases`, `releases_v3`, `class_releases`, `class_releases_v3` |
| Medios | `media` |
| Infraestructura | `schema_migrations`, `auth_rate_limits` |

`releases` y `class_releases` son snapshots v2 históricos. La API solo sirve
v3; el listado del curso base puede usar metadatos v2 mientras no exista v3,
pero el manifiesto exige un release v3.

## 7. Ciclo de publicación

### Curso

```text
Autor edita contenido
  → Server Action valida y guarda
  → publishCourse bloquea la fila del curso
  → lee curso + base si uses_base
  → valida catálogo
  → compone payload v3
  → calcula hash canónico
  → inserta releases_v3 inmutable
  → actualiza courses.status = 'published'
```

Reglas:

- Guardar un curso desde el panel crea una nueva versión publicada.
- No se reutiliza ni se modifica un release.
- Dos publicaciones concurrentes no repiten versión porque la fila del curso se
  bloquea con `for update`.
- El hash incluye el contenido completo y los ids publicados.
- Si la validación falla, no se crea release.

### Base y cursos que usan base

- El curso base es único (`courses.is_base`).
- Un curso con `uses_base` incorpora el contenido base al publicar.
- `baseRef` apunta a la versión y hash del release base usado.
- Publicar el base sin importar/actualizar el contenido esperado puede dejar
  incompletos a los cursos que lo referencian.

### Grupo

```text
Publicar grupo
  → publishClassRelease
  → construye release kind = group
  → incluye contenido propio + extras legacy
  → calcula hash
  → inserta class_releases_v3
```

El endpoint `GET /classes/{code}/release` solo devuelve el snapshot si
`group.visibility = 'published'`. Un grupo archivado o sin snapshot responde
404.

### Cambios de contenido

`class_content_changes` registra cuándo cambia un subtema de un curso que
alimenta un grupo. Sirve para que el panel indique que hay contenido
desactualizado y haga falta publicar de nuevo.

## 8. API v3

Todas las rutas cuelgan de `/api/mlo/v3`. El contrato completo y los fixtures
están en [`../contracts/mlo-v3.md`](../contracts/mlo-v3.md).

| Ruta | Autenticación | Salida |
| --- | --- | --- |
| `GET /courses` | `X-MLO-Student-Key` o Bearer | Cursos publicados y autorizados. |
| `GET /catalogs/{catalogId}/manifest` | Igual | Release v3 del curso. |
| `GET /classes/{code}` | Igual | Vista previa de la clase. |
| `POST /classes/{code}/join` | Body con identidad | Membresía y preview. |
| `DELETE /classes/{code}/members/{studentKey}` | Igual | Salida del grupo. |
| `GET /classes/{code}/release` | Igual | Snapshot del grupo. |
| `POST /auth/register` | Público | Cuenta y token. |
| `POST /auth/login` | Público | Token Bearer. |
| `POST /auth/logout` | Bearer | Revoca la sesión. |
| `POST /auth/link` | Código de un solo uso | Vincula cuenta local. |
| `POST /auth/recover` | Público | Solicita código. |
| `POST /auth/recover/verify` | Público | Cambia contraseña. |
| `GET/PUT /students/me/progress` | Bearer | Respaldo v5 (máx. 2 MB). |
| `GET /students/me/classes` | Bearer | Clases activas del alumno. |
| `PUT /students/me/email` | Bearer | Correo de recuperación. |
| `POST /invitations/claim` | Token/código | Reclama una invitación. |

### Respuestas y caché

- Contenido y cuenta: `Cache-Control: no-store` en la API v3 actual.
- Cuenta y progreso: `no-store`.
- CORS: se emite `Access-Control-Allow-Origin` solo si
  `CORS_ALLOWED_ORIGIN` está configurado. En desarrollo, sin variable, se usa
  `*`; en producción no se emiten cabeceras cruzadas.
- Los errores usan `{ error, message }` y un estado HTTP estable.

### Rate limits

`auth_rate_limits` guarda intentos por alcance y clave:

- login de alumno: por IP y global;
- registro de alumno: por IP y global;
- vinculación de alumno: por IP y global;
- login de maestro: por IP, correo y global;
- unión a clase: por IP y global.

La limpieza de la tabla es global para evitar crecimiento indefinido.

## 9. Compilación, validación y hashes

- `lib/content/compose.ts` compone el catálogo v2 histórico.
- `lib/content/v3.ts` construye el release v3 actual.
- `lib/content/contract-v3.ts` valida la estructura completa.
- `lib/content/hash.ts` serializa JSON canónico y calcula SHA-256.
- `lib/content/publish.ts` orquesta la publicación y guarda snapshots.
- `lib/content/group-release.ts` construye releases de grupo.
- `lib/content/validate.ts` valida formularios y publicación estricta.

Un cambio de contrato debe actualizar:

1. `lib/content/contract-v3.ts`.
2. `lib/content/v3.ts` o `group-release.ts`.
3. serializadores y validadores.
4. fixtures de `docs/contracts/fixtures/`.
5. pruebas de contrato.
6. parser y fixtures de la app.

## 10. Imágenes

- `media` guarda bytes, MIME, dimensiones y SHA-256 único.
- La app recibe `signedMediaUrl`, no una URL pública permanente.
- La firma es HMAC-SHA256 del id con `MEDIA_SECRET`.
- `APP_BASE_URL` forma la base de la URL.
- La API valida la firma en tiempo constante y sirve el contenido.
- Cambiar `MEDIA_SECRET` invalida todas las URLs de releases ya publicados.
- Las imágenes se replican en la base; el respaldo de la base incluye medios.

## 11. Correo

- Resend por HTTP. No hay SMTP ni servidor de correo local.
- Si faltan las variables de correo, la invitación se crea igual y el panel
  ofrece el enlace para compartir manualmente.
- Los enlaces usan `APP_BASE_URL`.
- No se guarda el token en claro; solo su hash.
- Reenviar una invitación o pedir recuperación revoca el token anterior.

## 12. Pruebas y calidad

- Pruebas unitarias y de contrato con `node:test`.
- Pruebas de base (`*.db.test.ts`) requieren PostgreSQL y `.env.local`.
- Pruebas E2E levantan `next start` real.
- CI ejecuta unitarias, lint, typecheck y build; no ejecuta las de base.

## 13. Decisiones estructurales

| Decisión | Consecuencia |
| --- | --- |
| Sin CMS externo | El modelo y la publicación son código propio. |
| Releases inmutables | Los cambios se publican como versiones nuevas. |
| JSONB con snapshots | El cliente no consulta tablas editoriales directamente. |
| RLS sin políticas | La API pública de Supabase no puede saltarse la aplicación. |
| `postgres` con `prepare: false` | Compatible con el pooler transaccional de Supabase. |
| Medios en PostgreSQL | Menos servicios, pero base más pesada. |
| Panel y API en un servicio | Un solo despliegue y una sola base; escalan juntos. |
| Scrypt y tokens hasheados | Si se pierde la base, no se recuperan contraseñas ni sesiones. |

## 14. Riesgos y límites

- Un release base incompleto puede archivar contenido en los clientes.
- Las migraciones son forward-only; el rollback real es restaurar la base o
  publicar una migración compensatoria.
- Si `CORS_ALLOWED_ORIGIN` falta en producción, la web de MLO no podrá llamar a
  la API desde otro origen.
- Si `MEDIA_SECRET` cambia, las imágenes de releases anteriores dejan de
  validar.
- El pooler de Supabase no admite prepared statements; no cambiar `prepare:
  false` sin revisar el proveedor.
- El panel no tiene historial de versiones por documento ni edición offline.
- Las pruebas de base no están en CI; una regresión de SQL puede pasar el CI y
  fallar en producción.
