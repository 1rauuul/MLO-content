# Despliegue en infraestructura propia

**Alcance:** servidor o servidores propios, centro de datos institucional, VPS
o servidor dedicado. No se recomienda una PC doméstica con Internet residencial
para producción.

**Arquitectura recomendada:** una VM de aplicación + PostgreSQL en una VM
separada o servicio administrado. Para el piloto se puede empezar con una sola
VM, pero el respaldo debe estar fuera de ella.

---

## 1. Arquitectura

### 1.1 Opción A: una sola VM (piloto)

```text
Internet
   │ 80/443
   ▼
Caddy (TLS)
   │ red Docker interna
   ▼
CMS Next.js :3000
   │ red Docker interna, TLS
   ▼
PostgreSQL 17

Respaldos ──► almacenamiento externo
```

**Ventajas:** simple, barato, fácil de mover.

**Riesgos:** un solo punto de falla; si la VM se cae, se cae todo; si el disco
falla, se pierde la base y las imágenes.

**Uso aceptable:** piloto, pruebas, pocos usuarios, con respaldos fuera de la VM
y una ventana de recuperación tolerada.

### 1.2 Opción B: dos VM (recomendada)

```text
Internet
   │ 443
   ▼
VM app: Caddy + CMS
   │ red privada, TLS
   ▼
VM db: PostgreSQL

Respaldos ──► NAS/objeto externo
Monitoreo ──► Uptime Kuma/Prometheus
```

**Ventajas:** se puede reiniciar/actualizar la app sin tumbar la base; se pueden
tomar snapshots independientes; mejor aislamiento.

### 1.3 Opción C: alta disponibilidad

- 2 balanceadores o IP flotante.
- 2 réplicas de la app.
- PostgreSQL con streaming replication/Patroni o un PostgreSQL administrado.
- Almacenamiento compartido para respaldos.
- Monitoreo y alertas.

Para este proyecto no es necesaria al inicio. Añade complejidad operativa y no
resuelve el problema principal si no hay respaldos probados.

---

## 2. Dimensionamiento inicial

| Recurso | Piloto | Producción pequeña/mediana |
|---|---|---|
| App | 2 vCPU, 2 GB | 4 vCPU, 4-8 GB |
| PostgreSQL | 2 vCPU, 4 GB | 4 vCPU, 8 GB |
| Disco app | 40 GB SSD | 80-160 GB SSD |
| Disco DB | 50 GB SSD | 100-250 GB SSD |
| Réplicas CMS | 1 | 2 |
| Conexiones DB | 10-20 | 25-50 |

La base contiene el contenido, las cuentas y las imágenes. Un curso con muchas
imágenes puede crecer más de lo esperado. Mide `pg_database_size('mlo')` y
`pg_total_relation_size('media')` desde el primer día.

---

## 3. Prerrequisitos

### 3.1 Infraestructura

- Ubuntu Server 24.04 LTS o Debian 12.
- IP pública fija o estable.
- Acceso SSH por llave, no por contraseña.
- Acceso fuera de banda o consola del proveedor.
- UPS si es servidor físico.
- Reloj sincronizado con NTP.
- Puerto 80 y 443 abiertos.
- Salida a Internet por 443 para Resend y para descargar imágenes de
  contenedores.
- Puerto 5432 cerrado al exterior.

### 3.2 DNS

Ejemplo:

```text
mlo.example.mx          A/AAAA  IP_DE_LA_VM
api.mlo.example.mx      A/AAAA  IP_DE_LA_VM
app.mlo.example.mx      A/AAAA  IP_DE_LA_VM (opcional, web)
notificaciones.example.mx       registros de Resend
```

`api.mlo.example.mx` puede apuntar al mismo Caddy y al mismo contenedor que
`mlo.example.mx`. El CMS no necesita dos procesos.

### 3.3 Correo

