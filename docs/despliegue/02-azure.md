# Despliegue en Microsoft Azure

**Opción recomendada:** Azure Container Apps + Azure Database for PostgreSQL
Flexible Server + Azure Container Registry + Azure Key Vault.

**Alternativa más simple:** App Service Web App for Containers. Es válida si la
institución ya opera App Service, pero Container Apps se parece más al modelo
de contenedor que usarás en AWS/GCP y facilita el mismo Dockerfile.

---

## 1. Arquitectura

```text
Usuario / App MLO
        │ HTTPS
        ▼
Azure Container Apps (ingress externo)
  └─ CMS Next.js :3000
        │ red privada, TLS
        ▼
Azure Database for PostgreSQL Flexible Server
        │
        ├─ Azure Container Registry: imágenes
        ├─ Azure Key Vault: secretos
        ├─ Log Analytics + Application Insights
        └─ Azure DNS: dominio y correo

Salida HTTPS 443 ──► api.resend.com
```

Opcional para producción expuesta a Internet:

```text
Internet → Azure Front Door/WAF → Container Apps
```

No pongas Front Door en la primera iteration si no lo necesitas; añade una capa
más de configuración de Host, X-Forwarded-For y caché.

---

## 2. Servicios y responsabilidades

| Necesidad | Servicio | Notas |
|---|---|---|
| Contenedor CMS | Azure Container Apps | Ingress HTTPS, revisiones, escala. |
| Registro de imágenes | Azure Container Registry | SKU Basic para empezar. |
| Base de datos | PostgreSQL Flexible Server | Versión 16/17, PITR, red privada. |
| Secretos | Azure Key Vault | DB URL, Resend, `MEDIA_SECRET`. |
| Identidad | Managed Identity | ACR Pull y Key Vault. |
| Logs/métricas | Log Analytics + Application Insights | Alertas 5xx, CPU, conexiones. |
| DNS | Azure DNS o registrador actual | Panel, API, web y Resend. |
| WAF/CDN | Azure Front Door | Opcional. |
| Web MLO | Azure Static Web Apps o Storage static website | Solo demo/soporte. |
| Correo | Resend | No hay servicio de correo en el código. |

---

## 3. Decisiones previas

1. Región: usa la más cercana a los usuarios y disponible en tu suscripción.
   Si `Mexico Central` está habilitada, es candidata; si no, evalúa `Central US`
   o `East US 2`. No pongas App y base en regiones distintas sin necesidad.
2. Dominios:
   - `mlo.example.mx` para panel.
   - `api.mlo.example.mx` para API estable.
   - `notificaciones.example.mx` para Resend.
3. ¿La base será pública o privada? Producción: privada.
4. ¿Se migra la base actual? Ver documento índice.
5. ¿La app instalada seguirá usando el endpoint anterior? Sí, hasta que se
   actualice.

---

## 4. Crear grupo de recursos y registro

```bash
az login
az account set --subscription "<SUSCRIPCION>"

az group create \
  --name rg-mlo-prod \
  --location centralus

az acr create \
  --resource-group rg-mlo-prod \
  --name acrmloprod \
  --sku Basic \
  --admin-enabled false
```

El nombre de ACR debe ser único globalmente y solo admite letras/números.

---

## 5. Red

### 5.1 VNet

Crear una VNet con al menos:

- Subred para Container Apps.
- Subred delegada para PostgreSQL Flexible Server.
- Subred para endpoints privados si usas Private Link.

Ejemplo de rangos:

```text
10.40.0.0/16
├── snet-apps      10.40.1.0/24
├── snet-db        10.40.2.0/24
└── snet-pe        10.40.3.0/24
```

La subred de Container Apps debe delegarse a `Microsoft.App/environments`. La
subred de PostgreSQL se delega a `Microsoft.DBforPostgreSQL/flexibleServers`.
Confirma los nombres exactos en el portal o en la documentación vigente de
Azure, porque pueden cambiar.

### 5.2 Private DNS

Para PostgreSQL private access, Azure crea una zona privada similar a:

```text
privatelink.postgres.database.azure.com
```

Debe estar vinculada a la VNet. Sin ella, el nombre del servidor no resolverá
desde Container Apps.

---

## 6. PostgreSQL Flexible Server

### 6.1 Crear servidor

Opciones de portal/CLI:

- Motor: PostgreSQL 16 o 17.
- Nivel: Burstable B1ms para staging; General Purpose D2ds_v5 o superior para
  producción.
- Almacenamiento: 32 GB inicial, auto-grow activado.
- Red: Private access (VNet integration).
- Backups: 14-35 días según política.
- High availability: Zone redundant para producción crítica; puede duplicar
  costo.

