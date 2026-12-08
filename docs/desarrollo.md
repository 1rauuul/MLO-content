# Desarrollo y mantenimiento

## 1. Requisitos

- Node.js **22 LTS** (el CI y las instrucciones del proyecto usan Node 22).
- npm 11 o compatible con el `package-lock.json`.
- PostgreSQL 16/17, Supabase o una instancia compatible.
- Opcional: cuenta de Resend para probar correo real.
- Opcional: Google Cloud/Azure/AWS si vas a desplegar.

El título del repositorio es `mlo-teachers`; el alias `@/*` apunta a la raíz.

## 2. Arranque local

```powershell
cd D:\devvv\MLO-content\mlo-teachers
npm install
Copy-Item .env.example .env.local
# Edita .env.local con DATABASE_URL y los secretos necesarios
npm run db:migrate
npm run seed:admin
npm run import:base
npm run dev
```

Abre `http://localhost:3000` e inicia sesión con el administrador creado. El curso
base se importa desde `scripts/fixtures/base-course.json`; la operación es idempotente
para el fixture, pero no la uses sobre datos reales sin revisar el impacto.

Para una base que ya tenía el esquema aplicado a mano, ejecuta **una sola vez** el
baseline con corte y después las pendientes:

```bash
npm run db:migrate -- --baseline 20261125000005_recovery_delivery.sql
npm run db:migrate
```

No uses `--baseline` en una base nueva: la herramienta lo rechaza si falta `courses`.

## 3. Variables de entorno

