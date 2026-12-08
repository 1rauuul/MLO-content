# Mantenimiento y operación — MLO CMS

**Corte:** 2026-12-02, commit `589aa24`.

Esta guía cubre los cambios habituales, las migraciones, las pruebas y la
operación del panel y de la API v3.

## 1. Antes de tocar código

1. Confirmar el repositorio correcto:
   `D:\devvv\MLO-content\mlo-teachers`.
2. Revisar `git status`; conservar los cambios ajenos.
3. Leer `AGENTS.md` y la guía de Next.js instalada cuando se vaya a tocar
   routing, Server Actions o componentes de Next.js.
4. Ejecutar la línea base:

```bash
npm install
npm test
npm run lint
npx tsc --noEmit
npm run build
```

5. Para cambios de esquema, disponer de una base de desarrollo desechable o de
   una copia restaurada.

El CI usa Node 22. En el entorno de revisión con Node 24, `npm run build` falló
en el loader CSS de Turbopack y `npx next build --webpack` compiló correctamente;
no cambies la configuración del bundler sin reproducirlo con Node 22.

## 2. Configuración local

```bash
copy .env.example .env.local
```

Completar:

- `DATABASE_URL`;
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` para el primer seed;
- `APP_BASE_URL=http://localhost:3000`;
- `EMAIL_PROVIDER_API_KEY` y `EMAIL_FROM` si se probará correo;
- `MEDIA_SECRET` con una cadena aleatoria larga.

El `.env.local` no se versiona. En producción, usar Secret Manager o el gestor
de secretos del proveedor.

## 3. Comandos

| Objetivo | Comando |
| --- | --- |
| Desarrollo | `npm run dev` |
| Build | `npm run build` |
| Servidor de producción | `npm run start` |
| Tests unitarios/contrato | `npm test` |
| Tests contra PostgreSQL | `npm run test:db` |
| E2E HTTP real | `npm run test:e2e` |
| Lint | `npm run lint` |
| Typecheck | `npx tsc --noEmit` |
| Migrar | `npm run db:migrate` |
| Ver pendientes | `npm run db:migrate -- --status` |
| Baseline de base existente | `npm run db:migrate -- --baseline 20261125000005_recovery_delivery.sql` |
| Crear admin | `npm run seed:admin` |
| Importar curso base | `npm run import:base` |
| Emitir código de vinculación | `npm run link:student` |

`db:apply` existe para aplicar un archivo puntual, pero el camino normal es el
migrador registrado.

## 4. Recetas de cambio

### 4.1 Agregar una ruta del panel

1. Crear la página bajo `app/(panel)/`.
2. En el servidor, llamar a `requireTeacher()` o `requireAdmin()`.
3. Cargar datos con funciones de `lib/`; no duplicar SQL en componentes.
4. Para mutaciones, crear una Server Action en `lib/actions/`.
5. Validar permisos con `getCourseForRead`, `requireEditableCourse` o
   `requireEditableClass`.
6. Revalidar las rutas afectadas con `revalidatePath`.
7. Agregar pruebas de lógica y, si aplica, una prueba E2E.

### 4.2 Agregar un endpoint v3

1. Crear `app/api/mlo/v3/<ruta>/route.ts`.
2. Declarar `export const dynamic = "force-dynamic"`.
3. Implementar `OPTIONS` con `corsPreflight()`.
4. Resolver la identidad con `resolveStudentKey` o `requireStudent`.
5. Validar el cuerpo y los parámetros.
6. Implementar la lógica en `lib/`, no en la ruta.
7. Devolver errores `{ error, message }` con estado HTTP consistente.
8. Agregar cabeceras CORS y `Cache-Control` apropiadas.
9. Probar con `test:e2e` y, si cambia el contrato, con la app.

### 4.3 Cambiar el contrato v3

1. Actualizar `docs/contracts/mlo-v3.md`.
2. Actualizar `lib/content/contract-v3.ts`.
3. Actualizar `lib/content/v3.ts`, `group-release.ts` o los serializadores.
4. Actualizar fixtures en `docs/contracts/fixtures/`.
5. Actualizar pruebas de contrato.
6. Actualizar el parser y los fixtures de la app.
7. Regenerar hashes si cambia la forma canónica.
8. Probar con un release real y con la app en `hybrid`.

No se puede cambiar solo el servidor: los clientes instalados seguirán
enviando/esperando la forma anterior.

### 4.4 Agregar un campo editorial