Ejemplo de creación con private access (ajusta subnet y zona):

```bash
az postgres flexible-server create \
  --resource-group rg-mlo-prod \
  --name psql-mlo-prod \
  --location centralus \
  --version 17 \
  --tier GeneralPurpose \
  --sku-name Standard_D2ds_v5 \
  --storage-size 128 \
  --admin-user mlo_owner \
  --admin-password '<PASSWORD_SEGURA>' \
  --vnet '<VNET_NAME>' \
  --subnet '<SUBNET_DB_NAME>' \
  --private-dns-zone privatelink.postgres.database.azure.com
```

Verifica la sintaxis exacta con `az postgres flexible-server create --help`; la
integración de VNet puede requerir parámetros adicionales según la versión de
la CLI.

### 6.2 Base y rol

Conéctate desde una VM/bastión dentro de la VNet o desde el portal Query Editor
si está disponible:

```sql
create database mlo;

\c mlo

-- Opción simple: usar el mismo rol administrador para migrar y correr.
-- Si separas roles, revisa la sección de RLS del documento índice.
```

El login administrador de Flexible Server no es exactamente el superusuario de
PostgreSQL. Si intentas `ALTER ROLE ... BYPASSRLS` y Azure no lo permite, usa el
rol dueño de las tablas para la app o crea políticas RLS. No asumas que un
`GRANT SELECT` resuelve el problema.

### 6.3 PgBouncer

Flexible Server ofrece PgBouncer integrado. Para runtime:

```text
postgres://USUARIO:PASSWORD@psql-mlo-prod.postgres.database.azure.com:6432/mlo?sslmode=require
```

Para migraciones/jobs, usa el puerto directo:

```text
postgres://USUARIO:PASSWORD@psql-mlo-prod.postgres.database.azure.com:5432/mlo?sslmode=require
```

`postgres.js` ya está configurado con `prepare: false` y `max: 5`, lo cual es
compatible con pooling transaccional.

### 6.4 Backups y PITR

- Activa automated backups.
- Define retención de 14-35 días.
- Activa geo-redundant backup si la política lo exige.
- Haz una restauración a un servidor nuevo antes de producción.
- Documenta RPO/RTO reales.

---

## 7. Key Vault

### 7.1 Crear

```bash
az keyvault create \
  --name kv-mlo-prod \
  --resource-group rg-mlo-prod \
  --location centralus \
  --enable-rbac-authorization true
```

### 7.2 Secretos

```bash
az keyvault secret set --vault-name kv-mlo-prod \
  --name database-url --value 'postgres://...'

az keyvault secret set --vault-name kv-mlo-prod \
  --name email-provider-api-key --value 're_...'

az keyvault secret set --vault-name kv-mlo-prod \
  --name media-secret --value '<ALEATORIO>'

az keyvault secret set --vault-name kv-mlo-prod \
  --name next-server-actions-encryption-key --value '<BASE64_32_BYTES>'
```

El secreto `ADMIN_PASSWORD` debe existir solo durante el bootstrap. Después,
elimínalo o restringe su acceso.

### 7.3 Managed Identity

1. Asigna una identidad administrada al Container App.
2. Dale `Key Vault Secrets User` sobre el Key Vault.
3. Dale `AcrPull` sobre el ACR.
4. Configura Container Apps para referenciar secretos de Key Vault.
5. Si usas `az containerapp create` con una imagen privada, indica la identidad
   de registro (`--registry-identity system` o el resource ID correspondiente).

No uses la cuenta personal del administrador para que la app lea secretos.

---

## 8. Construir y publicar imagen

Desde el repo del CMS:

```bash
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build

az acr login --name acrmloprod

docker build \
  --build-arg NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="<CLAVE>" \
  -t acrmloprod.azurecr.io/mlo-cms:2026-12-02 .

docker push acrmloprod.azurecr.io/mlo-cms:2026-12-02
```

Si usas GitHub Actions, mejor OIDC + `az acr build` o `docker build/push` con
identidad federada. No guardes la contraseña del ACR en el repo.

---

## 9. Container Apps Environment

```bash
az containerapp env create \
  --name cae-mlo-prod \
  --resource-group rg-mlo-prod \
  --location centralus \
  --infrastructure-subnet-resource-id "<SUBNET_ID_DE_APPS>"
```

Configura:

- VNet integration.
- Logs a Log Analytics.
- Zona DNS privada de PostgreSQL.
- Salida a Internet para Resend y descargas.

---

## 10. Crear el Container App del CMS

Parámetros iniciales:

| Parámetro | Valor |
|---|---|
| Imagen | `acrmloprod.azurecr.io/mlo-cms:2026-12-02` |
| Target port | `3000` |
| Ingress | External |
| Transport | Auto / HTTP |
| Min replicas | 1 |
| Max replicas | 3-5 |
| CPU | 1.0 |
| Memoria | 2 Gi |
| Concurrency | 20-40 |

```bash
az containerapp create \
  --name cms-mlo-prod \
  --resource-group rg-mlo-prod \
  --environment cae-mlo-prod \
  --image acrmloprod.azurecr.io/mlo-cms:2026-12-02 \
  --target-port 3000 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 5 \
  --cpu 1.0 \
  --memory 2Gi \
  --registry-server acrmloprod.azurecr.io
```

Agrega variables/secretos:

```text
DATABASE_URL
APP_BASE_URL
CORS_ALLOWED_ORIGIN
EMAIL_PROVIDER_API_KEY
EMAIL_FROM
MEDIA_SECRET
NODE_ENV=production
PORT=3000
```

Si usas Key Vault, mapea cada secreto a una variable de entorno del contenedor.
Para `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, recuerda que debe estar también en el
build; no basta con ponerla solo en runtime.

### 10.1 Health probes

Sin modificar código:

- Startup/liveness: `GET /login` esperando `200`.
- Readiness: `GET /login` o, si añades `/api/health`, `GET /api/health`.

Para una verificación real de base de datos, añade un endpoint:

```ts
// app/api/health/route.ts
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  await db()`select 1`;
  return Response.json({ ok: true });
}
```

No uses solo `/` si puede devolver una redirección o una página estática.

---

## 11. Migraciones como Container Apps Job

No migres al arrancar la app. Crea un Job manual con la misma imagen:

```bash
az containerapp job create \
  --name mig-mlo-prod \
  --resource-group rg-mlo-prod \
  --environment cae-mlo-prod \
  --trigger-type Manual \
  --replica-timeout 1800 \
  --replica-retry-limit 0 \
  --image acrmloprod.azurecr.io/mlo-cms:2026-12-02 \
  --command "npm" "run" "db:migrate"
```

El job necesita:

- la imagen con `scripts/`, `supabase/migrations` y `tsx`;
- `DATABASE_URL` directa al puerto 5432;
- salida de red hacia PostgreSQL;
- logs visibles.

Ejecuta:

```bash
az containerapp job start \
  --name mig-mlo-prod \
  --resource-group rg-mlo-prod
```

Espera el resultado y revisa logs:

```bash
az containerapp job execution list \
  --name mig-mlo-prod \
  --resource-group rg-mlo-prod
```

Para `seed:admin` e `import:base`, crea jobs one-off equivalentes, revisa su
salida y elimina los secretos de bootstrap.

---

## 12. Dominio y TLS

### 12.1 Container Apps

1. Añade el hostname:

   ```bash
   az containerapp hostname add \
     --hostname mlo.example.mx \
     --name cms-mlo-prod \
     --resource-group rg-mlo-prod
   ```

2. Crea/valida el certificado administrado o sube uno de Key Vault.
3. Enlaza el certificado al hostname.
4. Repite para `api.mlo.example.mx`.
5. Verifica `https://.../login`.

Los registros DNS de validación exactos dependen de Azure y del tipo de
certificado. Usa los valores que muestre el portal; no inventes un TXT.

### 12.2 DNS

```text
mlo.example.mx       A/ALIAS → endpoint de Container Apps o Front Door
api.mlo.example.mx   CNAME   → endpoint de Container Apps
app.mlo.example.mx   CNAME   → Static Web App / Storage (opcional)
```

Si usas Azure DNS, crea la zona y cambia los nameservers en el registrador.
Para Resend, crea los registros del subdominio de envío y no toques los MX del
dominio raíz.

### 12.3 CORS

Si MLO web está en `https://app.mlo.example.mx`:

```text
CORS_ALLOWED_ORIGIN=https://app.mlo.example.mx
```

Un solo origen. Si más adelante hay staging y producción, cada entorno tiene su
propio valor.

---

## 13. Resend en Azure

No hay integración nativa de Resend en Azure. El contenedor debe poder salir a:

```text
https://api.resend.com:443
```

No se necesita abrir puertos de entrada ni el 25.

En Key Vault:

- `EMAIL_PROVIDER_API_KEY`
- `EMAIL_FROM`

El valor de `EMAIL_FROM` debe usar un dominio verificado en Resend. Para el
dominio nuevo:

```text
MLO <no-reply@notificaciones.example.mx>
```

Prueba desde el panel una invitación de maestro y una de alumno. Revisa
Log Analytics si el endpoint devuelve errores de red.

