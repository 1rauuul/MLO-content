# Cambio de dominio web, API y correo

Este documento es el runbook transversal. Aplica sin importar si el CMS termina
en infraestructura propia, Azure, AWS o GCP.

El cambio de dominio no es un solo cambio de DNS. Hay cuatro dominios lógicos
distintos:

| Dominio lógico | Ejemplo | Quién lo usa |
|---|---|---|
| Panel web | `mlo.example.mx` | Maestros, landing de invitación, recuperación, imágenes |
| API | `api.mlo.example.mx` | APK/AAB y MLO web |
| Web MLO | `app.mlo.example.mx` | Demo/soporte web |
| Correo | `notificaciones.example.mx` | Resend, remitente de invitaciones y recuperación |

Además, puede existir un cambio de **dominio de las cuentas de usuario**
(`@dominio-viejo` → `@dominio-nuevo`). Eso es distinto del dominio del remitente
y requiere actualizar datos y comunicar a los usuarios.

---

## 1. Regla más importante: la API es permanente

La app MLO compila `EXPO_PUBLIC_API_URL` dentro del APK/AAB. No hay una
configuración remota que permita cambiar el host después.

Por eso:

1. Define una URL estable:

   ```text
   https://api.mlo.example.mx/api/mlo/v3
   ```

2. No uses el host del proveedor:

   ```text
   ✗ https://mlo-cms-abc123.us-central1.run.app/api/mlo/v3
   ✗ https://mi-alb-123.us-east-1.elb.amazonaws.com/api/mlo/v3
   ✗ https://mlo-enrichment.vercel.app/api/mlo/v3
   ```

3. Detrás de ese dominio, cambia el destino tantas veces como necesites.

Si ya publicaste un APK con `mlo-enrichment.vercel.app`, esos usuarios seguirán
llamando a ese host. No puedes "cambiarles" la URL con DNS porque no controlas
el DNS de `vercel.app`.

### 1.1 Qué hacer con los APK ya instalados

Opciones, de mejor a peor:

1. **Mantener el endpoint anterior** apuntando a la misma base o como proxy al
   backend nuevo, hasta que todos actualicen.
2. **Publicar una actualización** en Play Store/App Store con el dominio nuevo,
   y mantener el endpoint anterior durante una ventana larga (6-12 meses).
3. **Forzar actualización** desde la app o Play Store. Hoy no hay mecanismo de
   actualización forzada implementado.
4. Apagar el endpoint anterior. Esto rompe sincronización, login y recuperación
   en las versiones viejas; el contenido local sigue, pero no se actualiza.

No elijas la opción 4 sin aceptar ese impacto.

### 1.2 No redirigir la API con 301/302

Una redirección HTTP para un `POST /api/mlo/v3/auth/login` puede cambiar el
método a `GET` en algunos clientes y romper la autenticación. Para la API usa:

- el mismo servicio escuchando en el dominio anterior; o
- un **reverse proxy** que preserve método, cuerpo y cabeceras; no un redirect.

Para páginas GET (`/join`, `/invitacion`, `/restablecer`) sí puedes usar un
redirect 301/302 al dominio nuevo.

---

## 2. Qué se incrusta en los releases

`APP_BASE_URL` se usa para:

- enlaces de invitación de maestro (`/invitacion?token=...`);
- enlaces de recuperación de maestro (`/restablecer?token=...`);
- enlaces de invitación de alumno (`/join?token=...`);
- URLs firmadas de imágenes:

  ```text
  https://mlo.example.mx/api/media/<uuid>?sig=<firma>
  ```

La URL firmada se guarda dentro del release publicado. Si cambias
`APP_BASE_URL` y no haces nada más:

- los releases nuevos usarán el dominio nuevo;
- los releases viejos seguirán teniendo el dominio viejo;
- si el dominio viejo desaparece, las imágenes de los releases viejos fallarán
  para clientes que aún no las tengan cacheadas.

### 2.1 Dos soluciones

**A. Mantener el dominio viejo como proxy/redirect.**

