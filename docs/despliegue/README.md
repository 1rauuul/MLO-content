# Despliegue de MLO CMS + MLO App

**Fecha de revisión:** 2026-12-02
**Repositorios revisados:**

- CMS y API: `D:\devvv\MLO-content\mlo-teachers`
  En este documento se abrevia como **CMS**.
- Cliente móvil: `D:\devvv\MLO\MLO-Ingenieria-software`
  En este documento se abrevia como **MLO** o **App MLO**.

Este directorio contiene cuatro runbooks de despliegue, un runbook transversal
de dominio/correo y una guía de variables de entorno para Vercel:

| Documento | Uso |
|---|---|
| [`01-infraestructura-propia.md`](./01-infraestructura-propia.md) | VM(s), Docker Compose, Caddy, PostgreSQL propio y respaldos. |
| [`02-azure.md`](./02-azure.md) | Azure Container Apps, PostgreSQL Flexible Server, Key Vault y ACR. |
| [`03-aws.md`](./03-aws.md) | ECS Fargate, ALB, RDS PostgreSQL, Secrets Manager y ECR. |
| [`04-google-cloud.md`](./04-google-cloud.md) | Cloud Run, Cloud SQL, Secret Manager y Artifact Registry. |
| [`05-dominio-y-correo.md`](./05-dominio-y-correo.md) | Cambio de dominio web, API, enlaces, imágenes firmadas y correo con Resend. |
| [`06-vercel-variables-entorno.md`](./06-vercel-variables-entorno.md) | Alta de variables en un proyecto Vercel nuevo, valores nuevos y verificación. |

---

## 1. Conclusión ejecutiva

La solución no es una sola aplicación: son **dos artefactos independientes**.

1. **CMS**: una aplicación Next.js con panel para maestros, páginas públicas de
   invitación/recuperación, API móvil `/api/mlo/v3` y entrega de imágenes
   almacenadas en PostgreSQL.
2. **App MLO**: una aplicación Expo/React Native que se compila con la URL del
   CMS **incrustada en el binario**. No es un sitio que se pueda "mover de
   servidor" sin volver a compilar.

La arquitectura mínima obligatoria es:

```text
Android / iOS / Web MLO
          │ HTTPS
          ▼
  CMS Next.js (puerto 3000)
   ├─ panel web
   ├─ /join, /invitacion, /restablecer
   ├─ /api/mlo/v3/**
   ├─ /api/media/**
   └─ HTTPS saliente ──► Resend
          │
          │ TLS obligatorio
          ▼
  PostgreSQL 16/17
```

Para producción, la recomendación es:

- Usar un **dominio permanente para la API**, por ejemplo
  `https://api.mlo.example.mx/api/mlo/v3`, y no volver a cambiarlo. La
  infraestructura puede cambiar detrás del DNS.
- Mantener el panel y las páginas públicas en `https://mlo.example.mx`.
- Usar un subdominio separado para correo, por ejemplo
  `notificaciones.example.mx`, para no modificar los registros MX del correo
  institucional.
- Conservar el endpoint anterior de la app instalada, como
  `https://mlo-enrichment.vercel.app/api/mlo/v3`, hasta que todos los usuarios
  hayan actualizado el APK/AAB. La URL está compilada en las versiones
  existentes.

Si la prioridad es **control y costo**, la infraestructura propia es viable.
Si la prioridad es **poca operación y alta disponibilidad**, el orden recomendado
es:

1. Google Cloud Run + Cloud SQL.
2. Azure Container Apps + PostgreSQL Flexible Server.
3. AWS ECS Fargate + RDS (más piezas y más costo operativo).

No se recomienda ejecutar producción desde una computadora doméstica con
Internet residencial, sin UPS, sin IP fija, sin respaldo fuera de sitio y sin
acceso fuera de banda. Sí es viable un servidor propio en un centro de datos,
un VPS o una VM institucional.

---

## 2. Lo que realmente hay que desplegar

### 2.1 CMS