1. Agregar la columna en una migración nueva.
2. Actualizar el modelo de `lib/content/model.ts`.
3. Actualizar las consultas de publicación.
4. Actualizar serialización y validación.
5. Actualizar formularios y Server Actions.
6. Actualizar `docs/entrega/modelo-datos.md` y el contrato si se publica.
7. Probar publicación, release y consumo desde la app.

### 4.5 Agregar un tipo de actividad

1. Agregar el tipo en las restricciones SQL correspondientes.
2. Actualizar `lib/content/validate.ts` y el modelo.
3. Actualizar serialización y validación del contrato.
4. Actualizar editores y previsualización del panel.
5. Actualizar fixtures válidos e inválidos.
6. Actualizar el cliente móvil y sus validadores.
7. Probar práctica, evaluación e historial en ambos repositorios.

### 4.6 Cambiar autenticación o permisos

- Revisar `lib/auth.ts`, `lib/access.ts`, `lib/student-auth.ts` y
  `lib/rate-limit.ts`.
- No añadir una ruta sin guard.
- No confiar en un id de formulario para autorizar; resolver el recurso desde
  la sesión.
- Probar admin, dueño, maestro ajeno, alumno y visitante.
- Revisar el impacto en cookies, tokens, recuperación y vinculación.

### 4.7 Cambiar imágenes o correo

- Medios: `lib/media/`, `lib/content/publish-media.ts`, `app/api/media/`.
- Correo: `lib/email.ts`, `lib/teacher-emails.ts`, `lib/invitations/`.
- No cambiar `MEDIA_SECRET` sin aceptar que las URLs antiguas dejen de validar.
- No registrar tokens en claro.

## 5. Migraciones

### Regla principal

Los archivos de `supabase/migrations/` son historia. No se edita uno ya
aplicado en producción. Se agrega otro con timestamp posterior.

### Procedimiento

1. Respaldar la base.
2. Crear `YYYYMMDDHHMMSS_descripcion.sql`.
3. Usar `if not exists`, `if exists` y backfills seguros.
4. No incluir `BEGIN`/`COMMIT`; el runner envuelve el archivo en una
   transacción.
5. Ejecutar:

```bash
npm run db:migrate -- --status
npm run db:migrate
```

6. Verificar tablas, datos y logs.
7. Ejecutar tests unitarios y, si aplica, `npm run test:db`.
8. Actualizar el modelo documentado.

### Base existente con esquema aplicado a mano

Si la base ya tenía el esquema pero no `schema_migrations`, ejecutar una sola
vez:

```bash
npm run db:migrate -- --baseline 20261125000005_recovery_delivery.sql
npm run db:migrate
```

No ejecutar `--baseline` en una base nueva. El corte evita marcar como
aplicadas las migraciones posteriores.

### Rollback

Las migraciones son forward-only. Opciones:

1. restaurar una base respaldada;
2. desplegar una migración compensatoria;
3. volver a una versión de aplicación compatible con el esquema anterior, si
   existe.

Antes de desplegar, comprobar si la versión anterior puede leer el esquema
nuevo.

## 6. Pruebas

### Unitarias y de contrato

```bash
npm test
```

Cubren composición, hashes, validación, contrato, autenticación, invitaciones,
medios, permisos y utilidades.

### Base de datos

```bash
npm run test:db
```

Requiere `.env.local` y una base de prueba. No usar producción.

### E2E HTTP

```bash
npm run test:e2e
```

Construye la aplicación, levanta `next start` en el puerto 3107 y prueba rutas,
CORS y el flujo v3.

### Antes de entregar

- `npm test`
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `npm run test:db` en entorno controlado
- `npm run test:e2e` en entorno controlado

## 7. Despliegue

La guía transversal está en [`../despliegue/README.md`](../despliegue/README.md).
Runbooks:

- [`../despliegue/01-infraestructura-propia.md`](../despliegue/01-infraestructura-propia.md)
- [`../despliegue/02-azure.md`](../despliegue/02-azure.md)
- [`../despliegue/03-aws.md`](../despliegue/03-aws.md)
- [`../despliegue/04-google-cloud.md`](../despliegue/04-google-cloud.md)
- [`../despliegue/05-dominio-y-correo.md`](../despliegue/05-dominio-y-correo.md)

### Orden mínimo

