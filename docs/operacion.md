# Operación y despliegue

## 1. Arquitectura mínima de producción

```text
Internet
   │ HTTPS
   ▼
CMS Next.js (Node)
   ├─ panel /login, /mis-cursos, /cursos, /grupos
   ├─ páginas públicas /join, /invitacion, /recuperar, /restablecer
   ├─ API /api/mlo/v3/**
   └─ imágenes /api/media/**
   │ TLS
   ▼
PostgreSQL 16/17

CMS ──HTTPS──► Resend
```

La app móvil necesita una URL pública estable terminada en `/api/mlo/v3`. Esa URL se
compila dentro del APK/AAB (`EXPO_PUBLIC_API_URL`), por lo que cambiarla exige
recompilar y redistribuir.

No se puede desplegar como sitio estático: usa cookies, Server Actions, Route Handlers
y acceso a base de datos.

Opciones válidas:

- Vercel + Supabase.
- Cloud Run + Cloud SQL.
- Azure Container Apps + PostgreSQL Flexible Server.
- AWS ECS/Fargate + RDS.
- VM propia con Docker/PostgreSQL/Caddy.

La comparación y los runbooks están en
[`despliegue/README.md`](./despliegue/README.md). La propuesta concreta para Google
Cloud está en [`../DESPLIEGUE-GCLOUD.md`](../DESPLIEGUE-GCLOUD.md).

## 2. Variables de entorno

### Runtime del CMS

| Variable | Obligatoria | Uso |
|---|---:|---|
| `DATABASE_URL` | Sí | Conexión PostgreSQL con TLS. Debe ser válida desde el runtime. |
| `APP_BASE_URL` | Sí en producción | Dominio público sin barra final; se usa en enlaces e imágenes firmadas. |
| `MEDIA_SECRET` | Sí | HMAC de las URLs de imágenes. No rotar sin plan. |
| `EMAIL_PROVIDER_API_KEY` | Para correo | API key de Resend. |
| `EMAIL_FROM` | Para correo | Remitente verificado en Resend. |
| `CORS_ALLOWED_ORIGIN` | Para web cruzada | Origen exacto permitido. Un solo origen. |
| `MLO_ACCESS_CONTROL` | No | `on` exige `course_access` también para el curso base. |
| `MLO_LOCAL_URL` | No | Solo desarrollo; añade un enlace al servidor Expo local. |
| `NODE_ENV` | Sí | `production` activa cookies seguras y restricciones de CORS. |
| `PORT` | No | Puerto HTTP; por defecto 3000. |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Recomendada | Clave estable de Server Actions entre builds/réplicas. |

### Variables de bootstrap

| Variable | Uso |
|---|---|
| `ADMIN_NAME` | Nombre del primer administrador. |
| `ADMIN_EMAIL` | Correo del administrador; `seed:admin` hace upsert por email. |
| `ADMIN_PASSWORD` | Contraseña inicial; retirarla del entorno tras el seed. |

### Variables que no lee el código actual

- `DATABASE_URL_DIRECT`: aparece en `.env.example` y en documentación antigua.
  `lib/db.ts` y `scripts/migrate.ts` usan `DATABASE_URL`.
- `SESSION_SECRET`: las sesiones son tokens aleatorios hasheados, no JWT firmados.
- `MLO_DEEP_LINK_BASE`: el esquema es fijo en el código.

No las configures esperando que cambien el comportamiento.

### App MLO

| Variable | Valor |
|---|---|
| `EXPO_PUBLIC_DATA_MODE` | `hybrid` para producción. |
| `EXPO_PUBLIC_API_URL` | `https://<host>/api/mlo/v3`, sin barra final. |

Son públicas y de build. No pongas secretos con prefijo `EXPO_PUBLIC_`.

## 3. Orden de despliegue

1. **Elegir dominio y proveedor.** No cambies el dominio de la API después de publicar
   binarios sin conservar el anterior.
2. **Provisionar PostgreSQL.** Activa TLS, respaldos automáticos y acceso privado cuando
   sea posible.
3. **Crear el rol de aplicación.** Debe ser dueño de las tablas o tener `BYPASSRLS`.
4. **Configurar secretos.** `DATABASE_URL`, `MEDIA_SECRET`, `APP_BASE_URL`,
   `EMAIL_*`, `CORS_ALLOWED_ORIGIN`.
5. **Construir la imagen o proyecto.** No hay `Dockerfile` en el repositorio; añádelo o
   usa el build nativo de la plataforma.
6. **Ejecutar migraciones antes de arrancar la nueva versión.**
7. **Crear el admin e importar el base** solo en una instalación nueva.
8. **Arrancar el CMS** y verificar `/login`.
9. **Publicar un curso y un grupo** de prueba.
10. **Configurar respaldos y monitoreo.**
11. **Compilar y distribuir MLO** con la URL definitiva.

### Build

```bash
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build
```

