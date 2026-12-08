# Entrega y mantenimiento — MLO CMS

Guía de entrada al panel docente y a la API v3 que consume la app MLO.

**Corte de esta documentación:** 2026-12-02, commit `589aa24`.

Este paquete es el resumen ejecutivo de entrega. La referencia técnica ampliada,
los runbooks de operación y la lista accionable de pendientes están en
[`../README.md`](../README.md).

## 1. Qué es este proyecto

`mlo-teachers` es una aplicación Next.js que contiene:

- panel web para administradores y maestros;
- páginas públicas de invitación y recuperación de contraseña;
- creación de cursos, unidades, subtemas, lecciones, ejercicios, ejemplos,
  evaluaciones, preguntas y bibliografía;
- grupos/clases, códigos de unión, alumnos y contenido adicional;
- publicación inmutable de releases para la app;
- API v3 para cuentas, contenido, clases y progreso;
- entrega de imágenes almacenadas en PostgreSQL con URLs firmadas;
- envío de correo por Resend.

La app móvil no forma parte de este repositorio. Está en
`D:\devvv\MLO\MLO-Ingenieria-software`.

## 2. Arranque rápido

Requisitos:

- Node.js 22 LTS (el CI usa Node 22; con Node 24 puede fallar el build de Turbopack);
- una base PostgreSQL 16/17, propia o de Supabase;
- un proveedor de correo si se van a probar invitaciones o recuperación;
- una llave larga para `MEDIA_SECRET`.

```bash
npm install

# 1. Copiar y completar variables:
#    .env.example -> .env.local

# 2. Aplicar migraciones:
npm run db:migrate
npm run db:migrate -- --status

# 3. Crear administrador:
npm run seed:admin

# 4. Importar el curso base inicial:
npm run import:base

# 5. Desarrollo:
npm run dev
```

Abrir `http://localhost:3000`.

### Verificación

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

En el entorno de revisión con Node 24, `npm run build` falló en el loader CSS de
Turbopack y `npx next build --webpack` compiló correctamente. Verifica el build
con Node 22 antes de desplegar.

Pruebas que requieren base real:

```bash
npm run test:db  # rate limit, cuentas, recuperación, base y E2E HTTP v3
npm run test:e2e # build + next start real en el puerto 3107
```

`test:db` y `test:e2e` no se ejecutan en el CI actual. Se deben correr en un
entorno controlado antes de una entrega o de cambiar el contrato.

## 3. Variables de entorno

La referencia completa está en `.env.example`. Las variables importantes son:

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Sí | Pooler de Supabase (6543) o conexión del proveedor. |
| `DATABASE_URL_DIRECT` | No | Reservada para tareas manuales; el código actual no la lee. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Solo bootstrap | Alta inicial del administrador. |
| `APP_BASE_URL` | Sí en producción | Base pública del panel; se usa en enlaces de correo y URLs de medios. |
| `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` | Para correo | Resend. Si faltan, el panel muestra enlaces para compartir a mano. |
| `MEDIA_SECRET` | Sí en producción | Firma HMAC de URLs de imágenes. No cambiarlo sin invalidar releases. |
| `CORS_ALLOWED_ORIGIN` | Para web cruzada | Origen exacto permitido; en producción sin valor no se emiten cabeceras CORS. |
| `MLO_ACCESS_CONTROL` | Opcional | Si vale `on`, el curso base también exige acceso explícito. |

No guardar secretos en Git. En producción usar Secret Manager, variables del
proveedor o un archivo fuera del repositorio con permisos restringidos.

## 4. Arquitectura en una vista

```mermaid
flowchart TD
  B[Navegador del maestro] --> P[Next.js App Router<br/>panel y páginas públicas]
  A[App MLO] --> API[/api/mlo/v3]
  P --> ACT[Server Actions<br/>lib/actions]
  P --> LIB[lib/*<br/>auth, access, content, classes]
  API --> LIB
  ACT --> LIB
  LIB --> DB[(PostgreSQL)]
  LIB --> MEDIA[(media bytea)]
  LIB --> MAIL[Resend]
```

Capas:

- `app/(panel)`: páginas autenticadas y componentes de edición.
- `app/(public)`: login, invitación, recuperación y unión a clase.
- `app/api/mlo/v3`: endpoints que consume la app móvil.
- `lib/actions`: Server Actions que mutan datos desde el panel.
- `lib/content`: composición, validación, hash, serialización y publicación.
- `lib/classes.ts`: grupos, miembros, contenido adicional y publicación.
- `lib/auth.ts`, `lib/access.ts`: sesión de maestro y autorización.
- `lib/student-*.ts`: cuentas, sesiones, recuperación, progreso y clases del
  alumno.
- `supabase/migrations`: esquema y cambios aplicables en orden.

## 5. Mapa del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| `app/(panel)/` | Panel autenticado: cursos, grupos, contenido y administración. |
| `app/(public)/` | Login, invitación, recuperación y restablecimiento. |
| `app/join/` | Página pública para abrir una invitación de alumno. |
| `app/api/mlo/v3/` | API pública para MLO. |
| `app/api/media/` | Entrega firmada de imágenes. |
| `lib/actions/` | Acciones del panel con validación y control de permisos. |
| `lib/content/` | Modelo, validación, composición, release, hashes y referencias. |
| `lib/auth.ts` | Cookie httpOnly, sesión de maestro y guards. |
| `lib/access.ts` | Autorización por dueño, admin, curso base y grupo. |
| `lib/student-auth.ts` | Registro, login, vinculación, Bearer y rate limits. |
| `lib/classes.ts` | Alta de grupos, códigos, miembros, contenido y publicación. |
| `lib/media/` | Validación, almacenamiento y firma de imágenes. |
| `lib/invitations/` | Invitaciones de alumnos y entrega por correo. |
| `supabase/migrations/` | Historia del esquema; no editar archivos aplicados. |
| `scripts/` | Migrador, seeds, importación, exportación, pruebas E2E y enlaces. |
| `docs/contracts/mlo-v3.md` | Contrato canónico de contenido y API. |
| `docs/despliegue/` | Runbooks de infraestructura, dominio, correo y respaldos. |