- Para `/api/media/**`, proxy o redirect que conserve path y query string.
- Para `/join`, `/invitacion` y `/restablecer`, redirect normal.
- Mantener al menos 90 días, idealmente hasta que no haya clientes viejos.

**B. Republicar todo.**

- Cambiar `APP_BASE_URL`.
- Republicar cada curso y cada grupo para que los releases se regeneren con las
  URLs nuevas.
- Verificar que los clientes sincronicen.

La opción A es más segura porque no depende de que todos sincronicen. La B es
útil como limpieza posterior.

### 2.2 No cambies `MEDIA_SECRET`

La firma es HMAC-SHA256 sobre el UUID de la imagen. No incluye el dominio. Si
conservas el mismo `MEDIA_SECRET`, una URL firmada vieja sigue siendo válida en
el dominio nuevo, siempre que el path y el query se conserven.

Si rotas `MEDIA_SECRET`:

- las URLs ya publicadas dejan de validar;
- las imágenes nuevas se firman con el secreto nuevo;
- necesitas republicar o implementar doble secreto.

No rotes `MEDIA_SECRET` durante el cambio de dominio.

---

## 3. Plan de dominios

### 3.1 Recomendado

```text
mlo.example.mx              Panel + landing + imágenes
api.mlo.example.mx          API estable para APK/AAB
app.mlo.example.mx          Web MLO (opcional)
notificaciones.example.mx   Remitente Resend
```

### 3.2 Simplificado

```text
mlo.example.mx              Panel + API + imágenes
notificaciones.example.mx   Remitente Resend
```

El simplificado funciona, pero mezcla panel y API. La ventaja del subdominio
`api` es que puedes mover el backend sin tocar el panel ni los enlaces de
correo.

### 3.3 Correo institucional

Si el correo institucional vive en `@example.mx`:

- no reemplaces sus registros MX;
- usa `notificaciones.example.mx` para Resend;
- no envíes como `@example.mx` si no controlas su SPF/DKIM/DMARC;
- no intentes "falsificar" el dominio institucional.

Si no tienes un dominio propio y solo puedes usar el institucional, pide al
equipo de correo que cree el subdominio de envío y los registros de Resend.

---

## 4. DNS: secuencia segura

### 4.1 Antes del cambio

1. Inventaría la zona actual:

   ```bash
   dig NS example.mx
   dig MX example.mx
   dig TXT example.mx
   dig TXT _dmarc.example.mx
   ```

2. Baja el TTL de los registros que vas a cambiar a 300 s.
3. Espera al menos el TTL anterior (idealmente 24 h).
4. Confirma quién controla el registrador y la zona.
5. No cambies nameservers y registros de correo al mismo tiempo.

### 4.2 Registros web

```text
mlo.example.mx       A/AAAA  IP_DEL_CMS
api.mlo.example.mx   A/AAAA  IP_DEL_CMS
app.mlo.example.mx   CNAME   HOST_DE_LA_WEB
```

En nubes con balanceador, usa ALIAS/ANAME o el registro que indique el
proveedor. No uses CNAME en el apex si el DNS no lo permite.

### 4.3 TLS

- Infra propia: Caddy/Let's Encrypt.
- Azure: certificado administrado de Container Apps o Key Vault.
- AWS: ACM en la región del ALB.
- GCP: certificado gestionado del LB.

No actives HSTS permanente hasta que todos los subdominios estén en HTTPS.

### 4.4 CAA

Si tienes CAA, debes permitir la CA que emite tus certificados. No pongas CAA
antes de confirmar la CA real; una CAA incorrecta impide emitir TLS.

---

## 5. Correo con Resend

### 5.1 Qué cambia y qué no

| Cambio | ¿Requiere tocar código? | ¿Requiere recompilar MLO? |
|---|---:|---:|
| Cambiar `EMAIL_FROM` | No | No |
| Verificar un dominio nuevo en Resend | No | No |
| Cambiar el dominio de la web/API | No | Sí, si cambia la URL de API |
| Cambiar de Resend a SMTP/SES | Sí | No |
| Cambiar el correo de una cuenta de usuario | No, pero hay que actualizar datos | No |
| Cambiar el dominio de login de maestros | No, pero hay que actualizar datos | No |