En el entorno de revisión del 2026-12-02, el build con Turbopack falló por un proceso
auxiliar del loader CSS. `npx next build --webpack` compiló correctamente. Usa Node 22
en producción/CI y verifica el build real antes de desplegar. Ver
[`desarrollo.md`](./desarrollo.md#fallo-conocido-de-turbopack-en-windowsnode-24).

### Migraciones

```bash
npm run db:migrate -- --status
npm run db:migrate
```

En una base existente que ya tenía el esquema aplicado a mano:

```bash
npm run db:migrate -- --baseline 20261125000005_recovery_delivery.sql
npm run db:migrate
```

Las migraciones son hacia adelante. Un rollback de aplicación no revierte el esquema;
si una migración es incompatible, el rollback real es restaurar una base respaldada.

### Bootstrap

Solo en una instalación nueva:

```bash
npm run seed:admin
npm run import:base
```

`seed:admin` hace upsert y vuelve a poner la contraseña. No lo ejecutes en cada arranque.
`import:base` reimporta el fixture y puede alterar datos reales si no entiendes su
idempotencia; pruébalo primero en staging.

## 4. Verificación después de desplegar

Mínimo:

```bash
curl -I https://<host>/login
curl -I https://<host>/api/mlo/v3/courses
curl -I https://<host>/api/media/00000000-0000-0000-0000-000000000000
```

Esperado:

- `/login` responde `200`.
- `/api/mlo/v3/courses` sin identidad responde `400` de validación, no `500`.
- El UUID de media inexistente responde `404`, no `500`.

Prueba funcional:

1. Login de administrador.
2. Crear un maestro e invitarlo.
3. Aceptar la invitación y crear contraseña.
4. Crear un curso y publicarlo.
5. Crear un grupo, publicarlo e invitar a un alumno.
6. Abrir `/join?token=...`, unirse y descargar el release.
7. Comprobar una imagen publicada y un correo real.

No hay endpoint `/health`. Para liveness usa `/login`; para una comprobación de base,
un `select 1` desde el proveedor o un monitor que consulte una página que dependa de la
base.

## 5. Seguridad

- No expongas PostgreSQL a Internet.
- Usa TLS en la base y en el borde.
- Mantén `MEDIA_SECRET` y `EMAIL_PROVIDER_API_KEY` en un gestor de secretos.
- No reutilices `ADMIN_PASSWORD` como secreto permanente.
- Aplica el rate limit existente y pon límites de cuerpo/tiempo en el proxy.
- Define `CORS_ALLOWED_ORIGIN` para Expo web; no uses `*` en producción.
- Configura cabeceras de seguridad en el proxy.
- Revisa logs de 5xx, fallos de correo y errores de migración.

El rate limit por IP usa `X-Forwarded-For`/`X-Real-IP`. Si hay Cloudflare u otro proxy,
asegúrate de que la IP que llega al CMS sea la del cliente y no la del proxy.

## 6. Correo

El envío actual:

- Usa la API HTTP de Resend.
- Espera hasta 10 segundos.
- No tiene cola ni reintentos automáticos.
- Si falla, la invitación de alumno sigue existiendo y el panel muestra el enlace.
- Para docentes, la recuperación se guarda antes de enviar; un fallo no deja un token
  utilizable sin `sent_at`.

Configura `EMAIL_FROM` con un dominio verificado. No hay fallback automático a
`onboarding@resend.dev`. Prueba Gmail y Outlook y revisa SPF/DKIM/DMARC.

## 7. Respaldos y restauración

Respaldar:

- PostgreSQL completo (incluye `media.bytes`).
- Variables y secretos.
- `MEDIA_SECRET`.
- Configuración de DNS/proxy.

Recomendación:

- Dump diario y retención de 30 días como mínimo.
- Copia fuera del servidor/proveedor.
- PITR si el RPO lo exige.
- Prueba de restauración trimestral en una base temporal.

No borres una base dañada ni los releases antes de terminar el análisis.

## 8. Actualizaciones y rollback

Procedimiento:

1. Verifica CI y build.
2. Etiqueta la imagen/versión actual.
3. Ejecuta migraciones compatibles.
4. Despliega la nueva versión.
5. Haz smoke tests.
6. Si falla, vuelve a la versión anterior solo si el esquema sigue siendo compatible.
7. Si no lo es, restaura la base y la versión correspondiente.

La publicación crea snapshots inmutables; una actualización del CMS no debe reescribir
los releases existentes.

## 9. Problemas frecuentes

| Problema | Revisión |
|---|---|
| La app no ve un curso | Debe estar `published`, no archivado y autorizado |
| El grupo da `409 unpublished` | El curso padre o el grupo no tienen release |
| El alumno no puede entrar | Membresía, cupo, grupo archivado o invitación usada/vencida |
| Imágenes 404 | `MEDIA_SECRET` distinto, `APP_BASE_URL` distinto o release antiguo |
| CORS bloqueado | `CORS_ALLOWED_ORIGIN` no coincide exactamente con el origen |
| 0 filas en la base | Rol sin `BYPASSRLS`/ownership |
| Migración falla por conexión | Pooler transaccional o `DATABASE_URL` incorrecta |
| El correo no sale | Credenciales, remitente no verificado o límite del proveedor |
| El build falla en CSS | Node 22 y, como diagnóstico, `next build --webpack` |

## 10. Pendientes operativos

El detalle y el orden recomendado están en
[`siguientes-pasos.md`](./siguientes-pasos.md). En resumen:

- Elegir y ejecutar el despliegue real.
- Definir dominio y correo.
- Configurar respaldos/monitoreo.
- Publicar una build iOS.
- Probar MLO en dispositivo con `hybrid` contra producción.