| Componente | Tecnología / comportamiento |
|---|---|
| Framework | Next.js `16.4.6`, React `19.3.0` |
| Runtime | Node.js; el CI usa Node 22 |
| Servidor | `next start`, puerto `3000` por defecto |
| Base de datos | PostgreSQL 16/17, cliente `postgres` (postgres.js) |
| SSL de base | `ssl: "require"` fijo en `lib/db.ts` |
| Autenticación | Cookies de maestro en tabla `sessions`; tokens Bearer de alumno en `student_sessions` |
| Correo | Resend por HTTP (`https://api.resend.com/emails`) |
| Imágenes | Tabla `media` con `bytea`; no hay S3/Blob/Cloud Storage |
| URL de imágenes | Firmadas con HMAC (`MEDIA_SECRET`) y `APP_BASE_URL` |
| API pública | `/api/mlo/v3/**` |
| Migraciones | 38 archivos en `supabase/migrations` |
| Migrador | `npm run db:migrate` |
| Bootstrap | `npm run seed:admin`, `npm run import:base` |

Rutas externas relevantes:

- `/login`
- `/invitacion?token=...`
- `/restablecer?token=...`
- `/recuperar`
- `/join?token=...`
- `/api/mlo/v3/**`
- `/api/media/{uuid}?sig=...`

### 2.2 App MLO

| Componente | Tecnología / comportamiento |
|---|---|
| Framework | Expo SDK 58, React Native 0.88 |
| Router | Expo Router |
| Persistencia local | `expo-sqlite` |
| Modo de datos | `local` o `hybrid`; producción usa `hybrid` |
| API | `EXPO_PUBLIC_API_URL`, compilada en el binario |
| Sesión | `expo-secure-store` en nativo; en web el token vive en memoria |
| Deep link | Esquema `mloingenieriasoftware://join-class?token=...` |
| Android | `com.mlo.ingenieriasoftware`, `versionCode: 19` |
| iOS | Falta `ios.bundleIdentifier` en `app.json`; hay que definirlo antes de publicar en App Store |
| Build | EAS (`preview` APK, `production` AAB) o build nativo local |
| Web | Export estático `expo export --platform web`; es soporte/demo, no un servidor |

MLO **no necesita** cómputo cloud para funcionar: el binario se distribuye por
Google Play, App Store o APK directo. Lo que se despliega en la nube es el CMS,
la base de datos, el correo y, opcionalmente, la demo web.

---

## 3. Variables de entorno reales

### 3.1 CMS

| Variable | Obligatoria | Uso | Observaciones |
|---|---:|---|---|
| `DATABASE_URL` | Sí | Conexión de runtime | Debe ser TLS. Puede apuntar a PgBouncer/pooler. |
| `DATABASE_URL_DIRECT` | No | Reservada para administración | **El código actual no la lee**. `db:migrate` usa `DATABASE_URL`. |
| `ADMIN_NAME` | Solo bootstrap | Nombre del primer admin | No dejar en runtime permanente. |
| `ADMIN_EMAIL` | Solo bootstrap | Email del primer admin | El seed hace upsert por email. |
| `ADMIN_PASSWORD` | Solo bootstrap | Contraseña inicial | Guardar en secreto; retirar después del seed. |
| `MLO_ACCESS_CONTROL` | No | `on` exige `course_access` también para el curso base | Si se activa sin concesiones, MLO puede ver el curso vacío. |
| `EMAIL_PROVIDER_API_KEY` | Para correo | API key de Resend | Sin ella no se envía correo. |
| `EMAIL_FROM` | Para correo | Remitente verificado | **No hay fallback automático** a `onboarding@resend.dev`. |
| `APP_BASE_URL` | Sí en producción | Dominio público del CMS | Se usa en enlaces de invitación, recuperación y URLs firmadas de imágenes. |
| `CORS_ALLOWED_ORIGIN` | Para MLO web | Origen exacto permitido | Un solo origen. Sin ella, producción no emite CORS. |
| `MEDIA_SECRET` | Sí | Firma HMAC de imágenes | **No rotar** sin plan; invalida URLs ya publicadas. |
| `MLO_LOCAL_URL` | Solo desarrollo | Enlace al Expo local | No definir en producción: muestra un botón "Abrir MLO local". |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Recomendada | Clave de Server Actions | Debe existir en build; una sola imagen compartida por réplicas. |
| `NODE_ENV` | Sí | `production` | Activa cookies `Secure`. |
| `PORT` | No | Puerto HTTP | Por defecto `3000`. |

