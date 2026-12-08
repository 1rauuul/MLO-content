# Siguientes pasos

El código del CMS está implementado y verificado con pruebas automatizadas, pero la
entrega todavía necesita dos frentes: **ponerlo en producción** y **publicar la app en
iOS**. Este documento es una guía de trabajo, no una afirmación de que esos pasos ya
estén hechos.

## 1. Decisiones que deben cerrarse primero

| Decisión | Por qué bloquea |
|---|---|
| Dominio estable del CMS y de la API | La URL queda compilada en MLO y en las imágenes publicadas |
| Proveedor de hospedaje | Determina imagen, red, base, logs y costo |
| Proveedor/remitente de correo | Afecta invitaciones y recuperación |
| Responsable de IAM, facturación y secretos | Evita credenciales compartidas o pérdidas |
| Política de respaldos y retención | Necesaria antes de recibir datos reales |
| Cuenta Apple Developer y App Store Connect | Sin ella no se puede distribuir iOS |

Recomendación: usar un dominio permanente para la API, por ejemplo
`https://api.example.mx/api/mlo/v3`, y conservar el endpoint anterior mientras existan
APK antiguos.

## 2. Despliegue del CMS y la API

### 2.1 Infraestructura

1. Elegir una de las opciones documentadas en
   [`despliegue/README.md`](./despliegue/README.md):
   Vercel/Supabase, Google Cloud, Azure, AWS o VM propia.
2. Provisionar PostgreSQL 16/17 con TLS y respaldos.
3. Crear un rol de aplicación dueño de las tablas o con `BYPASSRLS`.
4. Abrir solo HTTPS hacia el CMS y mantener PostgreSQL en red privada.
5. Definir dominio, DNS y certificado.

### 2.2 Configuración

1. Configurar `DATABASE_URL`.
2. Generar y guardar `MEDIA_SECRET` en el gestor de secretos.
3. Configurar `APP_BASE_URL` con el dominio definitivo.
4. Configurar `EMAIL_PROVIDER_API_KEY` y `EMAIL_FROM` con un dominio verificado.
5. Configurar `CORS_ALLOWED_ORIGIN` si habrá Expo web.
6. Definir `NODE_ENV=production`.
7. Añadir `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` estable.
8. No configurar `MLO_LOCAL_URL` en producción.
9. No configurar `ADMIN_*` permanentemente; usarlos solo para el seed.