1. Elegir dominio estable.
2. Provisionar PostgreSQL.
3. Configurar secretos.
4. Construir y publicar la imagen/despliegue del CMS.
5. Aplicar migraciones en un job controlado.
6. Crear admin e importar base solo en una instalación nueva.
7. Configurar correo y verificar Resend.
8. Verificar TLS, CORS, `/login` y `/api/mlo/v3/courses`.
9. Publicar un APK/AAB que apunte a la nueva URL.
10. Mantener el endpoint anterior hasta que los usuarios actualicen.

No ejecutar migraciones al arrancar cada réplica.

## 8. Variables de producción y secretos

- `DATABASE_URL`: pooler o conexión del proveedor.
- `APP_BASE_URL`: dominio público sin barra final.
- `CORS_ALLOWED_ORIGIN`: origen exacto de Expo web/panel si es cruzado.
- `MEDIA_SECRET`: guardar copia fuera de la base y del servidor.
- `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`.
- `ADMIN_*`: usar solo para el bootstrap y retirar después.

Rotación:

- Una contraseña de base se cambia en el proveedor y se actualiza el secreto.
- Un token de correo se rota en Resend y se actualiza el secreto.
- `MEDIA_SECRET` no se debe rotar sin plan; invalida URLs ya publicadas.
- Revocar sesiones de maestros/alumnos si se compromete una cuenta.

## 9. Respaldos y recuperación

- Respaldar PostgreSQL completo, incluido `media`.
- Frecuencia mínima sugerida: diaria y antes de cada migración.
- Conservar copias fuera del servidor/proveedor.
- Probar la restauración en una base temporal al menos cada trimestre.
- Para RPO bajo, configurar PITR o WAL archiving.
- Nunca borrar una base dañada antes de terminar el análisis.

Prueba de restauración:

1. Crear una base temporal.
2. Restaurar el dump.
3. Arrancar una instancia de staging.
4. Probar login, curso, medios, clases y progreso.
5. Medir el tiempo real de recuperación.

## 10. Soporte y diagnóstico

| Síntoma | Revisar |
| --- | --- |
| Error al conectar la base | `DATABASE_URL`, SSL, pooler, red y límite de conexiones. |
| El panel redirige al login | Cookie, expiración, `sessions`, `activated_at`, dominio/HTTPS. |
| Un maestro no ve su curso | `owner_id`, `is_base`, `role`, `archived_at`. |
| Un alumno no ve contenido | Curso publicado, release v3, `course_access`, membresía y `MLO_ACCESS_CONTROL`. |
| Un grupo no aparece | `class_releases_v3`, visibilidad publicada y `archived_at`. |
| La app recibe 404 | Curso/clase sin release o sin autorización. |
| La app recibe 409 | Grupo no publicado. |
| La web falla por CORS | `CORS_ALLOWED_ORIGIN`, origen exacto y `Vary: Origin`. |
| Las imágenes dan 403 | `MEDIA_SECRET`, `APP_BASE_URL` o firma alterada. |
| Correo no enviado | API key, remitente verificado, logs de Resend y `delivery_error`. |
| Migración pendiente | `npm run db:migrate -- --status`. |
| Demasiados 429 | Revisar `auth_rate_limits` y la IP real detrás del proxy. |

### Logs

- En Vercel: logs de funciones y build.
- En Cloud Run/ECS/Azure: logs del servicio.
- En infraestructura propia: `docker compose logs`.
- No registrar cuerpos con contraseñas, tokens, códigos de recuperación ni
  contenido personal.

## 11. Checklist de entrega

- [ ] El nuevo responsable tiene acceso al repositorio, hosting, PostgreSQL,
  correo, dominio y gestor de secretos.
- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` pasan.
- [ ] `test:db` y `test:e2e` pasan en un entorno controlado.
- [ ] Hay una copia de `.env.example` actualizada sin secretos.
- [ ] `MEDIA_SECRET` y las credenciales están respaldadas fuera del servidor.
- [ ] Las migraciones aplicadas están registradas en `schema_migrations`.
- [ ] Existe una prueba de restauración documentada.
- [ ] El dominio y TLS están definidos.
- [ ] Resend y `EMAIL_FROM` están verificados.
- [ ] `APP_BASE_URL` y `CORS_ALLOWED_ORIGIN` son correctos.
- [ ] Se probó el flujo completo con la app móvil en `hybrid`.
- [ ] Se documentó qué endpoint anterior se conserva para APK instalados.
- [ ] No hay credenciales ni datos personales en Git.