### 5.2 Elegir el remitente

Recomendado:

```text
MLO <no-reply@notificaciones.example.mx>
```

No uses una dirección que reciba respuestas si no vas a leerlas. Para soporte,
puedes añadir un `Reply-To` en el futuro, pero el código actual no lo configura.

### 5.3 Verificar el dominio en Resend

1. Entra al panel de Resend.
2. Agrega `notificaciones.example.mx` (o el subdominio exacto que elijas).
3. Copia **exactamente** los registros que muestre el panel:
   - SPF (TXT);
   - DKIM (TXT o CNAME, según el proveedor);
   - MX de retorno/bounce, si lo pide;
   - cualquier TXT de verificación.
4. Publícalos en tu DNS.
5. Espera la propagación.
6. Pulsa verificar en Resend.
7. No inventes valores de DKIM ni reutilices los de otro dominio.

### 5.4 SPF

- Debe existir **un solo** registro SPF por nombre.
- Si ya hay un SPF en el subdominio, fusiónalo; no crees dos TXT `v=spf1`.
- Si el subdominio es nuevo, solo tendrá el SPF de Resend.

Ejemplo orientativo (usa el valor real de Resend):

```text
notificaciones.example.mx.  TXT  "v=spf1 include:amazonses.com ~all"
```

No copies este ejemplo a ciegas: Resend puede usar otro nombre/valor.

### 5.5 DKIM

DKIM es lo que permite que el correo salga autenticado y no caiga en spam. Usa
los registros del panel. No los acortes ni cambies el selector.

### 5.6 DMARC

Empieza en modo observación:

```text
_dmarc.notificaciones.example.mx.  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.mx; adkim=s; aspf=s; pct=100"
```

Después de 2-4 semanas sin problemas:

```text
v=DMARC1; p=quarantine; rua=mailto:dmarc@example.mx; adkim=s; aspf=s; pct=100
```

Finalmente, si todo está alineado:

```text
v=DMARC1; p=reject; rua=mailto:dmarc@example.mx; adkim=s; aspf=s; pct=100
```

No pases a `quarantine`/`reject` el mismo día del cambio.

### 5.7 MX del dominio raíz

No toques:

```text
example.mx. MX ...
```

salvo que estés migrando el correo institucional completo. Resend usa su propio
subdominio de envío/retorno. Cambiar el MX raíz por error puede dejar sin correo
a toda la institución.

### 5.8 Pruebas de entrega

Envía a:

- Gmail personal;
- Outlook/Microsoft 365;
- correo institucional;
- una cuenta con dominio distinto.

Comprueba en las cabeceras:

- `SPF: pass`;
- `DKIM: pass`;
- `DMARC: pass`;
- `From` correcto;
- enlaces con HTTPS y dominio correcto;
- no cae en spam.

Prueba los cuatro correos del sistema:

1. Invitación de maestro.
2. Recuperación de maestro.
3. Invitación de alumno.
4. Recuperación de alumno.

### 5.9 Límites y rebotes

El código:

- crea la invitación aunque el envío falle;
- muestra el enlace para copiar manualmente;
- registra el motivo (`not_configured`, `rejected`, `network`);
- no procesa webhooks de rebote/queja;
- no reintenta automáticamente.

Operación:

- revisa el panel de Resend;
- vigila rebotes y quejas;
- no envíes campañas masivas desde este dominio transaccional;
- no uses el mismo subdominio para marketing y transaccional.

---

## 6. Cambio del dominio de las cuentas

Esto es distinto del remitente. Si los usuarios pasan de
`@dominio-viejo.mx` a `@dominio-nuevo.mx`:

### 6.1 Maestros

La tabla `teachers.email` es el login. Si cambia:

1. Actualiza el correo en la base.
2. Comunica el cambio antes.
3. Verifica que el nuevo buzón existe.
4. Prueba login y recuperación.
5. No ejecutes `seed:admin` con el correo nuevo esperando renombrar al viejo:
   creará/actualizará otro registro.

Ejemplo:

```sql
update teachers
   set email = 'nuevo@dominio-nuevo.mx'
 where email = 'viejo@dominio-viejo.mx';
```

