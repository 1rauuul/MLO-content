# Despliegue en Amazon Web Services

**Opción recomendada:** ECS Fargate detrás de Application Load Balancer +
Amazon RDS for PostgreSQL + Amazon ECR + AWS Secrets Manager.

**Alternativa rápida:** AWS App Runner. Es más sencillo, pero ECS Fargate da
más control sobre red, salud, despliegues y rollback. Si ya operas AWS, usa ECS.

---

## 1. Arquitectura

```text
Internet
   │ HTTPS
   ▼
Application Load Balancer (subredes públicas, ACM)
   │ HTTP :3000
   ▼
ECS Fargate Service (subredes privadas)
  └─ CMS Next.js
       │ TLS, puerto 5432/6432
       ▼
Amazon RDS for PostgreSQL (subredes privadas)

Salida NAT 443 ──► api.resend.com
                 ├─ ECR
                 ├─ Secrets Manager
                 └─ CloudWatch Logs
```

No se necesita un servidor para la app MLO. El CMS es el único servicio público.

---

## 2. Servicios y responsabilidades

| Necesidad | Servicio | Notas |
|---|---|---|
| Contenedor CMS | ECS Fargate | 2 tareas mínimo en producción. |
| Balanceador | ALB | TLS con ACM, health checks. |
| Base de datos | RDS PostgreSQL | Multi-AZ, PITR. |
| Imágenes | ECR | Repositorio privado. |
| Secretos | Secrets Manager | DB, Resend, `MEDIA_SECRET`. |
| DNS | Route 53 | Panel, API, web y Resend. |
| Logs/métricas | CloudWatch | Alarms, dashboards. |
| WAF/CDN | AWS WAF + CloudFront | Opcional para el CMS; útil para web MLO. |
| Correo | Resend | Salida HTTPS 443. |
| Web MLO | S3 + CloudFront | Solo demo/soporte. |

---

## 3. Decisiones previas

1. Región: `us-east-1`/`us-east-2`/`us-west-2` o la más cercana disponible.
   Verifica si la región de México está habilitada en tu cuenta y cumple la
   política de residencia.
2. Dominios:
   - `mlo.example.mx`
   - `api.mlo.example.mx`
   - `notificaciones.example.mx`
3. RDS Multi-AZ desde el inicio si es producción institucional.
4. ¿RDS Proxy? Solo si habrá muchas tareas o picos de conexiones.
5. ¿Se migra la base actual? Ver documento índice.

---

## 4. Red

### 4.1 VPC

Diseño mínimo en dos zonas de disponibilidad:

```text
VPC 10.50.0.0/16
├── Subred pública A   10.50.1.0/24   ALB, NAT Gateway
├── Subred pública B   10.50.2.0/24   ALB, NAT Gateway
├── Subred privada A   10.50.11.0/24  ECS
├── Subred privada B   10.50.12.0/24  ECS
├── Subred DB A        10.50.21.0/24  RDS
└── Subred DB B        10.50.22.0/24  RDS
```

### 4.2 NAT y endpoints

Fargate en subred privada necesita salida para:

- descargar la imagen de ECR;
- leer Secrets Manager;
- enviar logs a CloudWatch;
- llamar a `api.resend.com`.

Opciones:

- NAT Gateway en cada AZ (alta disponibilidad, costo fijo).
- VPC Endpoints para ECR, S3, Secrets Manager y CloudWatch, reduciendo tráfico
  por NAT.

No pongas las tareas en subred pública con IP pública si puedes evitarlo.

---

## 5. RDS for PostgreSQL

### 5.1 Instancia

Opciones iniciales:

| Parámetro | Valor |
|---|---|
| Motor | PostgreSQL 16/17 |
| Clase inicial | `db.t4g.medium` o `db.m7g.large` |
| Almacenamiento | 100 GB gp3, autoscaling |
| Multi-AZ | Sí en producción |
| Backups | 14-35 días |
| PITR | Activado |
| Performance Insights | Activado |
| Enhanced Monitoring | Opcional |
| Cifrado | KMS |