Variables que aparecen en documentación antigua pero **no las lee el código**:

- `SESSION_SECRET`
- `MLO_DEEP_LINK_BASE`
- `DATABASE_URL_DIRECT` para el migrador actual

No las configures esperando que cambien el comportamiento. El enlace profundo
de la app está fijo en el código: `mloingenieriasoftware://join-class?token=...`.

### 3.2 App MLO

| Variable | Obligatoria | Uso |
|---|---:|---|
| `EXPO_PUBLIC_DATA_MODE` | Sí para producción | Debe ser `hybrid` para consultar el CMS. |
| `EXPO_PUBLIC_API_URL` | Sí en híbrido | Base completa, sin barra final, terminando en `/api/mlo/v3`. |

Son variables **públicas y de build**. No metas secretos con prefijo
`EXPO_PUBLIC_`. Cambiar `EXPO_PUBLIC_API_URL` exige recompilar y redistribuir.

---

## 4. Hallazgos de la revisión que condicionan el despliegue

| # | Hallazgo | Severidad | Qué hacer |
|---:|---|---:|---|
| 1 | `lib/db.ts` fuerza `ssl: "require"` | Alta | En PostgreSQL propio hay que habilitar TLS. En `postgres.js`, `require` cifra pero no valida el certificado (`rejectUnauthorized: false`). |
| 2 | Las tablas tienen RLS activado y **sin políticas** | Alta | El rol de runtime debe ser dueño de las tablas o tener `BYPASSRLS`; si no, verá cero filas. No basta con `GRANT SELECT`. |
| 3 | `EXPO_PUBLIC_API_URL` está compilada en el APK/AAB | Alta | Los APK ya instalados seguirán llamando al dominio anterior. Hay que conservar ese endpoint o hacer una actualización forzada. |
| 4 | `APP_BASE_URL` se incrusta en los releases como URL absoluta de imágenes | Alta | Cambiar de dominio no reescribe releases antiguos. Hay que conservar el dominio anterior o republicar cursos/grupos. |
| 5 | `MEDIA_SECRET` firma las URLs existentes | Alta | Si se pierde o rota, las imágenes publicadas dejan de validar. Guardarlo en el gestor de secretos y en respaldo aparte. |
| 6 | No hay Dockerfile ni `output: "standalone"` | Media | Añadir imagen de contenedor para Azure/AWS/GCP/infra propia. |
| 7 | No hay endpoint de salud | Media | Usar `/login` como liveness temporal o añadir `/api/health` con `select 1`. |
| 8 | `CORS_ALLOWED_ORIGIN` admite un solo origen | Media | Un entorno por origen. Si habrá varias webs MLO, hay que modificar el código. |
| 9 | El envío de correo es síncrono y sin cola | Media | El Server Action espera hasta 10 s a Resend. No hay reintentos de Cloud Tasks/SQS. |
| 10 | No hay webhook de rebotes/quejas de Resend | Media | Revisar el panel de Resend y operar manualmente. |
| 11 | Las imágenes viven en PostgreSQL | Media | El respaldo de la base incluye las imágenes; la base crece. Migrar a objetos exige cambio de código. |
| 12 | No hay `ios.bundleIdentifier` | Media | Definirlo antes de generar un build de iOS. |
| 13 | `DATABASE_URL_DIRECT` no lo usa `db:migrate` | Baja | Para migrar, apuntar `DATABASE_URL` a la conexión directa. |
| 14 | `EMAIL_FROM` no tiene fallback | Baja | Configurarlo explícitamente aunque se use el remitente de pruebas de Resend. |
| 15 | La documentación de GCP menciona Cloud Tasks | Baja | Es una recomendación futura; hoy no está implementado. |

---

## 5. Decisión de dominio: hazlo una sola vez

### 5.1 Dominios recomendados

Usa nombres estables y separa responsabilidades:

```text
mlo.example.mx                 → panel, landing de invitación, imágenes
api.mlo.example.mx             → API móvil estable (mismo servicio Next.js)
app.mlo.example.mx             → demo web MLO (opcional)
notificaciones.example.mx      → remitente Resend
```