La tabla completa está en [`operacion.md`](./operacion.md#2-variables-de-entorno).

### 2.3 Imagen y despliegue

El repositorio no incluye `Dockerfile`. Para un proveedor de contenedores:

1. Añadir un Dockerfile multi-stage con Node 22.
2. Incluir `package.json`, `package-lock.json`, `node_modules`, `.next`, `public` y
   `next.config.ts`.
3. Si el contenedor también ejecutará migraciones, incluir `scripts/`, `supabase/` y
   `tsx`; si no, ejecutar migraciones como job separado.
4. Ejecutar `npm ci && npm run build` en el build.
5. Publicar la imagen en un registry privado.

Si se usa Vercel u otro buildpack, el proyecto puede construirse sin Dockerfile; revisa
que el runtime sea Node y que el build use Node 22.

### 2.4 Base de datos

1. Aplicar migraciones:

   ```bash
   npm run db:migrate -- --status
   npm run db:migrate
   ```

2. En una base preexistente, ejecutar una sola vez el baseline documentado.
3. Crear el administrador: `npm run seed:admin`.
4. En una instalación nueva, importar el base: `npm run import:base`.
5. Verificar que el curso base tiene release v3.

### 2.5 Verificación

- [ ] `/login` responde.
- [ ] Login de administrador funciona.
- [ ] Invitación de maestro: crear, recibir correo y activar cuenta.
- [ ] Crear curso, unidad, subtema, lección y actividad.
- [ ] Guardar curso y comprobar un release nuevo.
- [ ] Crear grupo, publicarlo e invitar a un alumno.
- [ ] Abrir `/join`, unirse y descargar el release del grupo.
- [ ] Imagen publicada: carga, URL firmada y caché.
- [ ] API sin identidad devuelve error controlado, no `500`.
- [ ] `CORS_ALLOWED_ORIGIN` correcto.
- [ ] Respaldos automáticos activos.
- [ ] Alerta de errores 5xx y fallos de base.

## 3. App MLO: build de producción

Antes de compilar:

1. Fijar `EXPO_PUBLIC_API_URL` a la URL definitiva, sin barra final.
2. Fijar `EXPO_PUBLIC_DATA_MODE=hybrid`.
3. Verificar que la versión de MLO soporta el contrato v3 vigente.
4. Probar el release en un entorno staging o contra el CMS de producción.
5. Incrementar `android.versionCode` para Android.
6. Revisar que el deep link `mloingenieriasoftware://join-class?token=...` abre la app
   correcta.

La URL de la API se compila en el binario. Si se publica un APK con el dominio nuevo,
los APK antiguos seguirán llamando al dominio anterior. Mantén el endpoint anterior
activo hasta que la base instalada se actualice o hasta que decidas forzar la
actualización.

## 4. iOS

### 4.1 Estado actual verificado

En el repositorio MLO, `app.json` tiene `ios.icon` pero **no tiene
`ios.bundleIdentifier`**. Esto bloquea un build de iOS. `eas.json` tiene perfiles de
Android, pero no una configuración específica de envío a App Store.

### 4.2 Preparación

1. Contratar Apple Developer Program.
2. Crear la app en App Store Connect.
3. Elegir el bundle identifier definitivo, por ejemplo
   `com.mlo.ingenieriasoftware`.
4. Añadirlo al `app.json` de MLO:

   ```json
   "ios": {
     "bundleIdentifier": "com.mlo.ingenieriasoftware",
     "buildNumber": "1",
     "icon": "./assets/images/icon.png"
   }
   ```

5. Configurar credenciales de firma con EAS (`eas credentials`).
6. Añadir/ajustar perfiles de build iOS en `eas.json`.
7. Verificar iconos, splash, nombre, versión y política de privacidad.

### 4.3 Build y pruebas

```bash
# En el repositorio MLO
npx eas-cli build --platform ios --profile preview
npx eas-cli build --platform ios --profile production
```

Para distribución interna, registra los dispositivos de prueba en EAS/Apple. Para
TestFlight/App Store, usa el perfil de producción y App Store Connect.

Probar en un iPhone real:

- [ ] Instalación y arranque.
- [ ] Registro/login y `expo-secure-store`.
- [ ] Descarga de cursos y grupos con `hybrid`.
- [ ] Funcionamiento offline después de la primera sincronización.
- [ ] Invitación desde correo y deep link.
- [ ] Imágenes firmadas y video de YouTube.
- [ ] Progreso local y respaldo en `student_progress`.
- [ ] Recuperación de contraseña.
- [ ] Actualización de la app sin perder sesión/progreso.

### 4.4 App Store

1. Completar privacy nutrition labels (nombre, correo, progreso y datos de uso).
2. Publicar una política de privacidad.
3. Preparar capturas, descripción, categoría y edad.
4. Proporcionar una cuenta demo al revisor si el login es obligatorio.
5. Enviar a TestFlight y luego a revisión.
6. Definir una estrategia de actualización y soporte.

No prometas una fecha de App Store hasta tener la cuenta Apple, la firma y una build
de TestFlight aprobada.

## 5. Mejoras recomendadas después de la entrega

Prioridad alta:

- Endpoint de salud con `select 1` y revisión de release activo.
- Cola/reintentos para correo; hoy el envío es síncrono y sin reintentos.
- Prueba de restauración de respaldo documentada y ejecutada.
- Prueba de dispositivo `hybrid` contra producción (Android e iOS).
- Alertas de errores, latencia, base y espacio de `media`.
- Prueba de carga del pooler y ajuste de conexiones.

Prioridad media:

- Soporte para más de un origen CORS.
- Limpieza programada de tokens/códigos vencidos y rate limits antiguos.
- Mover multimedia a object storage si el tamaño de la base crece.
- Documentar y automatizar la rotación de `MEDIA_SECRET` con republicación.
- Añadir pruebas `test:db` a un entorno staging automatizado.

Prioridad baja:

- Analítica de progreso para docentes.
- Exportación de calificaciones.
- Publicación masiva de grupos.

## 6. Criterio de entrega

La entrega puede considerarse operativa cuando:

1. El CMS responde por HTTPS en el dominio definitivo.
2. La base tiene migraciones aplicadas y respaldo restaurable.
3. Un administrador puede invitar a un maestro y este puede publicar un curso.
4. Un alumno puede unirse a un grupo y descargar contenido desde MLO.
5. Las imágenes y el correo funcionan en producción.
6. Existe una build Android y una build iOS de prueba con la URL definitiva.
7. Están asignados el responsable de operación, el de dominio/correo y el de la
   cuenta Apple.

Los pasos que sigan pendientes deben quedar registrados como tareas con dueño y fecha,
no solo como notas en este documento.