La referencia completa está en [`operacion.md`](./operacion.md#2-variables-de-entorno).
Para desarrollo suelen bastar:

```dotenv
DATABASE_URL=postgres://...
ADMIN_NAME=Administrador
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=UnaClave1!
APP_BASE_URL=http://localhost:3000
MEDIA_SECRET=una-cadena-aleatoria-larga
```

Sin `EMAIL_PROVIDER_API_KEY` y `EMAIL_FROM`, las invitaciones se crean y el enlace
aparece en el panel, pero no se envía correo. Esto es útil para desarrollo.

`DATABASE_URL_DIRECT` no lo lee el código actual. `SESSION_SECRET` y
`MLO_DEEP_LINK_BASE` tampoco.

## 4. Comandos

| Comando | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción con Turbopack |
| `npx next build --webpack` | Build alternativo con webpack |
| `npm start` | Servir un build existente |
| `npm test` | Pruebas unitarias y de integración sin base |
| `npm run test:db` | Pruebas contra PostgreSQL real |
| `npm run test:e2e` | Build + servidor Next en `3107` + flujo HTTP v3 |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | TypeScript |
| `npm run db:migrate -- --status` | Ver migraciones pendientes |
| `npm run db:migrate` | Aplicar migraciones |
| `npm run db:apply -- <archivo>` | Aplicar un SQL puntual; evitar en el flujo normal |
| `npm run seed:admin` | Crear/actualizar el administrador |
| `npm run import:base` | Importar/reimportar el curso base |
| `npm run export:release -- base <archivo>` | Exportar un release para fixtures de MLO |
| `npm run db:reset:courses` | Borrar cursos y grupos de prueba; requiere confirmación |
| `npm run link:student` | Emitir un código de vinculación de alumno |

Revisa `package.json` para los argumentos exactos de cada script.

## 5. Pruebas

### Unitarias e integración sin base

```bash
npm test
```

`scripts/run-tests.ts` descubre `lib/**/*.test.ts` y excluye los archivos
`*.db.test.ts`. Al 2026-12-02: **205 pruebas, 0 fallos**.

Cubren, entre otras cosas:

- Contrato v3, fixtures, hashes y serialización.
- Composición de cursos y grupos.
- Validación de bloques, actividades y evaluaciones.
- CORS, autenticación, políticas de contraseña y rate limits puros.
- Invitaciones, recuperación, enlaces y plantillas de correo.
- Migraciones, descubrimiento de tests y utilidades de navegación.

### Contra base real

```bash
npm run test:db
```

Requiere `DATABASE_URL` y una base de pruebas. No la ejecutes contra producción: crea y
limpia datos de prueba.

### E2E HTTP

```bash
npm run test:e2e
```

Compila, arranca `next start` en el puerto `3107` y prueba enrutado, CORS y flujo v3.

### CI

`.github/workflows/ci.yml` ejecuta en Node 22:

```text
npm ci → npm test → npm run lint → npx tsc --noEmit → npm run build
```

El CI no ejecuta `test:db` porque necesita una base externa.

### Fallo conocido de Turbopack en Windows/Node 24

En la revisión del 2026-12-02, `npm run build` falló al crear el proceso auxiliar del
loader de CSS:

```text
Failed to write app endpoint /page
creating new process
node process exited before we could connect to it
```

El mismo árbol compiló correctamente con:

```bash
npx next build --webpack
```

El CI usa Node 22. Si el fallo se reproduce en tu máquina:

1. Confirma la versión con `node --version`.
2. Usa Node 22 LTS.
3. Si sigue, ejecuta `npx next build --webpack` para separar un problema de Turbopack
   de un error real de TypeScript o de rutas.
4. No cambies la configuración de Tailwind/Turbopack sin reproducir el build en el
   runtime del CI.

## 6. Convenciones del código

### Next.js 16 y React 19

- `params` y `searchParams` son promesas: `const { id } = await params`.
- `cookies()` y `headers()` también se esperan.
- Las páginas autenticadas son dinámicas; `cacheComponents` está desactivado.
- Los formularios usan `useActionState` y Server Actions.
- Los componentes cliente solo se usan cuando hay estado, efectos o eventos.

### Acceso a datos

- Usa `db()`; no crees otro pool.
- Usa tagged templates:

  ```ts
  const rows = await db()<{ id: string }[]>`
    select id from courses where owner_id = ${teacher.id}
  `;
  ```

- Para listas usa `db()(values)` cuando el driver lo requiera; no concatenes SQL.
- Las operaciones que modifican varias tablas van en `db().begin(...)`.
- No dejes una transacción a medias si una validación posterior falla.
- `prepare: false` es obligatorio con el pooler de Supabase.

### Server Actions

- Empieza el archivo con `"use server"`.
- Obtén la sesión con `requireTeacher()` o `requireAdmin()`.
- Vuelve a comprobar la propiedad del recurso; no confíes en IDs enviados por el
  navegador.
- Valida y normaliza el `FormData`.
- Devuelve errores en español y no expongas detalles internos.
- Llama a `revalidatePath` después de escribir.
- No pongas `redirect()` dentro de un `try/catch` que capture todas las excepciones:
  `redirect` funciona lanzando una excepción de control.

### Dominio editorial

- `content_id` no se reutiliza.
- `position` y los desempates deben ser deterministas.
- No cambies el orden de los arreglos sin revisar el hash.
- Todo lo archivado se excluye de la publicación.
- Un cambio de contrato requiere actualizar:
  `lib/content/contract-v3.ts`, `docs/contracts/mlo-v3.md`,
  `docs/contracts/fixtures/` y el cliente MLO.

### Estilo

- Reutiliza las clases del sistema visual (`card`, `btn`, `field`, `page-title`,
  `page-lead`, etc.) y los patrones de `app/globals.css`.
- Mantén los textos de interfaz en español.
- No introduzcas una librería de UI o estado global sin una razón de peso.

## 7. Recetas de cambio

### Añadir un campo a un curso o lección

1. Crea una migración nueva en `supabase/migrations/`.
2. Actualiza el tipo en `lib/content/model.ts` y, si aplica, `lib/access.ts`.
3. Actualiza la lectura/escritura en la Server Action correspondiente.
4. Añade el campo al formulario y a la vista previa.
5. Inclúyelo en la serialización y el contrato si debe llegar a MLO.
6. Añade tests de validación y serialización.
7. Ejecuta `npm test`, `npx tsc --noEmit` y `npm run lint`.

### Añadir una pantalla al panel

1. Crea la ruta bajo `app/(panel)/`.
2. Protege con `requireTeacher()` o `requireAdmin()`.
3. Carga datos de servidor; evita enviar datos sensibles al cliente.
4. Coloca mutaciones en `lib/actions/`.
5. Añade el enlace en `app/(panel)/nav-links.tsx` si es una sección principal.

### Añadir un endpoint móvil

1. Crea `app/api/mlo/v3/<recurso>/route.ts`.
2. Exporta `dynamic = "force-dynamic"` y `OPTIONS`.
3. Resuelve identidad con `resolveStudentKey` o `requireStudent`.
4. Aplica la autorización de curso/grupo.
5. Devuelve `Cache-Control: no-store` salvo que sea contenido público e inmutable.
6. Añade pruebas unitarias y, si toca la base, una prueba `*.db.test.ts`.
7. Documenta la ruta en el README y en el contrato.

### Añadir un tipo de actividad

Es un cambio transversal. Toca como mínimo:

- `lib/content/model.ts` (`ActivityType`/`ExerciseType`).
- `lib/content/validate.ts` y `lib/content/contract-v3.ts`.
- `lib/content/preview.ts` y `lib/content/serialize.ts`.
- Editor en `app/(panel)/contenido-extra/` y/o lección.
- Fixtures y tests.
- App MLO (motor y render del tipo).

No lo publiques sin actualizar el validador y el consumidor a la vez.

### Cambiar una migración

No edites el archivo aplicado. Crea uno nuevo:

```text
supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql
```

Usa SQL idempotente cuando sea razonable (`if not exists`, `on conflict`) y prueba en una
base nueva y en una copia representativa.

### Añadir una prueba de base

1. Crea `lib/<dominio>.db.test.ts`.
2. Añade el archivo a `test:db` en `package.json` si no coincide con los patrones de
   descubrimiento.
3. Usa datos únicos y limpia al terminar.
4. Nunca apuntes a producción.

## 8. Diagnóstico rápido

| Síntoma | Causa probable |
|---|---|
| `Falta DATABASE_URL` | No existe `.env.local` o la variable está vacía |
| `self-signed certificate` / SSL | La URL no es TLS o el certificado no es aceptado |
| `prepared statement` | Se activó `prepare` en el cliente con pooler transaccional |
| 0 filas en todas las tablas | El rol no salta RLS ni es dueño de las tablas |
| Un cambio no llega a MLO | No se pulsó Guardar/Publicar; el release anterior sigue vigente |
| La imagen publicada da 404 | `MEDIA_SECRET` cambió o el release apunta a un dominio anterior |
| El correo no sale | Faltan `EMAIL_PROVIDER_API_KEY`/`EMAIL_FROM` o Resend rechazó |
| `next build` falla en CSS | Revisa Node 22 y prueba `npx next build --webpack` |
| El panel no abre | Revisa migraciones y la sesión/cookie |

## 9. Checklist antes de entregar un cambio

- [ ] La lógica de autorización está en el servidor.
- [ ] Los errores son claros y no filtran secretos.
- [ ] No se editó una migración aplicada.
- [ ] `content_id`, `position` y hash siguen siendo deterministas.
- [ ] Se actualizaron contrato/fixtures si cambió el payload.
- [ ] `npm test`, lint y `tsc` pasan.
- [ ] El build pasa en Node 22 (o se documentó y justificó la excepción).
- [ ] Se actualizó la documentación afectada.
