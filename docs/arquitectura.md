# Arquitectura de MLO · Maestros

## 1. Contexto

MLO tiene dos artefactos independientes:

```text
Navegador del docente / administrador          App MLO (Expo)
               │                                  │
               │ HTTPS + cookie de sesión        │ HTTPS + Bearer
               ▼                                  ▼
        ┌─────────────────────────────────────────────┐
        │ CMS Next.js: panel + /api/mlo/v3 + /api/media│
        └──────────────────┬──────────────────────────┘
                           │ SQL/TLS
                           ▼
                    PostgreSQL 16/17
```

`mlo-teachers` es el CMS y la API. La app móvil solo consume contenido publicado; no
lee tablas ni escribe el currículo. La comunicación entre ambos se define en
[`contracts/mlo-v3.md`](./contracts/mlo-v3.md).

## 2. Componentes de ejecución

| Componente | Tecnología | Función |
|---|---|---|
| Panel | Next.js 16 App Router, React 19, Tailwind 4 | Edición y administración |
| Server Actions | `lib/actions/**` | Mutaciones autenticadas del panel |
| API pública | Route Handlers en `app/api/mlo/v3/**` | Descubrimiento, autenticación, grupos y progreso |
| Persistencia | PostgreSQL mediante `postgres` (postgres.js) | Estado editorial, cuentas, releases y multimedia |
| Correo | Resend por HTTPS | Invitaciones y recuperación |
| Imágenes | `bytea` en PostgreSQL + HMAC | Contenido publicado sin depender de S3 |

No hay ORM. Las consultas se escriben con tagged templates de `postgres`, lo que
parametriza los valores automáticamente. `lib/db.ts` crea un cliente perezoso para que
`next build` pueda importar módulos sin una base disponible.

## 3. Capas y responsabilidades

```text
app/(panel)/**                  UI de servidor y componentes cliente
        │
        ├── lib/actions/**      Server Actions: validan, autorizan y escriben
        ├── lib/access.ts       Reglas de lectura/edición por docente y curso
        └── lib/auth.ts         Sesión de docente

app/api/mlo/v3/**               API móvil
        │
        ├── lib/student-auth.ts Identidad Bearer / llave legacy
        ├── lib/classes.ts      Grupos, membresías y snapshots de grupo
        └── lib/content/**      Releases, validación, hash y composición

supabase/migrations/**          Esquema y triggers
scripts/**                      Operación de datos y verificación
```

Reglas de dependencia:

- La UI no debe consultar la base con SQL nuevo si ya existe una función de dominio.
- La lógica editorial reutilizable vive en `lib/content/` y no depende de componentes.
- Las mutaciones del panel se hacen en Server Actions, no en el navegador.
- La API no importa componentes ni Server Actions del panel.

## 4. Modelo editorial

La jerarquía vigente es:

```text
Curso
└── Unidad
    └── Subtema
        ├── Lecciones (solo lectura)
        ├── Ejemplos
        ├── Ejercicios
        └── Evaluaciones
            ├── Preguntas
            └── Ejercicios seleccionados
```

El currículo es **centrado en el subtema**. Las lecciones son texto; las actividades
cuelgan del subtema y una evaluación puede existir sin depender de una lección. Las
columnas `lesson_id` de actividades se mantienen por compatibilidad histórica, pero
son nullable.

### Curso base y cursos propios

- Existe exactamente un curso base (`courses.is_base = true`, `key = 'base'`).
- Un curso propio puede declarar `uses_base = true`; al publicar incorpora el
  contenido del base y fija un `baseRef` con versión y hash.
- Los cambios posteriores al base no modifican releases ya publicados.
- Un curso sin `uses_base` es autónomo; los cambios del base no lo afectan.
- El curso base solo lo edita un administrador.

### IDs estables

`units`, `topics`, `lessons`, actividades y referencias tienen:

- Una PK UUID interna.
- Un `content_id` estable que viaja al release.

`publishedId()` conserva el `content_id` para el curso base y antepone
`<courseKey>-` en los cursos propios. Los recursos de un grupo usan
`g-<groupId>-` para su contenido propio. El `content_id` no debe reutilizarse para
otro elemento.

## 5. Identidad y autorización

### Docentes

1. El administrador crea un docente pendiente con contraseña vacía.
2. Se emite un token de invitación de un solo uso; solo se guarda su SHA-256.
3. El docente abre `/invitacion?token=...`, define su contraseña y activa la cuenta.
4. `/login` verifica scrypt y crea una fila en `sessions`.
5. La cookie `mlo_session` es `httpOnly`, `sameSite=lax`, dura 7 días y en producción
   es `Secure`.

`requireTeacher()` protege el layout del panel. `requireAdmin()` devuelve `404` a un
docente no administrador en rutas de administración. La autorización de cursos y
grupos se aplica además en cada lectura y Server Action.