La opción más segura es **Resend** con un subdominio dedicado. No instales un
servidor SMTP en la misma VM: los puertos 25 suelen estar bloqueados, la
reputación es difícil de mantener y el código actual no habla SMTP.

---

## 4. Preparación del sistema operativo

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg git ufw fail2ban unzip

# Docker oficial
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```

Cierra sesión y vuelve a entrar para aplicar el grupo `docker`.

Firewall:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Si el SSH no está en el puerto 22, ajusta antes de activar `ufw`.

---

## 5. Estructura de directorios

```text
/srv/mlo/
├── app/                    # despliegue de la imagen CMS
├── compose/
│   └── docker-compose.yml
├── caddy/
│   └── Caddyfile
├── certs/
│   ├── server.crt
│   └── server.key
├── postgres/
│   ├── pg_hba.conf
│   └── postgresql.conf
├── backups/
└── .env.production
```

Permisos:

```bash
sudo install -d -m 0750 /srv/mlo
sudo chown -R "$USER":"$USER" /srv/mlo
chmod 600 /srv/mlo/.env.production
chmod 600 /srv/mlo/certs/server.key
```

---

## 6. PostgreSQL con TLS

### 6.1 Generar certificado

Para la primera versión se puede usar un certificado autofirmado. El cliente
actual (`ssl: "require"`) no valida la CA, así que funcionará. Para una
operación endurecida, cambia el código a `verify-full` y usa una CA propia.

```bash
cd /srv/mlo/certs

openssl req -x509 -newkey rsa:4096 -nodes -days 3650 \
  -keyout server.key \
  -out server.crt \
  -subj "/CN=db" \
  -addext "subjectAltName=DNS:db,DNS:localhost,IP:127.0.0.1"

chmod 600 server.key
chmod 644 server.crt
```

En la imagen oficial de PostgreSQL, el usuario del proceso suele ser UID 999.
Ajusta el propietario si tu imagen usa otro:

```bash
sudo chown 999:999 /srv/mlo/certs/server.key /srv/mlo/certs/server.crt
```

### 6.2 Configurar PostgreSQL

`postgresql.conf`:

```conf
listen_addresses = '*'
ssl = on
ssl_cert_file = '/etc/postgresql/server.crt'
ssl_key_file = '/etc/postgresql/server.key'
password_encryption = scram-sha-256
max_connections = 100
shared_buffers = 1GB
effective_cache_size = 3GB
work_mem = 16MB
maintenance_work_mem = 256MB
```

`pg_hba.conf`:

```conf
local   all             all                                     peer
hostssl all             all             0.0.0.0/0               scram-sha-256
hostssl all             all             ::/0                    scram-sha-256
```

No dejes una línea `host all all 0.0.0.0/0 trust`. No expongas el puerto 5432
fuera de la red privada.

### 6.3 Crear base y roles

Dentro del contenedor o con `psql`:

```sql
create role mlo_owner login password 'CAMBIA_ESTO';
create database mlo owner mlo_owner;

\c mlo

-- Si vas a separar runtime de migrador:
create role mlo_app login password 'CAMBIA_ESTO_TAMBIEN';
grant connect on database mlo to mlo_app;
grant usage on schema public to mlo_app;

-- Las tablas aún no existen; después de migrar:
-- grant select, insert, update, delete on all tables in schema public to mlo_app;
-- alter default privileges for role mlo_owner in schema public
--   grant select, insert, update, delete on tables to mlo_app;
-- alter role mlo_app bypassrls;
```

Recuerda la decisión de RLS de la sección 6 del documento índice. Si usas
`mlo_app` sin `BYPASSRLS` y sin políticas, la app verá cero filas.

### 6.4 Probar TLS

```bash
psql "host=db port=5432 dbname=mlo user=mlo_owner sslmode=require" -c 'select 1'
```

Si falla, revisa:

- el certificado y la llave son legibles por el usuario de PostgreSQL;
- `ssl = on`;
- `pg_hba.conf` tiene `hostssl`;
- el cliente está usando TLS.

---

## 7. Imagen del CMS

El repositorio no trae Dockerfile. Para la primera puesta en producción, una
imagen completa (sin `output: "standalone"`) es suficiente y evita tocar el
código.

### 7.1 Dockerfile de referencia

```dockerfile
# syntax=docker/dockerfile:1.7
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
ENV NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN groupadd -r nextjs && useradd -r -g nextjs nextjs