La tabla tiene índice único por email; si el nuevo ya existe, resuelve el
conflicto antes.

### 6.2 Alumnos

`student_accounts.email` se usa para recuperación. El alumno inicia sesión con
su usuario, no con el correo. Si cambia:

1. Actualiza el correo.
2. Verifica que el buzón nuevo recibe.
3. Prueba recuperación.
4. Comunica el cambio.

Puedes usar el endpoint `PUT /students/me/email` o una actualización
administrada, según el flujo que tengas.

### 6.3 Admin

Si el admin cambia de correo:

- actualiza `teachers.email` con SQL o
- crea el nuevo admin y retira/desactiva el anterior.

No dejes dos admins activos sin intención.

---

## 7. Matriz de cambios por escenario

### Escenario A: solo cambia el dominio web

Ejemplo: `mlo.1siete.tech` → `mlo.example.mx`; la API sigue igual.

| Acción | Necesario |
|---|---|
| Cambiar DNS/TLS | Sí |
| Cambiar `APP_BASE_URL` | Sí |
| Cambiar `CORS_ALLOWED_ORIGIN` | Sí, si cambia la web MLO |
| Recompilar MLO | No, si `EXPO_PUBLIC_API_URL` no cambia |
| Republicar contenido | No, pero old media URLs deben resolver |
| Cambiar Resend | No |

Si necesitas que la web MLO vieja y la nueva funcionen al mismo tiempo, el
código actual solo permite **un** `CORS_ALLOWED_ORIGIN`. En ese caso:

- sirve la web vieja bajo el mismo origen que la nueva mediante proxy; o
- modifica `lib/api/cors.ts` para aceptar una lista de orígenes.

### Escenario B: cambia el dominio de la API

Ejemplo: `api.viejo.mx` → `api.nuevo.mx`.

| Acción | Necesario |
|---|---|
| Proxy del dominio viejo al nuevo | Sí, para APK viejos |
| Recompilar y publicar MLO | Sí |
| Cambiar `EXPO_PUBLIC_API_URL` | Sí |
| Cambiar `CORS_ALLOWED_ORIGIN` si cambia la web | Sí |
| Migrar base | No, salvo que también cambie la base |

### Escenario C: solo cambia el correo

Ejemplo: remitente `no-reply@viejo.mx` → `no-reply@notificaciones.nuevo.mx`.

| Acción | Necesario |
|---|---|
| Verificar dominio en Resend | Sí |
| SPF/DKIM/DMARC | Sí |
| Cambiar `EMAIL_FROM` | Sí |
| Recompilar MLO | No |
| Actualizar cuentas de usuario | Solo si también cambia su buzón |

### Escenario D: cambia la base de datos

Ejemplo: Supabase → PostgreSQL propio/cloud.

| Acción | Necesario |
|---|---|
| Migrar datos | Sí |
| Cambiar `DATABASE_URL` | Sí |
| Cambiar TLS/red/rol | Sí |
| Mantener `MEDIA_SECRET` | Sí |
| Recompilar MLO | No |

---

## 8. Secuencia de corte recomendada

### D-14

- Elegir dominios.
- Bajar TTL.
- Inventariar DNS y correo.
- Crear la zona nueva si aplica.
- Confirmar que se conservará el endpoint viejo.

### D-7

- Crear registros web/API.
- Emitir TLS.
- Crear subdominio de Resend.
- Publicar SPF/DKIM/DMARC en modo `p=none`.
- Verificar dominio en Resend.

### D-3

- Desplegar el CMS nuevo en el dominio nuevo.
- Probar panel, API, imágenes, invitaciones y CORS.
- Preparar APK/AAB con la URL estable.
- Probar en dispositivo real.

### D-1

- Enviar correos de prueba.
- Revisar spam y cabeceras.
- Preparar redirect/proxy del dominio viejo.
- Confirmar backups.

### D0