Puedes simplificar usando `mlo.example.mx` para panel y API. Lo importante es
que la URL de la API quede **congelada** para los binarios nuevos.

### 5.2 Regla de oro

No cambies `EXPO_PUBLIC_API_URL` por cada proveedor. Asígnale un dominio propio:

```text
EXPO_PUBLIC_API_URL=https://api.mlo.example.mx/api/mlo/v3
```

Después, el DNS de `api.mlo.example.mx` puede apuntar a Vercel, a tu VM, a
Azure, AWS o GCP sin recompilar la app.

### 5.3 Lo que no se puede cambiar sin recompilar

- El host y la ruta de la API.
- El esquema de deep link, si se cambia.
- El `package`/`bundleIdentifier`, si se cambia.
- La versión de la app y su `versionCode`.

---

## 6. Base de datos: SSL, RLS y rol de aplicación

### 6.1 SSL obligatorio

`lib/db.ts` hace:

```ts
postgres(url, {
  max: 5,
  prepare: false,
  ssl: "require",
});
```

Consecuencias:

- PostgreSQL debe aceptar SSL.
- En un PostgreSQL propio hay que generar certificado y habilitar `ssl=on`.
- `require` en `postgres.js` usa TLS pero desactiva la validación del
  certificado. Para producción endurecida, hay que cambiar el código para usar
  `verify-full` y un CA, o al menos limitar el acceso por red privada.

No levantes PostgreSQL sin TLS esperando que la app funcione: no conectará.

### 6.2 RLS sin políticas

Las migraciones activan RLS en las tablas y no crean políticas. En PostgreSQL,
un rol que no es dueño de la tabla y no tiene `BYPASSRLS` verá **cero filas**.

Opciones:

1. **Simple:** la aplicación usa el mismo rol dueño que aplicó las migraciones.
2. **Separado:** crear `mlo_app` con `BYPASSRLS` y permisos DML, y migrar con
   `mlo_owner`.
3. **Más estricto:** crear políticas RLS para `mlo_app`. Es trabajo adicional y
   no es necesario si la base no está expuesta a Supabase Data API/PostgREST.

Para la primera puesta en producción, la opción 1 es la de menor riesgo de
romper la aplicación. La opción 2 es aceptable si se controla el acceso de red.
No uses solo `GRANT SELECT` sin `BYPASSRLS`: la app arrancaría pero no leería
datos.

### 6.3 Conexiones

El pool es de **5 conexiones por instancia**. Con 10 réplicas son 50 conexiones.

- Azure PostgreSQL Flexible Server: activar PgBouncer integrado.
- AWS RDS: usar RDS Proxy si habrá muchas tareas o réplicas.
- GCP Cloud SQL: limitar `max-instances` de Cloud Run; 5 × 5 = 25 conexiones.
- Infra propia: PgBouncer opcional; con 2-4 instancias, 20 conexiones es
  manejable.

`prepare: false` permite transaction pooling, pero no cambies el pool sin medir.

---

## 7. Migración de datos desde Supabase o desde la base actual

Si la instalación es nueva, salta a la sección 8.

Si vas a conservar maestros, alumnos, cursos, releases, progreso y multimedia:

1. Programa una ventana de mantenimiento. No hagas `pg_dump` de producción con
   escrituras activas y luego esperes que no se pierda nada.
2. Usa la conexión **directa** de PostgreSQL, no el pooler transaccional, para
   el volcado.
3. Conserva el `MEDIA_SECRET` actual. Si cambia, las URLs firmadas de los
   releases existentes dejarán de validar.
4. Volca con propietario/ACL fuera:

   ```bash
   pg_dump \
     --format=custom \
     --no-owner \
     --no-privileges \
     --file=mlo-prod.dump \
     "$DATABASE_URL_ORIGEN_DIRECTA"
   ```

5. Restaura en la base nueva:

   ```bash
   pg_restore \
     --clean --if-exists \
     --no-owner --no-privileges \
     --dbname="$DATABASE_URL_DESTINO_DIRECTA" \
     mlo-prod.dump
   ```