Reglas principales:

- Un maestro ve el base y sus cursos.
- Solo el dueño o un administrador edita un curso.
- Solo el dueño o un administrador edita un grupo.
- Un maestro puede ver el contenido base, pero no editarlo.
- El curso interno de un grupo (`is_group = true`) no se publica como curso.

### Alumnos

- La identidad estable es `students.external_key` (UUID de la instalación local).
- Una cuenta nueva se registra con usuario, contraseña, nombre y correo.
- `student_sessions` guarda el SHA-256 de un token Bearer de 30 días.
- Las cuentas antiguas sin cuenta en la nube pueden seguir usando
  `X-MLO-Student-Key` durante la transición. En cuanto existe `student_accounts`,
  esa llave deja de ser suficiente.
- La vinculación de una cuenta antigua exige un código de un solo uso emitido por
  el docente.
- Las contraseñas usan scrypt con salt aleatorio y comparación en tiempo constante.

La recuperación de alumno y docente usa códigos/tokens de un solo uso almacenados
como SHA-256, con ventana y límite de intentos.

## 6. Publicación y releases

### Ciclo de un curso

1. Las ediciones se guardan como filas editoriales.
2. Crear un curso lo publica vacío o con el base, según `uses_base`.
3. Editar contenido no cambia el último release.
4. Pulsar **Guardar** en `/cursos/[id]` ejecuta `publishCourse`.
5. `publishCourse` bloquea el curso, lee el borrador, valida y crea un release.
6. Si la validación falla, la transacción revierte y el release anterior queda intacto.
7. Archivar el curso lo oculta y lo deja `unpublished`; restaurarlo no lo publica.

La versión es monótona y compartida entre el release v2 histórico y el release v3.
Un curso sin lecciones publica un v3 vacío; más tarde puede publicar v2 y v3 con el
siguiente número.

### Snapshots

- `releases_v3.snapshot` guarda `{ release }`.
- `class_releases_v3.snapshot` guarda `{ release }`.
- Un release incluye todo lo necesario para consumirlo sin leer el borrador.
- El `hash` es SHA-256 del JSON canónico sin el campo `hash`.
- Dos publicaciones del mismo contenido generan el mismo hash; el número de versión
  cambia.

La API solo lee el último release publicado. Nunca compone ni mezcla borradores en
tiempo de petición.

### Grupos

Un grupo (`classes`) es un aula, no un curso:

- `classes.course_id`: curso padre que se muestra al alumno.
- `classes.content_course_id`: curso interno donde vive el contenido propio del grupo.
- `lesson_extras`: bloques, ejemplos o ejercicios legacy asignados a uno o varios grupos.
- `class_releases_v3`: snapshot de la aportación del grupo.

Publicar un grupo exige que el curso padre ya tenga un release v3. El release de
grupo contiene:

- Referencia al release del curso (`courseRef`).
- Contenido propio del grupo.
- Actividades sobre subtemas del curso padre.
- Adiciones a lecciones existentes.
- Snapshot v2 de compatibilidad para piezas internas.

El alumno descarga el manifiesto del curso y el release del grupo. MLO los combina y
los guarda localmente; el CMS no compone la respuesta en cada petición.

### Consecuencias prácticas

- Cambiar el borrador de un grupo no cambia lo que ve el alumno hasta **Publicar grupo**.
- Cambiar el curso padre tampoco refresca automáticamente el snapshot de cada grupo.
- Una imagen publicada usa una URL absoluta firmada; republicar es la forma de generar
  URLs nuevas si cambia el dominio.
- Un release histórico puede seguir siendo válido aunque el borrador actual ya no pase
  la validación.

## 7. Flujos de extremo a extremo

### Alta de docente

```text
Admin → /admin/maestros → crear invitación → Resend
Docente → /invitacion?token=... → crear contraseña → /login
```

Si el correo falla, la invitación se crea y el panel muestra el enlace para compartirlo
manualmente.

### Curso y publicación

```text
Docente → /mis-cursos/crear → createCourse → publishCourse
Docente → /cursos/[id] → unidades / subtemas / lecciones
Docente → Guardar → publishCourse → releases_v3
App MLO → GET /api/mlo/v3/catalogs/{catalogId}/manifest
```

### Grupo y alumno

```text
Docente → /grupos → crear grupo → curso padre + curso propio interno
Docente → publicar curso padre → publicar grupo
Docente → invitar por correo → /join?token=...
Alumno → abrir enlace o código → POST /api/mlo/v3/classes/{code}/join
Alumno → GET /api/mlo/v3/classes/{code}/release
```

Un alumno solo puede tener una membresía activa por curso; sí puede pertenecer a
grupos de cursos distintos. El grupo tiene un cupo opcional.

### Cuenta y progreso

