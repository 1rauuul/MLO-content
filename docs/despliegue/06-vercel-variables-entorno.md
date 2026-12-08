# Guía: variables de entorno en un proyecto Vercel nuevo

El proyecto ya está desplegado en Vercel, pero sin variables de entorno. El build
pasa porque `lib/db.ts` crea la conexión de forma perezosa; el problema aparece en
runtime: todo lo que toca base de datos, imágenes o correo falla con errores como
`Falta DATABASE_URL`, `Falta MEDIA_SECRET` o `Falta APP_BASE_URL`.

Los valores de esta guía se crean **desde cero**. Si la base de datos ya tiene
contenido publicado por otro despliegue, lee antes la advertencia de
[`MEDIA_SECRET`](#33-media_secret).

> Las variables se agregan al proyecto en Vercel y **el despliegue actual no las
> toma**: hay que hacer un despliegue nuevo (paso 5).

## 1. Resumen

| Variable | ¿Obligatoria? | De dónde sale | Si falta |
|---|---|---|---|
| `DATABASE_URL` | Sí | Supabase → Connection string (pooler 6543) | Todo lo que use la base responde 500 |
| `APP_BASE_URL` | Sí en producción | Dominio de producción del proyecto | No se pueden publicar imágenes ni armar enlaces de invitación/recuperación |
| `MEDIA_SECRET` | Sí | Se genera (paso 3.3) | `/api/media` y la publicación de imágenes fallan |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Recomendada | Se genera (paso 3.4) | Las Server Actions pueden fallar entre builds o instancias |
| `EMAIL_PROVIDER_API_KEY` | Para correo | Resend → API Keys | La invitación se crea igual, pero no se envía; recuperación sin correo |
| `EMAIL_FROM` | Para correo | Remitente de un dominio verificado en Resend | Igual que la anterior |
| `CORS_ALLOWED_ORIGIN` | Solo web cruzada | Origen exacto de Expo web / panel | El navegador bloquea las llamadas a la API |
| `MLO_ACCESS_CONTROL` | Opcional | `on` o sin valor | El curso base no exige autorización (modo piloto) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | No van en Vercel | Se definen en local para `seed:admin` | Solo afecta al bootstrap del primer administrador |

`NODE_ENV` y `PORT` los pone Vercel; no los configures. `DATABASE_URL_DIRECT` y
`MLO_LOCAL_URL` tampoco se usan en producción.

## 2. Antes de empezar

Ten a mano:

- La contraseña de la base (o acceso al dashboard de Supabase).
- Acceso al dashboard de Vercel del proyecto nuevo.
- Acceso a Resend y al DNS del dominio, si habrá correo.
- El dominio de producción: `https://<proyecto>.vercel.app` o el dominio propio.

Guarda cada valor en un gestor de contraseñas. En Vercel marca como **Sensitive**
las credenciales: una vez guardadas no se pueden volver a leer.

## 3. Crear cada valor

### 3.1 `DATABASE_URL`

1. Supabase → proyecto → **Project Settings → Database → Connection string**.
2. Elige **Transaction pooler** (puerto `6543`). Es el modo que espera el código:
   `lib/db.ts` usa `prepare: false`.
3. Copia la cadena y reemplaza `[YOUR-PASSWORD]` por la contraseña real:

   ```text
   postgresql://postgres.<project-ref>:<password>@aws-1-<region>.pooler.supabase.com:6543/postgres
   ```

4. Si la contraseña tiene caracteres especiales (`@`, `:`, `/`, `#`, `%`),
   codifícalos. En PowerShell:

   ```powershell
   node -e "console.log(encodeURIComponent('TU_CONTRASEÑA'))"
   ```

5. Verifica que el usuario sea el dueño de las tablas (en Supabase, el usuario
   `postgres.<project-ref>` lo es). Las tablas tienen RLS activado sin políticas, así
   que un rol sin ownership ni `BYPASSRLS` vería cero filas.

No uses la conexión directa (puerto `5432`) en el runtime de Vercel: cada instancia
abriría conexiones que el plan de Supabase puede no soportar. La directa sirve solo
para migrar desde tu máquina.

### 3.2 `APP_BASE_URL`

1. Vercel → proyecto → **Settings → Domains** (o la URL del despliegue de
   producción).
2. Copia el dominio canónico, con `https://` y **sin barra final**:

   ```text
   https://<proyecto>.vercel.app
   ```

3. Se usa para firmar las URLs de las imágenes y para armar los enlaces de
   invitación y recuperación. Si después agregas un dominio propio, actualiza esta
   variable, redespliega y republica el contenido para que las imágenes nuevas usen
   el dominio nuevo.

### 3.3 `MEDIA_SECRET`

Genera una cadena aleatoria larga (32 bytes):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Cópiala al gestor de contraseñas y a Vercel. No la cambies sin plan: es la clave HMAC
de las URLs de `/api/media`.

**Advertencia si la base ya tiene contenido publicado por otro despliegue.** Los
releases guardan la URL absoluta y firmada de cada imagen
(`https://dominio/api/media/<id>?sig=...`). Con un `MEDIA_SECRET` nuevo esas firmas
dejan de validar y las imágenes dan `404`. Dos salidas:

- Si puedes recuperar el `MEDIA_SECRET` del despliegue anterior, úsalo y no hay que
  hacer nada más.
- Si lo tomas como nuevo, **republica** cada curso y cada grupo desde el panel
  (guardar el curso y "Publicar grupo") para que se regeneren las URLs firmadas.

Si la base está vacía o el contenido se va a volver a importar, no hay problema.

### 3.4 `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`

Genera una clave estable (32 bytes en base64) y no la cambies entre despliegues:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Alternativa con OpenSSL (Git Bash): `openssl rand -base64 32`.

Sirve para que las Server Actions del panel (login, guardados, invitaciones) usen la
misma clave en todos los builds e instancias.

### 3.5 `EMAIL_PROVIDER_API_KEY` y `EMAIL_FROM`

Sin estas dos variables la aplicación sigue funcionando: las invitaciones de alumno
se crean y el panel muestra el enlace para compartirlo a mano, pero no se envía
correo y la recuperación de contraseña por correo no llega.

1. Resend → **Domains → Add Domain**. Usa un subdominio, por ejemplo
   `mail.midominio.com`, para no tocar el correo principal.
2. Agrega los registros DNS que indique Resend (SPF, DKIM y, si aplica, DMARC) y
   espera a que el dominio quede **Verified**.
3. Resend → **API Keys → Create API Key**, permiso **Sending access**. Copia el
   valor `re_...` (solo se muestra una vez).
4. `EMAIL_FROM` debe usar ese dominio verificado, con este formato:

   ```text
   MLO <no-responder@mail.midominio.com>
   ```

   Escríbelo **sin comillas** en Vercel. No hay remitente por defecto: si falta o el
   dominio no está verificado, el envío falla.

### 3.6 `CORS_ALLOWED_ORIGIN` (opcional)

Solo si Expo web o el panel correrán en otro origen. Es **un único origen exacto**,
sin ruta y sin barra final:

```text
https://app.midominio.com
```

Si no se configura: desarrollo permite `*` y producción no envía cabeceras CORS. La
app nativa no necesita esta variable.

### 3.7 `MLO_ACCESS_CONTROL` (opcional)

Déjala sin valor para el modo piloto. Solo si el curso base también debe exigir
`course_access`, escribe exactamente:

```text
on
```

Cualquier otro valor se interpreta como apagado.

### 3.8 `ADMIN_*` (no van en Vercel)

Se usan solo en tu máquina para crear el primer administrador. Si la base ya tiene
administrador, **no ejecutes este paso**: `seed:admin` hace upsert y reescribe la
contraseña del admin existente.

En `.env.local` (ignorado por git):

```dotenv
ADMIN_NAME=Administrador
ADMIN_EMAIL=admin@midominio.com
ADMIN_PASSWORD="UnaClaveLarga1!"
```

Requisitos de la contraseña: 8–128 caracteres, mayúscula, minúscula, número y
símbolo. Después del seed, borra `ADMIN_PASSWORD` del archivo y no lo pongas en
Vercel.

## 4. Dar de alta las variables en Vercel

### Opción A: dashboard

1. Vercel → proyecto → **Settings → Environment Variables → Add New**.
2. Nombre exacto (mayúsculas y guiones bajos), valor y ambiente **Production**.
3. Marca **Sensitive** para `DATABASE_URL`, `MEDIA_SECRET`,
   `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` y `EMAIL_PROVIDER_API_KEY`.
4. Repite por variable. No dejes valores vacíos: "definida pero vacía" no es lo mismo
   que "ausente" para el código.

### Opción B: CLI

```powershell
npm i -g vercel
vercel login
vercel link          # elige el proyecto nuevo
vercel env add DATABASE_URL production
vercel env add APP_BASE_URL production
vercel env add MEDIA_SECRET production
vercel env add NEXT_SERVER_ACTIONS_ENCRYPTION_KEY production
vercel env add EMAIL_PROVIDER_API_KEY production
vercel env add EMAIL_FROM production
vercel env ls
```

Cada `env add` pide el valor; pégalo y pulsa Enter. También puedes limitar a
**Preview** las variables que quieras, pero si Preview apunta a la misma base,
cualquier preview escribirá en datos reales.

### Opción C: importar un `.env`

En la página de Environment Variables, Vercel permite **Import .env**. Crea un
archivo local `.env.production.local` (la regla `.env*` del repo lo ignora) con
`CLAVE=valor` por línea, pégalo en el importador y confirma el ambiente
**Production**. Revisa después que cada variable quedó en la lista.

## 5. Redesplegar

Las variables nuevas no afectan al despliegue ya publicado. Después de cargarlas:

- Dashboard → **Deployments** → despliegue más reciente → `⋯` → **Redeploy**, o
- CLI: `vercel --prod`.

Un rollback a un despliegue anterior tampoco trae las variables nuevas: vuelve a
desplegar.

## 6. Verificar

En PowerShell usa `curl.exe` (no `curl`, que es un alias de `Invoke-WebRequest`):

```powershell
curl.exe -I https://<dominio>/login
curl.exe https://<dominio>/api/mlo/v3/courses
curl.exe -I https://<dominio>/api/media/00000000-0000-0000-0000-000000000000
```

Esperado:

- `/login` → `200`.
- `/api/mlo/v3/courses` sin identidad → `400` de validación, no `500`.
- UUID de media inexistente → `404`, no `500`.

Después, prueba funcional:

1. Login de administrador.
2. Invitar a un maestro y recibir el correo (o ver el enlace en el panel si no hay
   Resend).
3. Crear y publicar un curso.
4. Comprobar que una imagen publicada carga.
5. Crear y publicar un grupo.

Si algo responde `500`, revisa **Vercel → Deployments → Functions → Logs**: los
mensajes `Falta DATABASE_URL`, `Falta MEDIA_SECRET` y `Falta APP_BASE_URL` dicen
exactamente qué variable falta o en qué ambiente no quedó.

## 7. Si la base es nueva: migraciones, admin y contenido

Estos comandos corren desde tu máquina con acceso a la base, no en Vercel.

```powershell
npm ci

# .env.local con DATABASE_URL (puede ser la conexión directa 5432 para migrar)
npm run db:migrate -- --status
npm run db:migrate

# Solo en instalación nueva:
npm run seed:admin
npm run import:base
```

`import:base` reimporta el fixture; no lo ejecutes sobre una base con contenido real
sin probarlo antes. Si la base ya estaba en uso, normalmente `--status` dirá que no
hay migraciones pendientes y no hay nada más que hacer.

## 8. Checklist

- [ ] `DATABASE_URL` en Production (pooler `6543`).
- [ ] `APP_BASE_URL` con el dominio definitivo y sin barra final.
- [ ] `MEDIA_SECRET` generado y guardado en el gestor de contraseñas.
- [ ] `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` generada y fija.
- [ ] `EMAIL_PROVIDER_API_KEY` y `EMAIL_FROM` con dominio verificado.
- [ ] `CORS_ALLOWED_ORIGIN` solo si hay web cruzada.
- [ ] `ADMIN_*` fuera de Vercel y borrados de `.env.local` tras el seed.
- [ ] Redespliegue hecho después de cargar todo.
- [ ] Smoke tests en verde y login de administrador correcto.
- [ ] Contenido republicado si el `MEDIA_SECRET` es nuevo y había imágenes publicadas.

## 9. Errores típicos

| Síntoma | Causa probable |
|---|---|
| `500` con `Falta DATABASE_URL` | Variable ausente, en otro ambiente, o no se redesplegó |
| `500` con `Falta MEDIA_SECRET` | Falta la variable o se agregó solo a Preview |
| `500` con `Falta APP_BASE_URL` | Falta en Production (en desarrollo hay fallback a localhost) |
| Imágenes `404` con URLs viejas | Cambió `MEDIA_SECRET`; republica el contenido |
| Imágenes con el dominio viejo | Los releases guardan URL absoluta; republica o conserva el dominio anterior |
| CORS bloqueado | `CORS_ALLOWED_ORIGIN` no coincide exactamente con el origen del navegador |
| Base responde 0 filas | El rol de conexión no es dueño de las tablas ni tiene `BYPASSRLS` |
| Error de conexión a la base | Se usó `5432`, la contraseña no está URL-encoded o el proyecto está pausado |
| No llega correo | API key inválida, dominio sin verificar o `EMAIL_FROM` con comillas |
| Vercel pide login a la app | Deployment Protection activo; desactívalo en Production |
