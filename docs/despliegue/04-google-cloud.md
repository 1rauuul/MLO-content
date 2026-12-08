# Despliegue en Google Cloud

**Opción recomendada:** Cloud Run + Cloud SQL for PostgreSQL + Artifact Registry
+ Secret Manager + Cloud Load Balancing.

Es la opción con menos operación para este stack: un contenedor Next.js, una
base PostgreSQL administrada y servicios gestionados. El `DESPLIEGUE-GCLOUD.md`
del repositorio ya describe la idea general; este documento la convierte en un
runbook operativo.

---

## 1. Arquitectura

```text
Internet
   │ HTTPS
   ▼
Global External Application Load Balancer
  ├─ Cloud Armor (opcional)
  └─ Serverless NEG
        │
        ▼
Cloud Run: CMS Next.js :3000
        │ Direct VPC egress, TLS
        ▼
Cloud SQL for PostgreSQL (private IP)

Cloud Run ──► Secret Manager
Cloud Run ──► Cloud Logging / Monitoring
Cloud Run ──► api.resend.com:443
Artifact Registry: imágenes
Cloud Build / GitHub Actions: CI/CD
```

Cloud Run también puede exponerse con `run.app` y domain mapping, pero para
producción institucional conviene el balanceador global con certificado
gestionado y Cloud Armor.

---

## 2. Servicios y responsabilidades

| Necesidad | Servicio | Notas |
|---|---|---|
| Contenedor CMS | Cloud Run | Min 1 instancia, max 3-5. |
| Base de datos | Cloud SQL PostgreSQL | Private IP, backups, PITR. |
| Imágenes | Artifact Registry | Docker repo regional. |
| Secretos | Secret Manager | DB, Resend, `MEDIA_SECRET`. |
| Identidad | Service Account | Secret Accessor, Cloud SQL Client. |
| Entrada | Global External ALB | Certificado gestionado, Cloud Armor. |
| DNS | Cloud DNS | Panel, API, web y Resend. |
| Logs/métricas | Cloud Logging/Monitoring | Uptime checks y alertas. |
| Salida | Internet directo o Cloud NAT | Resend por 443. |
| Web MLO | Cloud Storage + Cloud CDN | Solo demo/soporte. |
| Correo | Resend | Sin integración nativa en el código. |

---

## 3. Decisiones previas

1. Región:
   - `us-central1` es una opción estable para servicios globales.
   - `us-south1` (Dallas) puede reducir latencia desde México.
   - Verifica regiones vigentes y política de residencia.
2. Dominios:
   - `mlo.example.mx`
   - `api.mlo.example.mx`
   - `notificaciones.example.mx`
3. Private IP para Cloud SQL.
4. ¿Balanceador global o domain mapping? Producción: balanceador global.
5. ¿Se migra la base actual? Ver documento índice.

---

## 4. Proyecto y APIs

```bash
gcloud config set project <PROJECT_ID>

gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  cloudbuild.googleapis.com \
  cloudtrace.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  compute.googleapis.com \
  dns.googleapis.com
```

Habilita además las APIs de Load Balancing/Cloud Armor si las usarás.

---

## 5. VPC y Private Service Access

### 5.1 VPC y subred

```bash
gcloud compute networks create mlo-vpc --subnet-mode=custom

gcloud compute networks subnets create mlo-run-subnet \
  --network=mlo-vpc \
  --region=us-central1 \
  --range=10.60.1.0/24
```

### 5.2 Rango para servicios administrados

Cloud SQL private IP usa Private Service Access:

```bash
gcloud compute addresses create google-managed-services-mlo \
  --global \
  --purpose=VPC_PEERING \
  --prefix-length=16 \
  --network=mlo-vpc

gcloud services vpc-peerings connect \
  --service=servicenetworking.googleapis.com \
  --ranges=google-managed-services-mlo \
  --network=mlo-vpc
```

### 5.3 Firewall

Cloud Run con Direct VPC egress necesita alcanzar la IP privada de Cloud SQL.
No abras 5432 a Internet. Restringe el tráfico a la subred de Cloud Run y al
rango de servicios administrados.

### 5.4 Salida a Internet

Dos opciones:

1. `--vpc-egress=private-ranges-only`: el tráfico a Cloud SQL va por VPC y el
   tráfico a Resend sale por Internet directo. Es la opción simple.
2. `--vpc-egress=all-traffic`: todo sale por VPC; necesitas Cloud NAT para
   Resend.

Para este proyecto, la opción 1 suele ser suficiente.

---