### 5.2 Red y seguridad

- Grupo de subredes privadas para RDS.
- Security group de RDS aceptando únicamente el security group de ECS en 5432.
- Sin acceso público.
- TLS obligatorio (`rds.force_ssl=1` o parámetro equivalente).

### 5.3 Base y rol

```sql
create database mlo;

\c mlo
-- La aplicación usa RLS sin políticas.
-- Usa el rol dueño de las tablas para la app, o crea políticas RLS.
-- Revisa el documento índice: GRANT SELECT por sí solo no basta.
```

En RDS, el usuario maestro pertenece a `rds_superuser`, pero eso no garantiza
que puedas otorgar `BYPASSRLS`. Si no puedes, la opción segura es que el rol de
la app sea dueño de las tablas o que existan políticas RLS.

### 5.4 RDS Proxy

Úsalo si:

- habrá más de 4 tareas ECS;
- habrá despliegues frecuentes con tareas solapadas;
- el número de conexiones empieza a acercarse al límite de RDS.

La app ya usa `prepare: false`, así que es compatible con pooling transaccional.

### 5.5 Backups

- Automated backups con retención.
- Manual snapshot antes de migraciones grandes.
- Copia cross-region si la política lo exige.
- Prueba de restauración en una instancia nueva.

---

## 6. ECR

```bash
aws ecr create-repository \
  --repository-name mlo-cms \
  --image-scanning-configuration scanOnPush=true \
  --encryption-configuration encryptionType=AES256
```

Construye y sube:

```bash
aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com

docker build \
  --build-arg NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="<CLAVE>" \
  -t <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/mlo-cms:2026-12-02 .

docker push <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/mlo-cms:2026-12-02
```

Activa escaneo de vulnerabilidades y no guardes credenciales de ECR en el repo.

---

## 7. Secrets Manager

Crear secretos:

```bash
aws secretsmanager create-secret \
  --name mlo/prod/database-url \
  --secret-string 'postgres://...'

aws secretsmanager create-secret \
  --name mlo/prod/email-provider-api-key \
  --secret-string 're_...'

aws secretsmanager create-secret \
  --name mlo/prod/media-secret \
  --secret-string '<ALEATORIO>'
```

Consejos:

- Codifica caracteres especiales de la contraseña en `DATABASE_URL`.
- Usa KMS con rotación.
- El task execution role solo debe leer los secretos que necesita.
- `ADMIN_PASSWORD` solo durante bootstrap.

---

## 8. ALB, ACM y Route 53

### 8.1 Certificado

ACM debe estar en la misma región que el ALB. Solicita:

```text
mlo.example.mx
api.mlo.example.mx
```

Valida por DNS en Route 53.

### 8.2 ALB

- Internet-facing.
- Subredes públicas en dos AZ.
- Security group 443 desde `0.0.0.0/0` y `::/0`.
- Target group HTTP 3000, health check `/login` o `/api/health`.
- Deregistration delay 30 s.
- Idle timeout 75 s o mayor si hay subidas lentas.
- Stickiness desactivada; la sesión está en base de datos.

### 8.3 DNS

```text
mlo.example.mx       A/ALIAS → ALB
api.mlo.example.mx   A/ALIAS → ALB
app.mlo.example.mx   CNAME   → CloudFront (web, opcional)
```

Si usas CloudFront delante del ALB, asegúrate de que reenvíe Host y
`X-Forwarded-For`, y de que no cachee rutas autenticadas ni `/api/media` sin
considerar el query string.

---

## 9. ECS Fargate

### 9.1 Task definition

| Parámetro | Valor |
|---|---|
| CPU | 1 vCPU (`1024`) |
| Memoria | 2 GB |
| Network mode | `awsvpc` |
| Puerto | 3000 |
| Imagen | ECR |
| Log driver | `awslogs` |
| Stop timeout | 30 s |