6. Verifica conteos y objetos:

   ```sql
   select 'teachers' as tabla, count(*) from teachers
   union all select 'students', count(*) from students
   union all select 'courses', count(*) from courses
   union all select 'classes', count(*) from classes
   union all select 'releases_v3', count(*) from releases_v3
   union all select 'class_releases_v3', count(*) from class_releases_v3
   union all select 'media', count(*) from media
   union all select 'student_progress', count(*) from student_progress;
   ```

7. Comprueba que `schema_migrations` contiene las 38 migraciones y que
   `npm run db:migrate -- --status` no reporta pendientes.
8. Comprueba el tamaño y hashes de multimedia:

   ```sql
   select count(*) as imagenes,
          sum(byte_size) as bytes,
          count(distinct sha256) as hashes_distintos
     from media;
   ```

9. Apunta una instancia de staging al clon restaurado y prueba:
   - login de maestro;
   - API `/api/mlo/v3/courses`;
   - descarga de una imagen firmada;
   - invitación y reclamo;
   - progreso de alumno.
10. No borres la base anterior hasta superar el periodo de rollback.

---

## 8. Orden común de despliegue

Este orden aplica a los cuatro proveedores.

### Fase 0: decisiones

1. Elegir dominio de panel, API, web y correo.
2. Elegir región.
3. Elegir si se conserva la base actual o se crea una nueva.
4. Definir RPO/RTO:
   - mínimo recomendado: RPO 24 h, RTO 8 h;
   - producción institucional: RPO 15 min, RTO 4 h.
5. Definir si MLO web será público o solo demo.
6. Confirmar que se conservará el endpoint anterior de la app instalada.

### Fase 1: DNS y TLS

1. Crear/verificar la zona DNS.
2. Bajar TTL a 300 s al menos 24 h antes del corte.
3. Crear registros A/AAAA/CNAME de panel y API.
4. Emitir certificados.
5. Verificar HTTPS antes de apuntar usuarios.
6. Preparar el subdominio de correo; no tocar los MX del dominio raíz.

### Fase 2: PostgreSQL

1. Crear instancia PostgreSQL 16/17.
2. Crear base `mlo`.
3. Crear rol dueño/migrador.
4. Habilitar TLS.
5. Configurar red privada y firewall.
6. Activar respaldos automáticos y PITR.
7. Configurar parámetros de conexión.

### Fase 3: secretos

Crear en el gestor de secretos:

- `DATABASE_URL`
- `EMAIL_PROVIDER_API_KEY`
- `EMAIL_FROM` si se maneja como secreto
- `MEDIA_SECRET`
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`
- `ADMIN_PASSWORD` solo para bootstrap

### Fase 4: imagen del CMS

1. `npm ci`
2. `npm test`
3. `npm run lint`
4. `npx tsc --noEmit`
5. `npm run build`
6. Construir imagen.
7. Publicar en registro.

### Fase 5: migraciones

1. Ejecutar `npm run db:migrate -- --status` con `DATABASE_URL` directa.
2. Ejecutar `npm run db:migrate`.
3. Verificar `schema_migrations`.
4. Ejecutar `npm run seed:admin`.
5. Ejecutar `npm run import:base` solo si la instalación es nueva.
6. Retirar `ADMIN_PASSWORD` del runtime.

No ejecutes migraciones al arrancar cada réplica. Debe ser un job controlado.

### Fase 6: servicio CMS

1. Desplegar la imagen.
2. Configurar `APP_BASE_URL`, `CORS_ALLOWED_ORIGIN`, `EMAIL_FROM`.
3. Verificar `/login`.
4. Verificar `/api/mlo/v3/courses`.
5. Verificar `/api/media/...`.
6. Verificar cookies `Secure`.
7. Verificar CORS con `OPTIONS`.

### Fase 7: correo

1. Verificar el dominio en Resend.
2. Publicar SPF, DKIM y DMARC.
3. Enviar a Gmail, Outlook y correo institucional.
4. Revisar SPF/DKIM/DMARC en las cabeceras.
5. Probar invitación de maestro, recuperación de maestro, invitación de alumno
   y recuperación de alumno.

### Fase 8: App MLO

1. Actualizar `eas.json` con la URL estable de API.
2. `EXPO_PUBLIC_DATA_MODE=hybrid`.
3. `npx tsc --noEmit`
4. `npm test`
5. `npm run lint`
6. Build preview.
7. Instalar en dispositivo real y probar registro, login, curso, clase,
   descarga de imagen y progreso.
8. Build production.
9. Publicar en Play Console/App Store.

### Fase 9: corte

1. Congelar publicaciones o poner mantenimiento breve.
2. Volcar/restaurar datos si aplica.
3. Cambiar DNS o balanceador al nuevo CMS.
4. Verificar que el dominio anterior sigue funcionando para APK antiguos.
5. Activar alertas.

### Fase 10: estabilización

1. Observar 24-72 h.
2. Revisar errores 5xx, latencia, conexiones, correos rebotados.
3. Probar restauración de respaldo.
4. Documentar rollback.
5. No retirar el dominio anterior hasta que no haya clientes antiguos.

---

## 9. Verificación mínima después del despliegue

### CMS

```bash
curl -I https://mlo.example.mx/login
curl -I https://api.mlo.example.mx/api/mlo/v3/courses
curl -i -X OPTIONS https://api.mlo.example.mx/api/mlo/v3/courses \
  -H "Origin: https://app.mlo.example.mx" \
  -H "Access-Control-Request-Method: GET"