COPY --from=builder --chown=nextjs:nextjs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nextjs /app/package-lock.json ./package-lock.json
COPY --from=builder --chown=nextjs:nextjs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nextjs /app/.next ./.next
COPY --from=builder --chown=nextjs:nextjs /app/public ./public
COPY --from=builder --chown=nextjs:nextjs /app/next.config.ts ./next.config.ts

USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]
```

Para ejecutar migraciones dentro de un contenedor, esa imagen debe incluir
además `scripts/`, `supabase/migrations/`, `tsx` y las dependencias de
desarrollo. Si quieres una imagen de runtime mínima, crea un target separado
`migrator` o ejecuta las migraciones desde CI con acceso a la red privada.

### 7.2 Construcción

```bash
cd /srv/mlo/app

# Genera esta clave UNA VEZ y guárdala en el gestor de secretos.
# No la regeneres en cada build si habrá despliegues solapados.
# openssl rand -base64 32 > /srv/mlo/secrets/next-server-actions-key.txt
KEY="$(cat /srv/mlo/secrets/next-server-actions-key.txt)"

docker build \
  --build-arg NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$KEY" \
  -t mlo-cms:2026-12-02 .
```

Guarda la clave de Server Actions usada en el build. Si haces un rolling deploy
con builds distintos y no la mantienes, los Server Actions de páginas antiguas
pueden fallar contra instancias nuevas.

---

## 8. Docker Compose de referencia

```yaml
name: mlo

services:
  db:
    image: postgres:17-bookworm
    restart: unless-stopped
    environment:
      POSTGRES_DB: mlo
      POSTGRES_USER: mlo_owner
      POSTGRES_PASSWORD_FILE: /run/secrets/postgres_owner_password
      POSTGRES_INITDB_ARGS: "--auth-host=scram-sha-256"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - /srv/mlo/certs/server.crt:/etc/postgresql/server.crt:ro
      - /srv/mlo/certs/server.key:/etc/postgresql/server.key:ro
      - /srv/mlo/postgres/pg_hba.conf:/etc/postgresql/pg_hba.conf:ro
      - /srv/mlo/postgres/postgresql.conf:/etc/postgresql/postgresql.conf:ro
    command: >
      postgres
      -c config_file=/etc/postgresql/postgresql.conf
      -c hba_file=/etc/postgresql/pg_hba.conf
    secrets:
      - postgres_owner_password
    networks:
      - internal

  cms:
    image: mlo-cms:2026-12-02
    restart: unless-stopped
    env_file:
      - /srv/mlo/.env.production
    depends_on:
      - db
    networks:
      - internal
      - edge

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - /srv/mlo/caddy/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    networks:
      - edge

networks:
  internal:
    internal: true
  edge:

volumes:
  pgdata:
  caddy_data:
  caddy_config:

secrets:
  postgres_owner_password:
    file: /srv/mlo/secrets/postgres_owner_password.txt