## 6. Ciclo del contenido

```text
Borrador en el panel
  → validación de formularios y Server Actions
  → composición del curso (base + aportaciones)
  → validación estricta
  → hash canónico
  → snapshot inmutable en releases_v3
  → GET /catalogs/{catalogId}/manifest
  → descarga y validación en la app
```

Los grupos tienen su propio snapshot:

```text
Contenido del grupo
  → buildGroupRelease
  → validación
  → snapshot en class_releases_v3
  → GET /classes/{code}/release
```

Principios:

- Un release publicado no se modifica; se publica otro.
- El hash se calcula con JSON canónico y SHA-256.
- La app valida el release completo y cada lección.
- Publicar un curso y publicar un grupo son operaciones distintas.
- Un grupo solo entrega su snapshot si está publicado.

## 7. Roles y acceso

| Actor | Acceso |
| --- | --- |
| Admin | Todo el panel, curso base, maestros y grupos. |
| Maestro | Sus cursos y grupos; no edita el curso base. |
| Alumno | API v3; contenido autorizado, sus clases y su progreso. |
| Público | Login, invitación, recuperación y unión por código. |

La API de contenido acepta `X-MLO-Student-Key` para compatibilidad con cuentas
locales antiguas. Si la identidad ya tiene cuenta remota, debe usar Bearer. Las
rutas de progreso, correo y sesión requieren la sesión de alumno.

## 8. Primer día del nuevo responsable

1. Leer este documento, `README.md`, `PLAN.md`, `AGENTS.md` y
   `docs/contracts/mlo-v3.md`.
2. Ejecutar `npm install`, migraciones, seed y `npm run dev` contra una base de
   desarrollo.
3. Recorrer el flujo completo como admin: invitar maestro, crear curso, añadir
   contenido, publicar, crear grupo, invitar alumno, unirse y publicar grupo.
4. Verificar la app móvil contra el CMS con `EXPO_PUBLIC_DATA_MODE=hybrid`.
5. Ejecutar `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build`.
6. Revisar `docs/despliegue/README.md` y el runbook de la nube elegida.
7. Confirmar quién conserva las credenciales de base de datos, correo,
   `MEDIA_SECRET`, dominio y hosting.
8. No aplicar migraciones ni `seed:admin` en producción sin respaldo y ventana
   de mantenimiento.

## 9. Documentación de referencia

| Documento | Para qué sirve |
| --- | --- |
| [`arquitectura.md`](./arquitectura.md) | Modelo, flujos, publicación, API, seguridad y decisiones. |
| [`mantenimiento.md`](./mantenimiento.md) | Cambios, migraciones, pruebas, despliegue, soporte y checklist. |
| [`modelo-datos.md`](./modelo-datos.md) | Tablas, relaciones y reglas actuales de PostgreSQL. |
| [`../arquitectura.md`](../arquitectura.md) | Referencia ampliada de arquitectura y flujos. |
| [`../base-de-datos.md`](../base-de-datos.md) | Diccionario y diagnóstico SQL del esquema vigente. |
| [`../desarrollo.md`](../desarrollo.md) | Convenciones, pruebas y recetas de mantenimiento. |
| [`../operacion.md`](../operacion.md) | Variables, despliegue, respaldos y diagnóstico. |
| [`../siguientes-pasos.md`](../siguientes-pasos.md) | Plan pendiente de despliegue e iOS. |
| [`../contracts/mlo-v3.md`](../contracts/mlo-v3.md) | Contrato de contenido y API que debe cumplir el cliente. |
| [`../despliegue/README.md`](../despliegue/README.md) | Descripción de despliegue y runbooks. |
| [`../../PLAN.md`](../../PLAN.md) | Plan e hitos del producto. |
| [`../../README.md`](../../README.md) | Operación, rutas y comandos del proyecto. |
| [`../../AGENTS.md`](../../AGENTS.md) | Reglas del repositorio y avisos de Next.js. |

## 10. Pendientes y límites conocidos

- El despliegue de producción, el dominio estable, los secretos y los
  respaldos son tareas operativas que deben cerrarse antes de la entrega.
- La app iOS aún no tiene `ios.bundleIdentifier` en el repositorio MLO; hace
  falta configurar Apple Developer, App Store Connect, firma, build y TestFlight.
- El CMS no incluye `Dockerfile`; si se despliega en contenedores hay que
  añadirlo o usar el build nativo del proveedor.
- `npm run build` usa Turbopack; en el entorno de revisión con Node 24 falló y
  `npx next build --webpack` sí compiló. Verifica el build con Node 22.
- `test:db` y `test:e2e` requieren una base real y no están en CI.
- Las migraciones son forward-only. Un rollback de esquema requiere restaurar
  una copia o una migración compensatoria.
- Las imágenes se guardan en PostgreSQL; una base con muchas imágenes crece
  más rápido que el resto de los datos.
- El panel y la API comparten el mismo proceso Next.js; escalar el panel
  escala también la API.
- No hay editor offline ni historial de versiones por documento.
- No se deben exponer las tablas directamente por PostgREST. RLS está activo
  sin políticas y la aplicación usa un rol con acceso directo.

El orden recomendado para cerrar la entrega está en
[`../siguientes-pasos.md`](../siguientes-pasos.md).