```

Comprueba:

- `200` en `/login`.
- `200`/`401` coherente en la API.
- `Access-Control-Allow-Origin` exacto.
- Cookie `mlo_session` con `Secure`, `HttpOnly`, `SameSite=Lax`.
- HTTPS válido, sin advertencias.
- `APP_BASE_URL` correcto en un enlace de invitación nuevo.
- Una imagen firmada responde `200` y `Cache-Control` público.
- Una imagen sin firma y sin sesión responde `404`.

### App MLO

- Registro y login.
- Descarga de cursos.
- Unirse por código.
- Reclamar invitación.
- Descargar una imagen y verla sin conexión.
- Completar un ejercicio/evaluación.
- Sincronizar progreso.
- Recuperar contraseña por correo.
- Reinstalar y restaurar respaldo.

---

## 10. Respaldos y recuperación

### Qué respaldar

- PostgreSQL completo, incluyendo `media`.
- Secretos: `MEDIA_SECRET`, `DATABASE_URL`, API key de Resend,
  `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
- Configuración DNS como código o inventario.
- Imágenes de contenedor/versiones desplegadas.
- `eas.json` y credenciales de firma de Android/iOS.
- Este directorio de documentación.

### Frecuencia recomendada

| Elemento | Frecuencia | Retención |
|---|---|---|
| `pg_dump` completo | Diario | 30 días |
| WAL/PITR | Continuo | 7-35 días |
| Snapshot semanal | Semanal | 12 semanas |
| Snapshot mensual | Mensual | 12 meses |
| Configuración/secretos | En cada cambio | Historial |

### Regla 3-2-1

- 3 copias.
- 2 medios distintos.
- 1 fuera de sitio.

Cifra los respaldos y prueba una restauración completa antes de la salida a
producción. Un respaldo no probado no es un respaldo.

---

## 11. Seguridad de borde

### Puertos

| Puerto | Exposición |
|---:|---|
| 80 | Público, solo redirección a 443. |
| 443 | Público, CMS/API. |
| 3000 | Solo red interna del proveedor. |
| 5432 | **Nunca** público. Solo red privada/app. |
| 22 | Solo IP administrativa o bastión. |
| 25 | No abrir. Resend no lo necesita. |

### Proxy y rate limiting

`lib/rate-limit.ts` toma la IP del primer valor de `X-Forwarded-For` y, si no
existe, de `X-Real-IP`. Eso es correcto detrás de un balanceador confiable, pero
es peligroso si el origen es accesible directamente y un cliente puede inyectar
la cabecera.

- En infraestructura propia, Caddy/Nginx debe **sobrescribir**
  `X-Forwarded-For` con la IP real, no concatenar valores del cliente.
- Si usas Cloudflare, decide si confías en `CF-Connecting-IP`; el código actual
  no la lee. No expongas el origen directamente.
- En Azure/AWS/GCP, usa el balanceador del proveedor y restringe el acceso
  directo al servicio.

### Cabeceras

Añade en el proxy o en Next.js:

- `Strict-Transport-Security`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Content-Security-Policy` después de probar la app

No actives una CSP estricta sin probar `next/script`, estilos y YouTube embebido.

---

## 12. Comparativa de opciones

| Criterio | Infra propia | Azure | AWS | GCP |
|---|---|---|---|---|
| Complejidad inicial | Media | Media | Alta | Baja-media |
| Operación continua | Alta | Media | Alta | Baja |
| Escalado | Manual | Bueno | Excelente | Excelente |
| Alta disponibilidad | Manual/cara | Buena | Excelente | Buena |
| PostgreSQL administrado | No, salvo servicio externo | Flexible Server | RDS | Cloud SQL |
| Contenedores | Docker Compose | Container Apps/App Service | ECS/App Runner | Cloud Run |
| Secretos | SO/gestor propio | Key Vault | Secrets Manager | Secret Manager |
| CDN/WAF | Caddy/Cloudflare | Front Door | CloudFront/WAF | Cloud Armor/LB |
| Correo actual | Resend | Resend | Resend | Resend |
| Imágenes | PostgreSQL | PostgreSQL | PostgreSQL | PostgreSQL |
| Costo fijo | Bajo | Medio | Medio-alto | Medio |
| Riesgo operativo | Alto si es una sola VM | Medio | Medio | Bajo |
| Recomendación | Control/costo | Entorno Microsoft | Ya tener AWS | Mejor relación simplicidad |

---

## 13. Recomendación para este proyecto

### Si se hace en infraestructura propia

**Escenario recomendado:** dos VM o una VM de aplicación + PostgreSQL
administrado.

- VM de aplicación: 2-4 vCPU, 4-8 GB RAM, 80-160 GB SSD.
- PostgreSQL: 2 vCPU, 4-8 GB RAM, 50-100 GB, TLS, PITR.
- Caddy/Nginx delante.
- Docker Compose.
- Resend para correo.
- Respaldos fuera del servidor.
- Uptime Kuma/Prometheus + alerta.

Si todo va en una sola VM, es aceptable para un piloto, pero no para producción
institucional sin respaldo externo, UPS, monitoreo y plan de recuperación.

### Si se usa nube

- **GCP Cloud Run** es la opción más simple para este stack.
- **Azure Container Apps** es la mejor si la institución ya usa Microsoft.
- **AWS ECS Fargate** es sólida pero añade ALB, NAT, VPC y más operación.

---

## 14. Decisiones que faltan antes de ejecutar

1. Dominio definitivo del panel, API, web y correo.
2. Proveedor/región.
3. ¿Se migra la base actual o se arranca limpio?
4. ¿Se conserva `mlo-enrichment.vercel.app` para APK antiguos?
5. ¿MLO web será público?
6. RPO/RTO y retención de datos.
7. ¿El correo saldrá desde un subdominio nuevo o desde el dominio
   institucional?
8. ¿Quién administra DNS, TLS, base de datos y secretos?
9. ¿Se usará PostgreSQL propio o administrado?
10. ¿Se acepta que las migraciones sean forward-only y el rollback sea por
    respaldo?

---

## 15. Checklist de salida a producción

- [ ] Dominio y DNS definidos.
- [ ] API con hostname estable.
- [ ] Certificados TLS emitidos.
- [ ] PostgreSQL con TLS y respaldos.
- [ ] Rol de aplicación con acceso a tablas y RLS resuelto.
- [ ] Migraciones aplicadas y verificadas.
- [ ] Admin creado con contraseña robusta.
- [ ] Contenido base importado o migrado.
- [ ] CMS desplegado con dos réplicas o una réplica + rollback rápido.
- [ ] `APP_BASE_URL` correcto.
- [ ] `CORS_ALLOWED_ORIGIN` correcto.
- [ ] `MEDIA_SECRET` respaldado.
- [ ] Resend verificado con SPF/DKIM/DMARC.
- [ ] Correos de invitación y recuperación probados.
- [ ] APK/AAB recompilado con la URL estable.
- [ ] Endpoint anterior conservado.
- [ ] Prueba en dispositivo real.
- [ ] Backups automáticos y restauración probada.
- [ ] Alertas de 5xx, CPU, conexiones y espacio.
- [ ] Runbook de rollback escrito.
- [ ] Documento de cambio de dominio ejecutado.