## 6. Cloud SQL PostgreSQL

### 6.1 Crear instancia

```bash
gcloud sql instances create mlo-pg \
  --database-version=POSTGRES_17 \
  --tier=db-custom-2-8192 \
  --region=us-central1 \
  --network=mlo-vpc \
  --no-assign-ip \
  --availability-type=REGIONAL \
  --backup \
  --enable-point-in-time-recovery \
  --retained-backups-count=14 \
  --storage-size=100GB \
  --storage-auto-increase
```

Ajusta la clase y el tamaño según la carga. Para staging, una instancia más
pequeña es suficiente.

### 6.2 Base y usuario

```bash
gcloud sql databases create mlo --instance=mlo-pg

gcloud sql users create mlo_owner \
  --instance=mlo-pg \
  --password='<PASSWORD_SEGURA>'
```

### 6.3 SSL y conexión

Cloud SQL acepta TLS. La app fuerza `ssl: "require"`, así que la conexión debe
ser TLS. Con private IP, el host es la IP privada o el nombre de la instancia
resuelto dentro de la VPC.

Si usas el socket de Cloud SQL (`/cloudsql/...`), revisa cómo lo configura
`postgres.js` y si TLS funciona sobre el socket. La opción más simple con este
código es private IP y TCP.

### 6.4 Rol y RLS

Al igual que en los otros proveedores:

- si la app usa el rol dueño de las tablas, RLS se evita;
- si usas un rol separado, necesitas `BYPASSRLS` o políticas RLS;
- `GRANT SELECT` solo no basta.

### 6.5 Backups

Habilita:

- backups automáticos;
- PITR;
- retención de 14-35 días;
- backup on-demand antes de cada migración grande.

Prueba una restauración a una instancia nueva antes de producción.

---

## 7. Artifact Registry

```bash
gcloud artifacts repositories create mlo \
  --repository-format=docker \
  --location=us-central1 \
  --description="CMS MLO"

gcloud auth configure-docker us-central1-docker.pkg.dev
```

Construye:

```bash
docker build \
  --build-arg NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="<CLAVE>" \
  -t us-central1-docker.pkg.dev/<PROJECT_ID>/mlo/cms:2026-12-02 .

docker push us-central1-docker.pkg.dev/<PROJECT_ID>/mlo/cms:2026-12-02
```

También puedes usar Cloud Build. Si usas un secreto de build, móntalo desde
Secret Manager y no lo dejes en el historial de Cloud Build.

---

## 8. Secret Manager

```bash
printf '%s' 'postgres://...' | gcloud secrets create mlo-database-url --data-file=-
printf '%s' 're_...' | gcloud secrets create mlo-email-provider-api-key --data-file=-
printf '%s' '<ALEATORIO>' | gcloud secrets create mlo-media-secret --data-file=-
```

Service account de Cloud Run:

```bash
gcloud iam service-accounts create mlo-run-sa \
  --display-name="MLO Cloud Run"

for SECRET in mlo-database-url mlo-email-provider-api-key mlo-media-secret; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:mlo-run-sa@<PROJECT_ID>.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done
```

Concede `roles/cloudsql.client` si usarás el conector/socket. Con private IP y
TCP directo, el permiso de red es el principal.

La service account de Cloud Run también necesita:

- `roles/artifactregistry.reader` para descargar la imagen;
- `roles/logging.logWriter`;
- `roles/monitoring.metricWriter`;
- `roles/cloudtrace.agent` si activas Trace.

No uses la cuenta de servicio por defecto con roles amplios si puedes crear una
dedicada.

---

## 9. Cloud Run Job de migraciones

No ejecutes migraciones en el arranque del servicio. Crea un job:

```bash
gcloud run jobs create mlo-migrate \
  --image=us-central1-docker.pkg.dev/<PROJECT_ID>/mlo/cms:2026-12-02 \
  --region=us-central1 \
  --service-account=mlo-run-sa@<PROJECT_ID>.iam.gserviceaccount.com \
  --network=mlo-vpc \
  --subnet=mlo-run-subnet \
  --vpc-egress=private-ranges-only \
  --set-secrets=DATABASE_URL=mlo-database-url:latest \
  --command=npm \
  --args=run,db:migrate
```

Para consultar el estado sin aplicar nada, crea un job separado cuyo comando sea
`npm run db:migrate -- --status` (o ejecuta el mismo comando desde Cloud Shell
con conectividad a la VPC). Revisa la sintaxis de `--args` en tu versión de
`gcloud`.

Ejecuta y espera:

```bash
gcloud run jobs execute mlo-migrate \
  --region=us-central1 \
  --wait
```

Crea jobs one-off equivalentes para `seed:admin` e `import:base`. El job debe
incluir `scripts/`, `supabase/migrations/`, `tsx` y las dependencias necesarias.

---

## 10. Cloud Run Service

```bash
gcloud run deploy mlo-cms \
  --image=us-central1-docker.pkg.dev/<PROJECT_ID>/mlo/cms:2026-12-02 \
  --region=us-central1 \
  --service-account=mlo-run-sa@<PROJECT_ID>.iam.gserviceaccount.com \
  --port=3000 \
  --min-instances=1 \
  --max-instances=5 \
  --cpu=1 \
  --memory=2Gi \
  --concurrency=40 \
  --network=mlo-vpc \
  --subnet=mlo-run-subnet \
  --vpc-egress=private-ranges-only \
  --set-secrets=DATABASE_URL=mlo-database-url:latest,EMAIL_PROVIDER_API_KEY=mlo-email-provider-api-key:latest,MEDIA_SECRET=mlo-media-secret:latest \
  --set-env-vars=NODE_ENV=production,APP_BASE_URL=https://mlo.example.mx,CORS_ALLOWED_ORIGIN=https://app.mlo.example.mx,EMAIL_FROM='MLO <no-reply@notificaciones.example.mx>' \
  --allow-unauthenticated
```

Si usas balanceador:

```bash
--ingress=internal-and-cloud-load-balancing
```

y bloquea el acceso directo a `run.app`.

### 10.1 Health

- Liveness: `/login` `200`.
- Readiness: idealmente `/api/health` con `select 1`.
- Startup probe: 5-10 s de margen para el arranque de Next.

### 10.2 Conexiones

Cada instancia usa 5 conexiones. Con 5 instancias son 25. Configura
`max-instances` según el límite de Cloud SQL. Si la base es pequeña, no subas
instancias sin medir.

---

## 11. Balanceador, TLS y Cloud Armor

Pasos conceptuales:

1. Reservar IP global:

   ```bash
   gcloud compute addresses create mlo-lb-ip --global
   ```

2. Crear un Serverless NEG hacia Cloud Run:

   ```bash
   gcloud compute network-endpoint-groups create mlo-cms-neg \
     --region=us-central1 \
     --network-endpoint-type=serverless \
     --cloud-run-service=mlo-cms
   ```

3. Crear backend service y asociar el NEG.
4. Crear URL map.
5. Crear certificado gestionado:

   ```bash
   gcloud compute ssl-certificates create mlo-cert \
     --domains=mlo.example.mx,api.mlo.example.mx \
     --global
   ```

6. Crear HTTPS proxy.
7. Crear forwarding rule con la IP global.
8. Crear registros DNS A/AAAA hacia la IP.
9. Adjuntar Cloud Armor al backend.

La validación del certificado se hace por DNS. No actives el forwarding hacia
usuarios hasta que el certificado esté `ACTIVE`.

### Cloud Armor

Reglas mínimas:

- rate limit por IP en `/api/mlo/v3/auth/**`;
- rate limit en `/join`;
- bloqueo de métodos no usados;
- límite de body de 8 MB en `/api/media`.

No dupliques exactamente el rate limit interno; úsalo como defensa de borde.

---

## 12. DNS y correo

### 12.1 DNS

```text
mlo.example.mx       A → IP global del LB
api.mlo.example.mx   A → IP global del LB
app.mlo.example.mx   CNAME → bucket/CDN de web (opcional)
notificaciones.example.mx → registros de Resend
```

Si usas Cloud DNS, crea la zona administrada y cambia los nameservers en el
registrador. Si el dominio ya está en otro DNS, crea los registros ahí.

### 12.2 Resend

Con `--vpc-egress=private-ranges-only`, Cloud Run puede salir a
`api.resend.com:443` sin Cloud NAT. Si usas `all-traffic`, necesitas Cloud NAT.

Configura:

```text
EMAIL_FROM=MLO <no-reply@notificaciones.example.mx>
```

Verifica SPF, DKIM y DMARC. No toques los MX del dominio raíz si el correo
institucional sigue funcionando allí.

Google Cloud no tiene una integración nativa de Resend en este código. Cambiar
a SendGrid, Google Workspace SMTP u otro proveedor requiere modificar
`lib/email.ts`; el CMS no habla SMTP hoy.

---

## 13. App MLO

### 13.1 Android/iOS

`eas.json`:

```json
"env": {
  "EXPO_PUBLIC_DATA_MODE": "hybrid",
  "EXPO_PUBLIC_API_URL": "https://api.mlo.example.mx/api/mlo/v3"
}
```

Compila preview, prueba y luego production. No uses la URL de `run.app` en el
binario: si cambias de revisión o región, se rompe.

### 13.2 Web

```bash
cd D:\devvv\MLO\MLO-Ingenieria-software
npm run demo:web
```

Opciones:

- Firebase Hosting.
- Cloud Storage static website.
- Cloud Storage + Cloud CDN + HTTPS LB.

El origen exacto debe estar en `CORS_ALLOWED_ORIGIN`. Usa un subdominio
separado de la API.

---

## 14. CI/CD

Flujo:

1. PR: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.
2. Merge: Cloud Build o GitHub Actions.
3. Push a Artifact Registry.
4. Ejecutar Cloud Run Job de migración.
5. Desplegar nueva revisión de Cloud Run.
6. Verificar.
7. Mover tráfico o dejar 100% a la nueva revisión.

GitHub Actions puede usar Workload Identity Federation:

```yaml
- uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: projects/<NUMBER>/locations/global/workloadIdentityPools/<POOL>/providers/<PROVIDER>
    service_account: github-actions@<PROJECT_ID>.iam.gserviceaccount.com
```

No uses claves JSON de service account de larga duración.

---

## 15. Observabilidad

Configura:

- Uptime check HTTPS a `/login`.
- Uptime check a `/api/health` si lo añades.
- Alertas de 5xx, latencia p95, instancias, CPU, memoria.
- Alertas de Cloud SQL CPU, conexiones, disco y backup.
- Alertas de Cloud Run Job fallido.
- Error Reporting.
- Cloud Trace opcional.

Los logs no deben contener tokens, cookies, `DATABASE_URL` ni API keys.

---

## 16. Costos y capacidad

Costos fijos:

- Cloud SQL.
- Load Balancer.
- Cloud Run min 1.
- Artifact Registry.
- Cloud Logging retenido.
- Cloud NAT si usas `all-traffic`.

Para bajar costo:

- Cloud Run min 0 en staging; min 1 en producción.
- Cloud SQL staging más pequeño.
- Retención corta de logs.
- Usar `private-ranges-only` para evitar Cloud NAT.
- No usar Cloud CDN para el CMS dinámico.

La base suele ser el costo dominante. Ajusta primero la instancia y el
almacenamiento.

---

## 17. Rollback

### Aplicación

Cloud Run conserva revisiones. Puedes enviar el 100% del tráfico a una revisión
anterior:

```bash
gcloud run services update-traffic mlo-cms \
  --region=us-central1 \
  --to-revisions=<REVISION_ANTERIOR>=100
```

Si el esquema cambió de forma incompatible, vuelve también la base.

### Base

1. Restaura Cloud SQL a un punto en el tiempo en una instancia nueva.
2. Valida.
3. Actualiza el secreto `DATABASE_URL`.
4. Reinicia/actualiza Cloud Run.

No sobrescribas la instancia actual sin un backup on-demand.

---

## 18. Alternativa simple: domain mapping

Si no quieres balanceador:

```bash
gcloud run domain-mappings create \
  --service=mlo-cms \
  --domain=mlo.example.mx \
  --region=us-central1
```

Google te indicará los registros DNS. Es más simple, pero pierdes Cloud Armor y
el control fino de un balanceador global. Para un piloto puede servir; para
producción institucional, prefiere el LB.

---

## 19. Checklist específico de GCP

- [ ] Proyecto y APIs habilitadas.
- [ ] VPC/subred y Private Service Access.
- [ ] Cloud SQL private IP, TLS, backups y PITR.
- [ ] Rol de app/RLS resuelto.
- [ ] Artifact Registry.
- [ ] Secret Manager + service account.
- [ ] Cloud Run Job de migración con `--wait`.
- [ ] Cloud Run Service min 1/max 5.
- [ ] `DATABASE_URL` por secreto.
- [ ] `APP_BASE_URL`, `CORS_ALLOWED_ORIGIN`, `EMAIL_FROM`.
- [ ] Load Balancer/certificado o domain mapping.
- [ ] Cloud Armor si hay exposición pública.
- [ ] Resend con salida 443.
- [ ] Uptime checks y alertas.
- [ ] APK/AAB con `api.mlo.example.mx`.
- [ ] Endpoint anterior conservado.
- [ ] Restauración de Cloud SQL probada.