```

`internal: true` evita que la base tenga salida a Internet. El CMS está en
`internal` y `edge`; Caddy solo en `edge`.

Si el CMS debe enviar correo a Resend, necesita salida a Internet. La red
`edge` lo permite. No hace falta abrir puertos de entrada al CMS.

---

## 9. Caddy

`/srv/mlo/caddy/Caddyfile`:

```caddy
mlo.example.mx, api.mlo.example.mx {
  encode zstd gzip

  request_body {
    max_size 8MB
  }

  reverse_proxy cms:3000 {
    header_up X-Real-IP {remote_host}
    header_up X-Forwarded-For {remote_host}
    header_up X-Forwarded-Proto {scheme}
    flush_interval -1
  }

  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "strict-origin-when-cross-origin"
    -Server
  }
}
```

Si pones Cloudflare delante, no uses `{remote_host}` a ciegas: Caddy verá la IP
de Cloudflare. Configura `trusted_proxies` y conserva la cadena correcta, o
usa un módulo que lea `CF-Connecting-IP`. Si no, el rate limit por IP puede
contar a todos los usuarios como una sola IP.

No añadas una regla de caché para `/api/media/**` que ignore el query string.
La firma va en `?sig=`, y una caché mal configurada podría servir una respuesta
firmada a una ruta sin firma.

---

## 10. Variables de producción

`/srv/mlo/.env.production` con permisos `600`:

```dotenv
NODE_ENV=production
PORT=3000

DATABASE_URL=postgres://mlo_app:CLAVE@db:5432/mlo

APP_BASE_URL=https://mlo.example.mx
CORS_ALLOWED_ORIGIN=https://app.mlo.example.mx

EMAIL_PROVIDER_API_KEY=re_...
EMAIL_FROM=MLO <no-reply@notificaciones.example.mx>

MEDIA_SECRET=CADENA_ALEATORIA_LARGA

# No definir en producción:
# MLO_LOCAL_URL=

# Solo bootstrap, no dejar permanentemente:
# ADMIN_NAME=
# ADMIN_EMAIL=
# ADMIN_PASSWORD=
```

Genera `MEDIA_SECRET` con:

```bash
openssl rand -base64 48
```

No cambies `MEDIA_SECRET` durante la migración. Si lo pierdes, las URLs firmadas
de los releases existentes dejarán de validar. Guárdalo en el gestor de
secretos y en un respaldo separado.

---

## 11. Migraciones y bootstrap

### 11.1 Aplicar migraciones

Con `DATABASE_URL` apuntando a la conexión directa:

```bash
cd /srv/mlo/app
export DATABASE_URL='postgres://mlo_owner:CLAVE@db:5432/mlo'

npm run db:migrate -- --status
npm run db:migrate
```

Si usas una base existente que ya tenía el esquema aplicado a mano, sigue las
instrucciones de `README.md` del CMS:

```bash
npm run db:migrate -- --baseline 20261125000005_recovery_delivery.sql
npm run db:migrate
```

No ejecutes `--baseline` en una base nueva.

### 11.2 Crear admin

```bash
export ADMIN_NAME='Administrador'
export ADMIN_EMAIL='admin@example.mx'
export ADMIN_PASSWORD='...'
npm run seed:admin
```

El seed hace `upsert` por email y vuelve a poner la contraseña. No lo dejes en
un cron ni en el arranque del contenedor.

### 11.3 Importar contenido base

Solo en una instalación nueva o cuando decidas regenerar el contenido base:

```bash
npm run import:base
```

Si migras una base existente, no importes el fixture encima de datos reales sin
entender la idempotencia. Hazlo primero en staging.

### 11.4 Si separas `mlo_app` de `mlo_owner`

Después de migrar:

```sql
\c mlo
grant select, insert, update, delete on all tables in schema public to mlo_app;
grant usage, select on all sequences in schema public to mlo_app;
alter default privileges for role mlo_owner in schema public
  grant select, insert, update, delete on tables to mlo_app;
alter default privileges for role mlo_owner in schema public
  grant usage, select on sequences to mlo_app;
alter role mlo_app bypassrls;
```

Sin `bypassrls` o sin ser dueño de las tablas, RLS bloquea las lecturas.

---

## 12. Arranque y verificación

```bash
cd /srv/mlo/compose
docker compose up -d
docker compose ps
docker compose logs -f cms
```

Verifica:

```bash
curl -I https://mlo.example.mx/login
curl -I https://api.mlo.example.mx/api/mlo/v3/courses
curl -I https://mlo.example.mx/api/media/00000000-0000-0000-0000-000000000000
```

El último debe dar `404`, no un error 500.

Prueba TLS:

```bash
openssl s_client -connect mlo.example.mx:443 -servername mlo.example.mx
```

Prueba CORS:

```bash
curl -i -X OPTIONS https://api.mlo.example.mx/api/mlo/v3/courses \
  -H 'Origin: https://app.mlo.example.mx' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization,content-type'
```

Debe devolver `204` y `Access-Control-Allow-Origin` exacto.

---

## 13. Respaldos

### 13.1 Respaldo lógico diario

```bash
#!/usr/bin/env bash
set -euo pipefail

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="/srv/mlo/backups/mlo-${STAMP}.dump"

docker compose -f /srv/mlo/compose/docker-compose.yml \
  exec -T db pg_dump -U mlo_owner -d mlo -Fc > "$OUT"

gzip -9 "$OUT"
find /srv/mlo/backups -type f -name 'mlo-*.dump.gz' -mtime +30 -delete
```

Programa el script con `systemd` timer o `cron`. Luego copia el archivo fuera
del servidor con `restic`, `rclone` o `scp`.

### 13.2 PITR

Para RPO bajo, configura `archive_mode`, `archive_command` y `pgBackRest` o
`wal-g`. Un `pg_dump` diario no da PITR.

### 13.3 Prueba de restauración

Cada trimestre:

1. Crea una base temporal.
2. Restaura el último dump.
3. Arranca una instancia de staging del CMS apuntando a esa base.
4. Comprueba login, cursos, imágenes y progreso.
5. Documenta el tiempo real de recuperación.

---

## 14. Monitoreo y operación

Mínimo:

- Uptime Kuma o monitor externo para `/login` y `/api/mlo/v3/courses`.
- Alertas de espacio en disco.
- Alertas de conexiones PostgreSQL.
- Alertas de errores 5xx en Caddy/CMS.
- Alertas de respaldo fallido.
- Panel de Resend revisado semanalmente.

Comandos útiles:

```bash
docker compose logs --since=1h cms
docker stats
docker compose exec db psql -U mlo_owner -d mlo -c '\dt'
docker compose exec db psql -U mlo_owner -d mlo -c 'select pg_size_pretty(pg_database_size(current_database()));'
docker compose exec db psql -U mlo_owner -d mlo -c 'select count(*) from media;'
```

---

## 15. Actualizaciones

Procedimiento recomendado:

1. Etiquetar la imagen actual.
2. Construir la nueva imagen.
3. Ejecutar migraciones en un job/ventana.
4. Hacer `docker compose up -d cms`.
5. Verificar.
6. Si falla, volver a la etiqueta anterior.

Como las migraciones son forward-only, una imagen anterior puede no ser
compatible con un esquema más nuevo. Antes de migrar, prueba la compatibilidad
de la versión anterior con el esquema nuevo. Si no hay compatibilidad, el
rollback real es restaurar la base.

---

## 16. App MLO en infraestructura propia

### 16.1 Build

```bash
cd D:\devvv\MLO\MLO-Ingenieria-software

# Actualiza eas.json para apuntar al dominio estable
npx tsc --noEmit
npm test
npm run lint
npx eas-cli build --platform android --profile preview
```

No hace falta desplegar un servidor para la app nativa. El "servidor" es el CMS.

### 16.2 APK/AAB

- `preview` produce APK para pruebas internas.
- `production` produce AAB para Google Play.
- Guarda el keystore y las credenciales de EAS.
- Incrementa `android.versionCode` en cada publicación.

### 16.3 iOS

Antes de intentar un build de iOS, añade en `app.json`:

```json
"ios": {
  "bundleIdentifier": "com.mlo.ingenieriasoftware",
  "icon": "./assets/images/icon.png"
}
```

Necesitas cuenta de Apple Developer y, si compilas localmente, macOS + Xcode.
EAS puede hacer el build en la nube.

### 16.4 Web MLO

```bash
npm run demo:web
```

El resultado está en `dist/`. Puedes servirlo con Caddy:

```caddy
app.mlo.example.mx {
  root * /srv/mlo/web
  try_files {path} /index.html
  file_server
}
```

Debe configurarse `CORS_ALLOWED_ORIGIN=https://app.mlo.example.mx` en el CMS.
La web MLO guarda el token en memoria; no es el canal principal de producción.

---

## 17. Correo en infraestructura propia

No abras el puerto 25 ni instales Postfix para las invitaciones. Usa Resend:

1. Crea cuenta/proyecto.
2. Agrega `notificaciones.example.mx`.
3. Copia los registros SPF, DKIM y MX que muestre el panel.
4. No toques los MX del dominio raíz si el correo institucional sigue ahí.
5. Verifica el dominio.
6. Configura `EMAIL_FROM=MLO <no-reply@notificaciones.example.mx>`.
7. Reinicia el CMS.
8. Envía una invitación de prueba a Gmail y Outlook.
9. Revisa las cabeceras: SPF, DKIM y DMARC deben pasar.

Si la institución exige SMTP propio, el código actual no lo soporta. Hay que
implementar un adaptador SMTP y cambiar `lib/email.ts`, además de abrir salida
al relay. Eso no es parte de este despliegue.

---

## 18. Corte desde Vercel/Supabase

Si hoy la app publicada apunta a `mlo-enrichment.vercel.app` y quieres mover el
backend:

1. No apagues Vercel el día del corte.
2. Migra la base y verifica.
3. Despliega el CMS nuevo.
4. Configura el nuevo dominio.
5. Publica un APK/AAB nuevo con `https://api.mlo.example.mx/api/mlo/v3`.
6. Deja Vercel funcionando como endpoint legado, apuntando a la misma base.
7. Mantén `MEDIA_SECRET` idéntico en ambos.
8. Cuando todos actualicen, retira Vercel.

Si apagas el endpoint legado, los APK antiguos dejan de sincronizar y de
autenticar. El contenido local sigue visible, pero no habrá cursos nuevos,
progreso remoto ni recuperación.

---

## 19. Rollback

### Rollback de aplicación

```bash
docker compose stop cms
docker tag mlo-cms:2026-11-30 mlo-cms:rollback
# cambiar la imagen en compose o volver a la etiqueta anterior
docker compose up -d cms
```

### Rollback de datos

Si una migración rompe datos y no hay compatibilidad hacia atrás:

1. Detén el CMS.
2. Restaura el último dump/PITR en una base nueva.
3. Apunta `DATABASE_URL` a la base restaurada.
4. Arranca una versión compatible del CMS.
5. Verifica.

No borres la base dañada hasta terminar el análisis.

---

## 20. Checklist específico

- [ ] VM(s) con IP estable.
- [ ] DNS de panel, API y web.
- [ ] TLS de entrada.
- [ ] TLS de PostgreSQL.
- [ ] Rol de aplicación y RLS resuelto.
- [ ] `MEDIA_SECRET` respaldado.
- [ ] Migraciones aplicadas.
- [ ] Admin creado.
- [ ] Base importada/migrada.
- [ ] Caddy con límite de cuerpo y XFF correcto.
- [ ] Resend verificado.
- [ ] `EMAIL_FROM` nuevo.
- [ ] `APP_BASE_URL` nuevo.
- [ ] `CORS_ALLOWED_ORIGIN` correcto.
- [ ] Backups fuera de la VM.
- [ ] Restauración probada.
- [ ] Monitoreo y alertas.
- [ ] APK/AAB con URL estable.
- [ ] Endpoint Vercel legado conservado.