Azure Communication Services Email no se usa hoy. Cambiar de Resend a ACS
requiere implementar un adaptador en `lib/email.ts` y volver a probar el envío,
los rebotes y la autenticación del dominio.

---

## 14. App MLO

### 14.1 Android/iOS

Actualiza `eas.json`:

```json
{
  "build": {
    "preview": {
      "env": {
        "EXPO_PUBLIC_DATA_MODE": "hybrid",
        "EXPO_PUBLIC_API_URL": "https://api.mlo.example.mx/api/mlo/v3"
      }
    },
    "production": {
      "env": {
        "EXPO_PUBLIC_DATA_MODE": "hybrid",
        "EXPO_PUBLIC_API_URL": "https://api.mlo.example.mx/api/mlo/v3"
      }
    }
  }
}
```

Compila preview y prueba en un dispositivo real antes de production. No cambies
la URL en cada proveedor: usa el dominio estable.

### 14.2 Web

```bash
cd D:\devvv\MLO\MLO-Ingenieria-software
npm run demo:web
```

Sube `dist/` a Azure Static Web Apps o a un Storage Account con static website.
Configura fallback SPA a `index.html`. El origen exacto debe estar en
`CORS_ALLOWED_ORIGIN`.

---

## 15. CI/CD con GitHub Actions

Flujo recomendado:

1. Pull request: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.
2. Merge a main: build de imagen.
3. Push a ACR.
4. Ejecutar Job de migración.
5. Actualizar Container App con la nueva imagen.
6. Esperar revisión healthy.
7. Smoke test.

Usa federated credentials/OIDC:

```yaml
- uses: azure/login@v2
  with:
    client-id: ${{ secrets.AZURE_CLIENT_ID }}
    tenant-id: ${{ secrets.AZURE_TENANT_ID }}
    subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}
```

No guardes un service principal con secreto de larga duración si puedes usar
OIDC.

---

## 16. Observabilidad

### Alertas mínimas

- HTTP 5xx > 1% durante 5 min.
- Latencia p95 > 2 s.
- Réplicas en fallo/reinicio.
- CPU > 80% sostenido.
- Memoria > 80%.
- Conexiones PostgreSQL > 80% del máximo.
- Espacio de base > 80%.
- Fallo de backup/PITR.
- Job de migración fallido.

### Logs

Log Analytics debe recibir stdout/stderr del contenedor. No registres:

- contraseñas;
- tokens Bearer;
- `DATABASE_URL`;
- API keys;
- contenido completo de cookies.

El código ya evita imprimir la mayoría de secretos; revisa cualquier log nuevo.

---

## 17. Costos y capacidad

Para un piloto:

- Container Apps: 1 réplica mínima, 1 vCPU/2 GiB.
- PostgreSQL Burstable B1ms, 32-64 GB.
- ACR Basic.
- Log Analytics con retención corta.
- Sin Front Door.

Para producción:

- 2 réplicas mínimas si el presupuesto lo permite.
- PostgreSQL General Purpose, HA opcional.
- Front Door/WAF si hay exposición pública institucional.
- Backup con retención según política.

La base y el almacenamiento suelen ser el costo fijo más importante. No
sobredimensiones el App si la carga es de decenas de usuarios concurrentes.

---

## 18. Rollback

### Aplicación

Container Apps conserva revisiones:

1. Identifica la revisión anterior healthy.
2. Cambia el tráfico a la revisión anterior.
3. Si la migración ya cambió el esquema, verifica compatibilidad.
4. Si no hay compatibilidad, restaura PostgreSQL a un punto anterior.

### Base

Flexible Server permite restauración a un punto en el tiempo. Restaura a un
servidor nuevo, valida y luego cambia `DATABASE_URL`. No sobrescribas el
servidor actual sin respaldo.

---

## 19. Checklist específico de Azure

- [ ] Suscripción, región y grupo de recursos.
- [ ] VNet/subredes delegadas.
- [ ] Private DNS de PostgreSQL.
- [ ] Flexible Server con backups y PITR.
- [ ] Base `mlo` y rol de aplicación/RLS resuelto.
- [ ] PgBouncer 6432 para runtime y 5432 para migraciones.
- [ ] ACR y managed identity.
- [ ] Key Vault con secretos.
- [ ] Container Apps con min 1, max 5, 1 vCPU/2 GiB.
- [ ] Job de migración con imagen completa.
- [ ] Admin y base importados.
- [ ] Dominio y certificado.
- [ ] `APP_BASE_URL` y `CORS_ALLOWED_ORIGIN`.
- [ ] Resend verificado.
- [ ] Log Analytics/Alertas.
- [ ] APK/AAB con `api.mlo.example.mx`.
- [ ] Endpoint anterior conservado.
- [ ] Restauración PITR probada.

