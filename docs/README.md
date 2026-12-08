# Documentación de MLO · Maestros

**Repositorio:** CMS y API de MLO (`mlo-teachers`)  
**Fecha de revisión:** 2026-12-02  
**Repositorio móvil relacionado:** `D:\devvv\MLO\MLO-Ingenieria-software`

Este directorio es el punto de entrada para quien reciba el proyecto. El CMS es una
aplicación Next.js que permite a los docentes crear cursos, publicar snapshots y
servir contenido a la app MLO mediante `/api/mlo/v3`.

## Lectura recomendada

1. [`../README.md`](../README.md): qué es el proyecto, puesta en marcha y rutas.
2. [`entrega/README.md`](./entrega/README.md): resumen ejecutivo para la entrega.
3. [`arquitectura.md`](./arquitectura.md): cómo están separadas las capas, cómo fluye
   una petición y qué piezas deben cambiar juntas.
4. [`base-de-datos.md`](./base-de-datos.md): modelo vigente, migraciones y reglas de
   publicación.
5. [`desarrollo.md`](./desarrollo.md): entorno local, convenciones, pruebas y recetas
   para extender el sistema.
6. [`operacion.md`](./operacion.md): variables, despliegue, respaldos, seguridad y
   diagnóstico.
7. [`siguientes-pasos.md`](./siguientes-pasos.md): trabajo pendiente para desplegar y
   publicar iOS.

`entrega/` es el resumen ejecutivo; los documentos de este nivel son la referencia
técnica ampliada. Si hay una discrepancia, prevalece el código y el esquema de
[`base-de-datos.md`](./base-de-datos.md).

Documentos de referencia que se conservan:

- [`contracts/mlo-v3.md`](./contracts/mlo-v3.md): contrato público de contenido v3.
- [`despliegue/README.md`](./despliegue/README.md): comparativa y runbooks de despliegue.
- [`../DESPLIEGUE-GCLOUD.md`](../DESPLIEGUE-GCLOUD.md): propuesta concreta para Google
  Cloud.
- [`../PLAN.md`](../PLAN.md): historial de hitos y decisiones del proyecto.
- [`superpowers/specs/`](./superpowers/specs/) y
  [`superpowers/plans/`](./superpowers/plans/): diseño y ejecución de cambios
  recientes. Son documentos históricos, no la fuente de verdad del código actual.
- [`../DATABASE teacher.md`](../DATABASE%20teacher.md): referencia histórica del
  esquema. Para el modelo vigente usa [`base-de-datos.md`](./base-de-datos.md).

## Qué es y qué no es este repositorio

Incluye:

- Panel web para administradores y maestros.
- Autenticación de docentes por cookie y de alumnos por Bearer.
- Editor de cursos, unidades, subtemas, lecciones, actividades y bibliografía.
- Gestión de grupos, invitaciones, alumnado y contenido propio del grupo.
- Publicación de releases inmutables v3.
- API móvil `/api/mlo/v3`, imágenes firmadas y respaldo de progreso.

No incluye:

- La aplicación móvil. Vive en `D:\devvv\MLO\MLO-Ingenieria-software`.
- Un CMS genérico o editor de páginas.
- Un servidor SMTP propio. El correo sale por Resend.
- Procesamiento de pagos, calificaciones normalizadas ni analítica docente.

## Mapa rápido

| Ruta | Responsabilidad |
|---|---|
| `app/(panel)/` | Panel autenticado: cursos, grupos, editor y administración. |
| `app/(public)/`, `app/login/`, `app/join/` | Login, invitaciones y recuperación. |
| `app/api/mlo/v3/` | API pública consumida por MLO. |
| `app/api/media/` | Carga y entrega de imágenes. |
| `lib/actions/` | Server Actions del panel. |
| `lib/content/` | Dominio editorial, composición, validación y releases. |
| `lib/invitations/`, `lib/student-*.ts`, `lib/teacher-*.ts` | Identidad, invitaciones y cuentas. |
| `lib/classes.ts` | Grupos, membresías y publicación de grupos. |
| `supabase/migrations/` | Fuente de verdad del esquema. |
| `scripts/` | Migración, seed, importación, exportación y pruebas HTTP. |
| `.github/workflows/ci.yml` | Pruebas, lint, TypeScript y build. |

## Reglas que no deben romperse

- **La API v3 es el contrato público.** No se sirve `/api/mlo/v2`; los releases v2
  solo son historial interno.
- **Un release es inmutable.** Editar el borrador no cambia lo que ya descargó un
  alumno. Hay que volver a publicar.
- **`content_id` es estable.** Las claves UUID son internas; los IDs publicados se
  derivan del catálogo y del `content_id`.
- **Publicar es una transacción.** Un curso o grupo no debe quedar marcado como
  publicado si la validación o la creación del snapshot fallan.
- **La autorización se comprueba en el servidor.** Ocultar un botón no es una
  restricción de seguridad.
- **No se editan migraciones aplicadas.** Se añade un archivo nuevo en
  `supabase/migrations/` y se ejecuta `npm run db:migrate`.
- **`MEDIA_SECRET` y `APP_BASE_URL` afectan datos ya publicados.** Cambiarlos sin un
  plan invalida imágenes o enlaces de releases anteriores.
- **El rol de base necesita saltarse RLS o ser dueño de las tablas.** Las tablas
  tienen RLS activo y no tienen políticas; el rol `anon` de Supabase no sirve.

## Verificación de esta entrega

Ejecutado el 2026-12-02:

| Comprobación | Resultado |
|---|---|
| `npm test` | 205 pruebas correctas |
| `npm run lint` | Sin errores |
| `npx tsc --noEmit` | Sin errores |
| `npx next build --webpack` | Build correcto; 40 rutas generadas |
| `npm run build` (Turbopack) | Falló en este entorno al crear el proceso del loader de CSS |
| `npm run test:db` | No ejecutado: el entorno no resolvió el host del pooler de Supabase |

El CI usa Node.js 22. El build con Turbopack debe comprobarse en ese runtime antes de
descartar el fallo local; mientras tanto, `next build --webpack` es una alternativa
verificada. Consulta el diagnóstico en [`desarrollo.md`](./desarrollo.md).