```text
Alumno → /auth/register o /auth/login → token Bearer
App → PUT /students/me/progress → student_progress
App → GET /students/me/classes → reconstruir grupos en otro equipo
```

El progreso es un JSON v5 de MLO, limitado a 2 MB.

## 8. API v3

Todas las rutas:

- Viven bajo `/api/mlo/v3`.
- Responden a `OPTIONS` con CORS.
- Usan `Cache-Control: no-store` para datos de cuenta o autorización.
- Devuelven errores estables como `{ error, message }`.

Identidad:

- `Authorization: Bearer <token>` para cuentas de alumno.
- `X-MLO-Student-Key: <uuid>` solo para cuentas locales antiguas sin cuenta en nube.
- `POST /classes/{code}/join` y `DELETE /classes/{code}/members/{studentKey}` aceptan
  la identidad en el cuerpo/URL, pero con Bearer debe coincidir con el token.

Rutas de lectura de contenido:

| Ruta | Resultado |
|---|---|
| `GET /courses` | Cursos publicados y autorizados |
| `GET /catalogs/{catalogId}/manifest` | Release v3 completo o `404` |
| `GET /classes/{code}` | Vista previa del grupo |
| `GET /classes/{code}/release` | Release v3 del grupo si el alumno es miembro |

Rutas de cuenta y aula:

| Ruta | Resultado |
|---|---|
| `POST /auth/register`, `/auth/login`, `/auth/logout` | Sesión Bearer |
| `POST /auth/link` | Vincular identidad local con código |
| `POST /auth/recover`, `/auth/recover/verify` | Recuperación de contraseña |
| `POST /classes/{code}/join` | Unirse; `409` si el grupo no está publicado |
| `DELETE /classes/{code}/members/{studentKey}` | Salir |
| `GET/PUT /students/me/progress` | Respaldo de progreso |
| `GET /students/me/classes` | Grupos activos del alumno |
| `PUT /students/me/email` | Agregar o cambiar correo |
| `POST /invitations/claim` | Reclamar invitación de alumno |

El contrato de forma de los releases y las reglas de composición están en
[`contracts/mlo-v3.md`](./contracts/mlo-v3.md). Si cambias el payload, actualiza el
validador, los fixtures y la app MLO en el mismo cambio.

## 9. Imágenes

- La carga ocurre en `POST /api/media` con sesión de docente.
- Solo se aceptan JPEG, PNG y WebP; máximo 3 MB.
- La imagen se deduplica por SHA-256.
- Al publicar, el bloque se transforma en una URL absoluta
  `${APP_BASE_URL}/api/media/{id}?sig=...`.
- La firma es HMAC-SHA256 con `MEDIA_SECRET`.
- Una URL firmada se cachea como inmutable; una petición sin firma requiere sesión de
  docente y no es cacheable.

Riesgo operativo: rotar `MEDIA_SECRET` invalida las URLs de los releases ya publicados.
Cambiar `APP_BASE_URL` no reescribe los snapshots existentes. Ambos requieren un plan de
republicación o conservar el valor anterior.

## 10. Decisiones arquitectónicas que conviene preservar

| Decisión | Motivo |
|---|---|
| Sin ORM | Consultas explícitas, control de transacciones y menos dependencias. |
| Snapshots inmutables | El alumno puede operar offline y una edición no rompe su copia. |
| API v3 única | Evita divergencia entre clientes y simplifica el contrato. |
| Un curso base y cursos que lo referencian | Reutilización sin duplicar el contenido compartido. |
| Un curso interno por grupo | El contenido del grupo tiene ciclo y publicación propios. |
| Imágenes en PostgreSQL | El despliegue no requiere otro servicio; el costo es tamaño de base. |
| RLS sin políticas + rol de aplicación | Cierra la API pública de Supabase; el backend es la única entrada. |
| Panel dinámico | Todo depende de la sesión; PPR no aporta valor. |

## 11. Dónde cambiar cada cosa

| Necesidad | Archivos principales |
|---|---|
| Nueva pantalla del panel | `app/(panel)/**` + Server Action en `lib/actions/**` |
| Nuevo campo editorial | Migración + `lib/content/model.ts` + validación + serialización + formularios |
| Nueva regla de publicación | `lib/content/validate.ts`, `contract-v3.ts` y fixtures |
| Nuevo endpoint móvil | `app/api/mlo/v3/**` + módulo de dominio en `lib/` |
| Nueva regla de acceso | `lib/access.ts`, `lib/content/v3.ts` y tests |
| Nuevo tipo de actividad | Modelo, validador, editor, composición, contrato y app MLO |
| Cambio de esquema | Nueva migración; nunca editar una aplicada |
| Cambio de correo | `lib/email.ts` y plantillas; verificar `EMAIL_FROM` |
| Cambio de despliegue | `docs/operacion.md` y `docs/despliegue/` |