Variables/secretos:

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

`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` debe estar en el build; si la inyectas en
runtime, no corrige una imagen construida con otra clave.

### 9.2 Service

- Desired count 2 en producción.
- Subredes privadas.
- `assignPublicIp: DISABLED`.
- Security group de ECS: salida 443 y 5432/6432; entrada solo desde ALB en 3000.
- Deployment circuit breaker con rollback.
- Minimum healthy percent 100, maximum 200.
- Auto Scaling por CPU/requests si hace falta.

### 9.3 IAM roles

Usa dos roles:

- **Task execution role**: descargar de ECR, escribir en CloudWatch Logs y leer
  los secretos de Secrets Manager.
- **Task role**: permisos de aplicación. El CMS no llama a la API de AWS, así
  que puede quedar vacío salvo que añadas métricas o secretos propios.

No uses el usuario root de la cuenta ni credenciales estáticas dentro del
contenedor.

### 9.4 Health

Sin cambios:

```text
GET /login → 200
```

Mejor, añadir `/api/health` que haga `select 1`. Si la base está caída, el
readiness debe fallar y el ALB no enviar tráfico.

---

## 10. Migraciones y bootstrap

No migres al arrancar cada tarea. Crea una task definition "migrator" con la
misma imagen y command override:

```bash
aws ecs run-task \
  --cluster mlo-prod \
  --task-definition mlo-cms-migrator \
  --launch-type FARGATE \
  --network-configuration '{
    "awsvpcConfiguration": {
      "subnets": ["subnet-aaa", "subnet-bbb"],
      "securityGroups": ["sg-ecs"],
      "assignPublicIp": "DISABLED"
    }
  }' \
  --overrides '{
    "containerOverrides": [{
      "name": "cms",
      "command": ["npm", "run", "db:migrate"]
    }]
  }'
```

Después:

1. Espera `tasks-stopped`.
2. Comprueba `exitCode = 0`.
3. Revisa CloudWatch Logs.
4. Repite con `npm run seed:admin` y `npm run import:base` si aplica.

La imagen de migrador necesita:

- `scripts/`;
- `supabase/migrations/`;
- `tsx`;
- `node_modules` de desarrollo;
- conectividad a RDS.

Si usas `output: "standalone"` en el futuro, mantén un target separado para el
migrador; la imagen de runtime mínima no trae el código fuente.

---

## 11. Correo con Resend

El contenedor necesita salida HTTPS a:

```text
api.resend.com:443
```

No abras el puerto 25. Si usas subred privada sin NAT, necesitas NAT Gateway o
un proxy de salida. Los VPC Endpoints no sirven para un SaaS externo.

Configura:

```text
EMAIL_PROVIDER_API_KEY=re_...
EMAIL_FROM=MLO <no-reply@notificaciones.example.mx>
```

Verifica el dominio en Resend, agrega SPF/DKIM/DMARC en Route 53 y prueba:

- invitación de maestro;
- recuperación de maestro;
- invitación de alumno;
- recuperación de alumno.

Si la institución exige Amazon SES en lugar de Resend, el código actual no
sirve: `lib/email.ts` habla la API HTTP de Resend. Cambiar a SES requiere un
adaptador y pruebas nuevas.

---

## 12. App MLO

### 12.1 Android/iOS

`eas.json` debe apuntar al dominio estable:

```json
"env": {
  "EXPO_PUBLIC_DATA_MODE": "hybrid",
  "EXPO_PUBLIC_API_URL": "https://api.mlo.example.mx/api/mlo/v3"
}
```

No pongas la URL del ALB directamente. Si mañana cambias AWS, el binario
seguirá funcionando si el DNS sigue apuntando al nuevo origen.

### 12.2 Web

```bash
cd D:\devvv\MLO\MLO-Ingenieria-software
npm run demo:web
```

Sube `dist/` a S3 y publica con CloudFront:

- Origin: S3 bucket privado con OAC.
- Default root object: `index.html`.
- Custom error response 403/404 → `/index.html` con 200 para SPA.
- HTTPS con ACM.
- CORS en el CMS: `https://app.mlo.example.mx`.

No pongas la web MLO en el mismo dominio que la API si quieres separar caché y
CORS; usa un subdominio.

---

## 13. CI/CD

Flujo:

1. PR: tests, lint, tsc y build.
2. Merge: build imagen.
3. Push a ECR.
4. Ejecutar task de migración y esperar.
5. Registrar nueva task definition.
6. Actualizar ECS service.
7. Esperar `services-stable`.
8. Smoke tests.

GitHub Actions con OIDC:

```yaml
- uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::<ACCOUNT_ID>:role/github-actions-mlo
    aws-region: us-east-1
```

No uses access keys permanentes.

---

## 14. Observabilidad

Alarmas mínimas:

- ALB 5xx > 1% por 5 min.
- ALB TargetResponseTime p95 > 2 s.
- ECS CPU > 80% y memoria > 80%.
- Tareas unhealthy o reinicios.
- RDS CPU > 80%, conexiones > 80%, almacenamiento > 80%.
- RDS backup fallido.
- NAT Gateway error/port allocation.
- Task de migración con exit code distinto de 0.

CloudWatch Logs debe tener retención definida. No guardes tokens, cookies ni
URLs de base de datos en logs.

---

## 15. Costos y capacidad

Costos fijos típicos:

- ALB.
- NAT Gateway (suele sorprender).
- RDS.
- Fargate por tarea/hora.
- ECR y CloudWatch.

Para bajar costo:

- Usa VPC Endpoints para ECR/S3/Secrets/Logs.
- Un solo NAT si no exiges alta disponibilidad de salida (no recomendado en
  producción).
- 2 tareas pequeñas en lugar de una grande.
- Retención corta de logs.
- RDS Single-AZ en staging, Multi-AZ en producción.

No escales a 10 tareas si el pool de base es 5 por tarea y RDS es pequeño:
primero ajusta conexiones.

---

## 16. Rollback

### Aplicación

1. El circuit breaker de ECS debe hacer rollback automático si la nueva task
   no pasa health checks.
2. Si no, actualiza el servicio a la task definition anterior.
3. Revisa que el esquema siga siendo compatible.

### Base

1. Restaura RDS a un punto en el tiempo.
2. Crea una instancia nueva.
3. Valida.
4. Cambia el secreto `DATABASE_URL`.
5. Reinicia las tareas.

No apuntes producción a una restauración sin probarla primero.

---

## 17. Alternativa App Runner

Si no quieres VPC/ALB/ECS:

- App Runner service con imagen de ECR.
- Conexión a RDS por VPC Connector.
- Custom domain con certificado.
- Auto scaling.
- Secrets Manager.

Es más simple, pero menos control sobre red y despliegues que ECS. Para un
piloto pequeño puede ser suficiente. Para producción institucional con
requisitos de red, ECS es más explícito.

---

## 18. Checklist específico de AWS

- [ ] VPC con subredes públicas/privadas y NAT.
- [ ] Security groups mínimos.
- [ ] RDS PostgreSQL Multi-AZ, TLS, backups y PITR.
- [ ] Rol de app/RLS resuelto.
- [ ] RDS Proxy evaluado.
- [ ] ECR con escaneo.
- [ ] Secrets Manager con KMS.
- [ ] ALB + ACM + Route 53.
- [ ] ECS service 2 tareas, circuit breaker.
- [ ] Task de migración con `exitCode=0`.
- [ ] Admin/base importados.
- [ ] Resend con salida NAT.
- [ ] `APP_BASE_URL` y `CORS_ALLOWED_ORIGIN`.
- [ ] CloudWatch alarms.
- [ ] APK/AAB con `api.mlo.example.mx`.
- [ ] Endpoint anterior conservado.
- [ ] Restauración RDS probada.