1. Anunciar ventana.
2. Congelar publicaciones si hay migración de datos.
3. Cambiar `APP_BASE_URL`, `EMAIL_FROM`, `CORS_ALLOWED_ORIGIN`.
4. Reiniciar/redesplegar el CMS.
5. Verificar un enlace de invitación nuevo.
6. Verificar una imagen de un release viejo.
7. Publicar APK/AAB nuevo.
8. Mantener el endpoint viejo.
9. Verificar login de maestro y alumno.

### D+1

- Revisar 5xx.
- Revisar correos rebotados.
- Revisar que los enlaces viejos siguen funcionando.
- Revisar que los APK viejos siguen sincronizando.

### D+30

- Pasar DMARC a `quarantine`.
- Revisar reportes.

### D+90 a D+365

- Pasar DMARC a `reject` si todo está alineado.
- Retirar el dominio viejo solo cuando no haya clientes.
- Republicar contenido si quieres limpiar URLs viejas.

---

## 9. Verificación técnica

### 9.1 DNS y TLS

```bash
dig +short A mlo.example.mx
dig +short A api.mlo.example.mx
dig +short TXT notificaciones.example.mx
dig +short TXT _dmarc.notificaciones.example.mx
dig +short MX notificaciones.example.mx

openssl s_client -connect mlo.example.mx:443 -servername mlo.example.mx
```

### 9.2 CMS

```bash
curl -I https://mlo.example.mx/login
curl -I https://mlo.example.mx/join?token=TOKEN
curl -I https://api.mlo.example.mx/api/mlo/v3/courses
```

### 9.3 CORS

```bash
curl -i -X OPTIONS https://api.mlo.example.mx/api/mlo/v3/courses \
  -H 'Origin: https://app.mlo.example.mx' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization,content-type'
```

### 9.4 Imagen firmada

1. Publica una lección con imagen.
2. Copia el `src` del release.
3. Ábrelo en incógnito; debe responder `200`.
4. Quita `?sig=`; debe responder `404`.
5. Repite con la URL vieja del release anterior; debe seguir funcionando
   mientras el dominio viejo esté activo.

### 9.5 Correo

1. Envía una invitación de maestro a Gmail.
2. Abre "Mostrar original".
3. Verifica SPF/DKIM/DMARC.
4. Revisa que el enlace abra el dominio nuevo.
5. Repite con Outlook.

---

## 10. Rollback

Durante al menos dos semanas, conserva:

- DNS viejo;
- TLS viejo;
- `APP_BASE_URL` anterior anotado;
- `EMAIL_FROM` anterior;
- imagen anterior del CMS;
- base anterior o backup;
- `MEDIA_SECRET` idéntico;
- Resend con el dominio anterior aún verificado.

Si falla el dominio nuevo:

1. Vuelve `APP_BASE_URL` y `EMAIL_FROM` a los valores anteriores.
2. Reinicia el CMS.
3. Vuelve a publicar el APK anterior si es necesario.
4. No borres los registros DNS nuevos de inmediato.
5. No cambies `MEDIA_SECRET`.

Si el problema es solo DMARC, vuelve a `p=none`; no borres DKIM/SPF.

---

## 11. Checklist

- [ ] Dominio de panel decidido.
- [ ] Dominio de API decidido y congelado.
- [ ] Dominio de web decidido.
- [ ] Subdominio de correo decidido.
- [ ] TTL bajado antes del corte.
- [ ] TLS nuevo emitido.
- [ ] Resend verificado.
- [ ] SPF único y correcto.
- [ ] DKIM publicado.
- [ ] DMARC en `p=none`.
- [ ] `EMAIL_FROM` actualizado.
- [ ] `APP_BASE_URL` actualizado.
- [ ] `CORS_ALLOWED_ORIGIN` actualizado.
- [ ] `MEDIA_SECRET` conservado.
- [ ] Enlaces de invitación nuevos correctos.
- [ ] Imágenes nuevas correctas.
- [ ] Imágenes viejas siguen resolviendo.
- [ ] APK/AAB nuevo compilado.
- [ ] Endpoint viejo como proxy, no redirect.
- [ ] Login de maestro verificado.
- [ ] Login/recuperación de alumno verificado.
- [ ] Correos Gmail/Outlook verificados.
- [ ] Monitoreo activo.
- [ ] Plan de rollback anotado.

