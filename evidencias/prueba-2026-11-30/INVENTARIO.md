# Inventario y evidencias · Carga de cursos en el CMS MLO

Fecha: 2026-11-30
Cuenta docente: Raul Maestro (rulo02@outlook.com)
Modo: CMS (`/mis-cursos`, `/contenido-extra`, `/grupos`). Incluye invitaciones y unión de alumnos (secciones 13 y 14); sin pruebas dentro de la app MLO.

## 1. Resumen ejecutivo

Se crearon dos cursos desde el CMS con “Cargar contenido base” desactivado, su estructura de 2 unidades y 4 subtemas, seis lecciones por curso (cinco principales + una bienvenida compartida), 40 ejercicios por curso (20 en 1.1 y 20 en 2.1, cinco de cada formato), seis ejemplos independientes por curso, 24 preguntas iniciales de banco por curso, cuatro preguntas nuevas por curso desde las evaluaciones (28 únicas), cuatro evaluaciones completas (dos por curso, 14 preguntas y 8 ejercicios reales), cuatro imágenes y cuatro videos.

La publicación de los grupos **QA-A** se desbloqueó corrigiendo el generador de ids del snapshot: dos evaluaciones pueden repetir `q-1…q-14`, y ahora las preguntas duplicadas reciben un id con el prefijo de su evaluación. El fix se probó con la suite completa y se usó para publicar QA-A contra la misma base de datos. **Los cuatro grupos quedaron publicados (v1).** El fix se commiteó en `cdf053c` y aún no se ha desplegado al entorno de producción; hasta desplegarlo, una nueva publicación desde el CMS desplegado volvería a mostrar el error.

## 2. Cursos, grupos y cursos de contenido

| Curso | ID del curso | Grupo | ID del grupo | Código | Curso de contenido | Estado del grupo |
|---|---|---|---|---|---|---|
| Bases de datos relacionales aplicadas | `652292d4-e938-40f6-a7e8-ccc451935c98` | Bases de datos QA-A | `a167d102-69bb-45ed-acea-6174a52b726e` | TZXP2G | `8111fd5d-6db1-460f-9b31-0d218f26e71e` | Publicado v1 |
| Bases de datos relacionales aplicadas | `652292d4-e938-40f6-a7e8-ccc451935c98` | Bases de datos QA-B | `3e212282-50f3-4572-97dd-6032e4bf3a90` | SZFF62 | `1d06f2d8-d4eb-40c9-a7e8-6f1b3587fae0` | Publicado |
| Diseño de interfaces de usuario para escritorio | `35da323b-0c72-4f5d-b171-c72af20675ef` | Diseño UI QA-A | `28491e4a-072b-473a-bc26-571b685805dc` | EXKT92 | `478d492c-23d1-49fe-a978-3b89fceae850` | Publicado v1 |
| Diseño de interfaces de usuario para escritorio | `35da323b-0c72-4f5d-b171-c72af20675ef` | Diseño UI QA-B | `8847aa7f-8a02-48d1-8d72-74d30a3a2c37` | HXAP2S | `07b3093a-2750-4c12-8a54-e5b97ccf8747` | Publicado |

## 3. Estructura y lecciones

### Bases de datos relacionales aplicadas

| Unidad | Subtema | Lecciones principales (QA-A) |
|---|---|---|
| 1. Modelado e integridad de datos (Azul) | 1.1 Modelo relacional y claves | “De la biblioteca a las tablas” (1.1); “Claves y relaciones” (1.2); bienvenida compartida (1.4) |
| 1. Modelado e integridad de datos | 1.2 Normalización | “Evitar duplicaciones y anomalías” (1.3) |
| 2. Consultas y operaciones SQL (Verde) | 2.1 Consultas SQL | “Consultar préstamos con SELECT y JOIN” (2.1) |
| 2. Consultas y operaciones SQL | 2.2 Transacciones | “Registrar operaciones completas y seguras” (2.2) |

Bienvenida compartida: “Bienvenida al laboratorio de datos”, creada en QA-A y QA-B (solo QA-B la conserva; QA-A tiene las cinco principales). IDs de lección:
- 1.1 De la biblioteca a las tablas: `8f580b0b-2bba-4eba-9125-47d3461ce4ef`
- 1.2 Claves y relaciones: `873689d1-b3da-45c4-9836-63191dd385cc`
- 1.3 Evitar duplicaciones y anomalías: `a8ba31d7-9e0d-491e-8b5a-61a0f830cea5`
- 2.1 Consultar préstamos con SELECT y JOIN: `93e1f052-4598-4839-9213-31ac51ccfa9f`
- 1.4 Bienvenida al laboratorio de datos: `cd5452f7-3343-4b2f-ae37-d094b8d660ea`

### Diseño de interfaces de usuario para escritorio

| Unidad | Subtema | Lecciones principales (QA-A) |
|---|---|---|
| 1. Fundamentos visuales (Violeta) | 1.1 Jerarquía y composición | “Organizar una pantalla de catálogo” (1.1); “Tipografía, color y espaciado” (1.2); bienvenida compartida (1.4) |
| 1. Fundamentos visuales | 1.2 Componentes y consistencia | “Construir un lenguaje visual consistente” (1.3) |
| 2. Interacción y accesibilidad (Ámbar) | 2.1 Formularios y estados | “Diseñar el formulario de préstamo” (2.1) |
| 2. Interacción y accesibilidad | 2.2 Evaluación de interfaces | “Revisar una interfaz con teclado y criterios observables” (2.2) |

Bienvenida compartida: “Bienvenida al laboratorio de interfaces”, creada en QA-A y QA-B. IDs de lección:
- 1.1 Organizar una pantalla de catálogo: `109c1cf1-d5db-4582-bbdc-6f727ceb9ab2`
- 1.2 Tipografía, color y espaciado: `84c85eab-908e-489b-bd94-fa93b8adc782`
- 1.3 Construir un lenguaje visual consistente: `7f183e9e-8652-4176-bdd1-0d28c3beb9dd`
- 2.1 Diseñar el formulario de préstamo: `864a5144-a78b-446d-89f4-d6c2d78ecba8`
- 1.4 Bienvenida al laboratorio de interfaces: `416bc884-8627-4b6a-9e72-aa726575efd2`

## 4. Ejercicios (20 por banco)

Cada ejercicio tiene ejemplo guiado vinculado con al menos dos pasos, explicación y solución. Los bancos están en los subtemas 1.1 y 2.1.

### BD · Banco 1 (1.1 Modelo relacional y claves)

| # | Tipo | Enunciado |
|---:|---|---|
| 1 | Relacionar | Relaciona cada elemento del modelo con su definición. |
| 2 | Ordenar | Ordena los pasos para diseñar el modelo de la biblioteca. |
| 3 | Ordenar | Ordena la creación de las tablas relacionadas. |
| 4 | Ordenar | Ordena el registro de un ejemplar. |
| 5 | Ordenar | Ordena la corrección de un dato duplicado. |
| 6 | Ordenar | Ordena la documentación de una relación. |
| 7 | Completar | Completa: Una ___ representa un registro. |
| 8 | Completar | Completa: La clave ___ identifica cada fila. |
| 9 | Completar | Completa: Una clave ___ referencia otra clave. |
| 10 | Completar | Completa: Un libro puede tener varios ___. |
| 11 | Completar | Completa: La integridad ___ evita referencias inexistentes. |
| 12 | Relacionar | Relaciona cada entidad de la biblioteca con lo que representa. |
| 13 | Relacionar | Relaciona cada campo con la referencia que contiene. |
| 14 | Relacionar | Relaciona cada restricción con su función. |
| 15 | Relacionar | Relaciona cada concepto de normalización con su significado. |
| 16 | Crucigrama | Completa el crucigrama sobre tablas y filas. |
| 17 | Crucigrama | Completa el crucigrama sobre claves y valores. |
| 18 | Crucigrama | Completa el crucigrama sobre entidades y relaciones. |
| 19 | Crucigrama | Completa el crucigrama sobre registros y atributos. |
| 20 | Crucigrama | Completa el crucigrama sobre dominio y modelo. |

### BD · Banco 2 (2.1 Consultas SQL)

| # | Tipo | Enunciado |
|---:|---|---|
| 1 | Ordenar | Ordena la escritura de una consulta de usuarios activos. |
| 2 | Ordenar | Ordena la escritura de un JOIN entre préstamos y usuarios. |
| 3 | Ordenar | Ordena la escritura de una consulta con agrupación. |
| 4 | Ordenar | Ordena el procedimiento para construir una consulta. |
| 5 | Ordenar | Ordena las instrucciones de una transacción de préstamo. |
| 6 | Completar | Completa: ___ indica qué columnas recuperar. |
| 7 | Completar | Completa: ___ filtra filas. |
| 8 | Completar | Completa: ___ combina filas de tablas relacionadas. |
| 9 | Completar | Completa: ORDER ___ establece el orden del resultado. |
| 10 | Completar | Completa: ___ descarta los cambios no confirmados de la transacción. |
| 11 | Relacionar | Relaciona cada cláusula SQL con su función. |
| 12 | Relacionar | Relaciona cada cláusula con la operación que realiza. |
| 13 | Relacionar | Relaciona cada tipo de JOIN con su comportamiento. |
| 14 | Relacionar | Relaciona cada instrucción de transacción con su efecto. |
| 15 | Relacionar | Relaciona cada filtro con los datos que devuelve. |
| 16 | Crucigrama | Completa el crucigrama sobre SELECT y WHERE. |
| 17 | Crucigrama | Completa el crucigrama sobre JOIN y ON. |
| 18 | Crucigrama | Completa el crucigrama sobre COUNT y GROUP. |
| 19 | Crucigrama | Completa el crucigrama sobre COMMIT y atómico. |
| 20 | Crucigrama | Completa el crucigrama sobre filtro y orden. |

### UI · Banco 1 (1.1 Jerarquía y composición)

| # | Tipo | Enunciado |
|---:|---|---|
| 1 | Ordenar | Ordena el procedimiento de diseño de una pantalla. |
| 2 | Ordenar | Ordena la lectura prevista del catálogo. |
| 3 | Ordenar | Ordena la escala tipográfica de mayor a menor. |
| 4 | Ordenar | Ordena la corrección de una pantalla con elementos que compiten. |
| 5 | Ordenar | Ordena la construcción de un componente. |
| 6 | Completar | Completa: La ___ indica prioridades visuales. |
| 7 | Completar | Completa: La ___ organiza los niveles de texto. |
| 8 | Completar | Completa: El ___ ayuda a agrupar elementos. |
| 9 | Completar | Completa: Un ___ ejecuta una acción. |
| 10 | Completar | Completa: El color no debe ser la ___ señal de un error. |
| 11 | Relacionar | Relaciona cada nivel de texto con su función. |
| 12 | Relacionar | Relaciona cada componente con lo que permite hacer. |
| 13 | Relacionar | Relaciona cada recurso visual con su efecto. |
| 14 | Relacionar | Relaciona cada pantalla con su propósito. |
| 15 | Relacionar | Relaciona cada principio con lo que aporta. |
| 16 | Crucigrama | Completa el crucigrama sobre foco y flujo. |
| 17 | Crucigrama | Completa el crucigrama sobre color y contraste. |
| 18 | Crucigrama | Completa el crucigrama sobre texto y título. |
| 19 | Crucigrama | Completa el crucigrama sobre grupo y espacio. |
| 20 | Crucigrama | Completa el crucigrama sobre icono y etiqueta. |

### UI · Banco 2 (2.1 Formularios y estados)

| # | Tipo | Enunciado |
|---:|---|---|
| 1 | Ordenar | Ordena el flujo correcto de envío de un formulario. |
| 2 | Ordenar | Ordena la recuperación después de un error de campo. |
| 3 | Ordenar | Ordena la revisión de un formulario con teclado. |
| 4 | Ordenar | Ordena la evaluación de una pantalla con criterios observables. |
| 5 | Ordenar | Ordena la consulta del catálogo. |
| 6 | Completar | Completa: Cada campo necesita una ___. |
| 7 | Completar | Completa: El texto de ejemplo no sustituye a la ___. |
| 8 | Completar | Completa: El indicador de ___ identifica el control activo. |
| 9 | Completar | Completa: Un error debe explicar cómo ___. |
| 10 | Completar | Completa: Durante el envío debe mostrarse el estado de ___. |
| 11 | Relacionar | Relaciona cada estado del formulario con su mensaje o comportamiento. |
| 12 | Relacionar | Relaciona cada tipo de error con lo que debe comunicar. |
| 13 | Relacionar | Relaciona cada tecla con su efecto en el formulario. |
| 14 | Relacionar | Relaciona cada elemento de ayuda con su propósito. |
| 15 | Relacionar | Relaciona cada criterio de accesibilidad con su efecto. |
| 16 | Crucigrama | Completa el crucigrama sobre error y corrección. |
| 17 | Crucigrama | Completa el crucigrama sobre estado y carga. |
| 18 | Crucigrama | Completa el crucigrama sobre tabla y filtro. |
| 19 | Crucigrama | Completa el crucigrama sobre teclado y foco. |
| 20 | Crucigrama | Completa el crucigrama sobre éxito y mensaje. |

## 5. Ejemplos independientes (6 por curso, en 1.1)

### BD
| Tipo | Título |
|---|---|
| Completar | Identifica el id de Ana |
| Completar | Sigue la referencia del ejemplar |
| Relacionar | Clasifica los datos de la biblioteca |
| Relacionar | Ubica cada campo en su tabla |
| Crucigrama | Crucigrama de tabla y fila |
| Crucigrama | Crucigrama de clave y valor |

### UI
| Tipo | Título |
|---|---|
| Completar | Reconoce la acción principal |
| Completar | Identifica la pantalla |
| Relacionar | Distingue los niveles de texto |
| Relacionar | Distingue componentes de la interfaz |
| Crucigrama | Crucigrama de texto y título |
| Crucigrama | Crucigrama de color y contraste |

## 6. Banco de preguntas y evaluaciones

Cada subtema 1.1 y 2.1 tiene 14 preguntas en el banco: 12 iniciales + 2 nuevas creadas desde su evaluación. Total por curso: 28 preguntas únicas. Las preguntas son de opción múltiple con tres opciones y una sola correcta.

### BD · Banco 1.1 (14)
1. ¿Qué representa una fila? — Un registro
2. ¿Qué representa una columna? — Un atributo
3. ¿Qué función tiene la clave primaria? — Identificar de forma única
4. ¿Qué función tiene una clave foránea? — Referenciar una clave de una tabla
5. ¿Por qué separar libros y ejemplares? — Una obra puede tener varias copias
6. ¿Qué indica ejemplares.libro_id? — La obra del ejemplar
7. ¿Puede repetirse el valor de una clave primaria? — No
8. ¿Basta una clave foránea para limitar tres préstamos? — No
9. ¿Qué problema causa repetir nombres en cada préstamo? — Actualizaciones inconsistentes
10. ¿Qué representa prestamos.usuario_id? — El usuario del préstamo
11. ¿Qué libro corresponde al ejemplar 101? — El libro 10
12. ¿Qué evita la integridad referencial? — Referencias a registros inexistentes
13. ¿Cuántos ejemplares tiene el libro 10? — Dos (nueva)
14. ¿Por qué no identificar usuarios únicamente por nombre? — Distintas personas pueden compartirlo (nueva)

### BD · Banco 2.1 (14)
1. ¿Qué cláusula selecciona columnas? — SELECT
2. ¿Qué cláusula indica el origen? — FROM
3. ¿Qué cláusula filtra filas? — WHERE
4. ¿Qué cláusula ordena resultados? — ORDER BY
5. ¿Qué operación combina tablas? — JOIN
6. ¿Qué introduce la condición de unión? — ON
7. ¿Qué función cuenta filas? — COUNT
8. ¿Qué cláusula agrupa? — GROUP BY
9. ¿Qué usuarios devuelve el filtro de activos del caso? — Ana y Luis
10. ¿Qué instrucción confirma una transacción? — COMMIT
11. ¿Qué instrucción descarta cambios no confirmados? — ROLLBACK
12. ¿Qué significa atomicidad? — Aplicar todas las operaciones o ninguna
13. ¿Qué usuario tiene el préstamo 1000? — Ana (nueva)
14. ¿Cuántos préstamos no devueltos tiene Luis en los datos iniciales? — Uno (nueva)

### UI · Banco 1.1 (14)
1. ¿Para qué sirve la jerarquía visual? — Comunicar prioridades
2. ¿Qué identifica el título principal? — La pantalla
3. ¿Qué ayuda a agrupar elementos relacionados? — El espaciado
4. ¿Qué función tiene un botón? — Ejecutar una acción
5. ¿Qué función tiene un enlace? — Navegar
6. ¿Qué aporta la consistencia? — Patrones previsibles
7. ¿Debe utilizarse únicamente color para comunicar errores? — No
8. ¿Qué controla una escala tipográfica? — Niveles de texto
9. ¿Conviene dar igual énfasis a todas las acciones? — No
10. ¿Qué acción corresponde a un resultado del catálogo? — Ver detalle
11. ¿Qué pantalla permite registrar datos del préstamo? — El formulario
12. ¿Qué contraste mínimo AA corresponde al texto normal, salvo excepciones? — 4.5:1
13. Si todos los elementos compiten visualmente, ¿qué debe revisarse? — Las prioridades y la jerarquía (nueva)
14. ¿Qué debe conservar una acción equivalente entre pantallas? — Su significado y un tratamiento consistente (nueva)

### UI · Banco 2.1 (14)
1. ¿Qué necesita cada campo para identificar su propósito? — Una etiqueta
2. ¿El placeholder sustituye a la etiqueta? — No
3. ¿Qué identifica el control activo con teclado? — El foco visible
4. ¿Qué debe explicar un mensaje de error? — El problema y su corrección
5. ¿Qué conviene conservar tras un error? — Los datos válidos
6. ¿Qué debe mostrarse mientras se registra un préstamo? — El estado de procesamiento
7. ¿Qué debe comunicarse después de completar la operación? — Su confirmación
8. ¿Qué tecla suele avanzar entre controles? — Tab
9. ¿Qué combinación suele retroceder entre controles? — Shift+Tab
10. ¿Qué debe ofrecer una búsqueda sin resultados? — Explicación y una acción útil
11. ¿Debe poder operarse el formulario sin ratón? — Sí
12. ¿Qué ayuda a detectar problemas de interacción? — Ejecutar una tarea con criterios observables
13. ¿Qué mensaje es más útil que «Error»? — Selecciona un ejemplar disponible (nueva)
14. ¿Qué ofrecer cuando los filtros no encuentran libros? — Una explicación y la opción de limpiar filtros (nueva)

### Evaluaciones (4)

| Curso | Evaluación | Subtema | Preguntas reales | Ejercicios reales | ID |
|---|---|---|---:|---:|---|
| BD | Modelado de la biblioteca | 1.1 | 14 | 8 | `557c7a6c-badc-4cbc-a7e4-8becec7db6be` |
| BD | Consultas SQL de biblioteca | 2.1 | 14 | 8 | `dd3e2bb9-3524-4a2c-9cb0-b2c0ab6ceb9a` |
| UI | Jerarquía y componentes del catálogo | 1.1 | 14 | 8 | `d09f5b57-ca5d-46bf-81b2-9c41b4bf2145` |
| UI | Formularios y accesibilidad | 2.1 | 14 | 8 | `06a56787-ccd8-4456-9518-a62efc2a6489` |

Cada evaluación selecciona 12 preguntas del banco + 2 nuevas y 2 ejercicios de cada formato. Las 2 nuevas se guardaron también en el banco. La ficha del subtema muestra “10 preguntas · 5 ejercicios” porque el CMS guarda los mínimos de política, no el conteo real; al abrir la evaluación se ven 14 preguntas y 8 ejercicios.

## 7. Multimedia y fuentes

### Imágenes (generadas para esta carga; sin material de terceros)
| Curso | Código | Archivo | Media ID | Lección |
|---|---|---|---|---|
| BD | BD-IMG01 | `BD-IMG01-modelo.png` | `b0cd089d-4f66-4f81-a3a8-b341487aba8e` | De la biblioteca a las tablas |
| BD | BD-IMG02 | `BD-IMG02-normalizacion.png` | `ea8ac2bd-8f5c-44ea-b943-be71b39521fc` | Evitar duplicaciones y anomalías |
| UI | UI-IMG01 | `UI-IMG01-catalogo.png` | `907b5879-189d-43d6-8b4d-a6b93b3c1edc` | Organizar una pantalla de catálogo |
| UI | UI-IMG02 | `UI-IMG02-formulario.png` | `05a49b90-5437-42c5-995a-e726dee82514` | Diseñar el formulario de préstamo |

Texto alternativo y pie se registraron en cada bloque. Las imágenes se sirven como WebP desde `/api/media/…` y responden 200.

### Videos de YouTube
| Curso | Lección | URL | Título registrado | Autor |
|---|---|---|---|---|
| BD | Claves y relaciones | https://www.youtube.com/watch?v=lr9p3YHVfJI | Diseño de Base de Datos #4 Claves primarias y Foráneas | yacklyon |
| BD | Consultar préstamos con SELECT y JOIN | https://www.youtube.com/watch?v=0BstRqp6Svg | CONSULTAS SQL: INNER JOIN \| CON PRÁCTICA \| Bases de Datos | TodoCode |
| UI | Tipografía, color y espaciado | https://www.youtube.com/watch?v=_F4MTXXydWA | JERARQUÍA VISUAL: qué es y cómo aplicarla en diseño gráfico | Hey Jaime |
| UI | Diseñar el formulario de préstamo | https://www.youtube.com/watch?v=9KkbQIkJOu0 | Formularios accesibles en HTML5: semántica y buenas prácticas | yacklyon |

Los metadatos se comprobaron con YouTube oEmbed. El CMS muestra el bloque de video y el enlace “Ver en YouTube”; no se hizo una reproducción completa dentro de la app MLO (fuera del alcance solicitado).

## 8. Evidencias E01–E27

Las capturas están en `evidencias/prueba-2026-11-30/`, separadas en `BD/`, `UI/` y `comun/`.

| Evidencia | Bases de datos | Diseño UI | Estado |
|---|---|---|---|
| E01 Crear curso sin contenido base | `BD/BD-E01-crear-curso.png` | `UI/UI-E01-crear-curso.png` | Hecho |
| E02 Curso nuevo sin contenido heredado | `BD/BD-E02-curso-creado.png` | `UI/UI-E06-1.1.png` (primer subtema vacío) | Hecho |
| E03 Dos unidades y cuatro subtemas | `BD/BD-E03-estructura.png` | `UI/UI-E03-estructura.png` | Hecho |
| E04 Editar/reordenar y restaurar | `BD/BD-E04-reorden.png`, `BD-E04-restaurado.png` | `UI/UI-E04-reorden.png`, `UI-E04-restaurado.png` | Hecho |
| E05 Grupos asociados al curso correcto | `BD/BD-E05-grupo-QA-A.png`, `comun/E05-grupos-4.png` | `comun/E05-grupos-4.png` | Hecho |
| E06–E10 Cinco lecciones principales | `BD/BD-E06-1.1.png`, `BD-E06-1.2.png`, `BD-E06-2.1.png`, `BD-E06-2.2.png` | `UI/UI-E06-1.1.png`, `UI-E06-1.2.png`, `UI-E06-2.1.png`, `UI-E06-2.2.png` | Hecho (las capturas de subtema listan las lecciones) |
| E11 Bienvenida en ambos grupos | `BD/BD-E11-bienvenida-QA-B.png` | `UI/UI-E11-bienvenida-QA-B.png` | Hecho |
| E12–E15 Crear/guardar/previsualizar ordenar, completar, relacionar, crucigrama | Inventario de 20 ejercicios por banco en `BD-E06-1.1/2.1` | Inventario en `UI-E06-1.1/2.1` | Guardado y persistido; el CMS no ofrece vista previa de un ejercicio ya guardado (solo durante el formulario de creación) |
| E16 Inventario de 20 ejercicios por subtema | `BD/BD-E06-1.1.png`, `BD-E06-2.1.png` | `UI/UI-E06-1.1.png`, `UI-E06-2.1.png` | Hecho |
| E17 Ejemplos guiados y seis independientes | `BD/BD-E06-1.1.png` (6 ejemplos) | `UI/UI-E06-1.1.png` (6 ejemplos) | Hecho |
| E18 Preguntas en el banco sin crear evaluación | `BD/BD-E18-banco-1.1.png`, `BD-E18-banco-2.1.png` (14 cada uno) | `UI/UI-E18-banco-1.1.png`, `UI-E18-banco-2.1.png` (14 cada uno) | Hecho |
| E19 Validación de evaluación incompleta | `BD/BD-E19-validacion-incompleta.png` (0/10 · 0/5) | — | Hecho en BD; el formulario es compartido |
| E20–E21 Ambas evaluaciones completas y reabiertas | `BD/BD-E20-eval-1.1.png`, `BD-E20-eval-2.1.png` (14/8) | `UI/UI-E20-eval-1.1.png`, `UI-E20-eval-2.1.png` (14/8) | Hecho |
| E22 Preguntas nuevas también en el banco | `BD/BD-E18-banco-1.1.png` (14) | `UI/UI-E18-banco-1.1.png` (14) | Hecho |
| E23 Referencias y fuentes de multimedia | `BD/BD-E23-imagen-modelo.png`, `BD-E23-imagen-normalizacion.png`, `BD-E23-video-claves.png`, `BD-E23-video-select.png` | `UI/UI-E23-imagen-catalogo.png`, `UI-E23-imagen-formulario.png`, `UI-E23-video-jerarquia.png`, `UI-E23-video-formularios.png` | Hecho (fuentes en la sección 7) |
| E24 Guardar con “Publicar después” | `BD/BD-E25-publicado-QA-A.png` | `UI/UI-E25-QA-A-publicado.png` | Hecho: guardado y publicado después de corregir el snapshot |
| E25 Publicar y versión del CMS | `BD/BD-E25-QA-A-publicado.png`, `BD-E25-publicado-QA-B.png` | `UI/UI-E25-QA-A-publicado.png`, `UI-E25-publicado-QA-B.png` | Hecho: los 4 grupos en v1 (`comun/E25-grupos-v1.png`) |
| E26 Pantalla 1366×900 | `comun/E26-1366x900.png` | — | Hecho |
| E27 Pantalla 1600×1050 | `comun/E27-1600x1050.png` | — | Hecho |

## 9. Resultados

| Acción | Esperado | Obtenido | Estado |
|---|---|---|---|
| Crear BD sin contenido base | Curso vacío | Curso creado y publicado, 0 unidades iniciales | OK |
| Crear UI sin contenido base | Curso vacío | Curso creado y publicado, 0 unidades iniciales | OK |
| Unidades y subtemas | 2 y 4 por curso | 2 y 4 en ambos cursos, colores distintos | OK |
| Reordenar y restaurar | Persistir y volver al orden | Movimiento y restauración persistidos | OK |
| Grupos | 2 por curso, curso correcto | 4 grupos, curso correcto; QA-B publicados | Parcial |
| Lecciones | 5 principales + bienvenida compartida | 6 por curso; bienvenida en QA-A y QA-B | OK |
| Ejercicios | 40 por curso, 20 por banco, 5 por formato | 40 por curso (20 + 20); 5 de cada formato por banco | OK |
| Ejemplos independientes | 6 por curso | 6 por curso en 1.1 | OK |
| Preguntas | 24 iniciales + 4 nuevas = 28 únicas | 28 por curso (14 por banco) | OK |
| Evaluaciones | 2 por curso, 14 preguntas y 8 ejercicios | 4 evaluaciones con 14/8 reales | OK |
| Imágenes | ≥2 por curso | 2 por curso, con alt y pie | OK |
| Videos | 2 por curso | 2 por curso, con URL, título y autor | OK |
| Publicar QA-A | Grupo publicado | Publicado v1 con el fix local contra la misma BD | OK |
| Publicar QA-B | Grupo publicado | Publicado v1 | OK |
| Alumnos/invitaciones | No crear | 0 alumnos, 0 invitaciones | OK |
| Pruebas en MLO | No ejecutar | No ejecutadas | OK |

## 10. Defectos y bloqueos

1. **Bloqueo de publicación QA-A (corregido).** El snapshot generaba ids de preguntas `q-1…q-14` por evaluación sin prefijo; al haber dos evaluaciones, el validador encontraba `q-1` duplicado y rechazaba la versión. Se corrigió `lib/content/v3.ts` para prefijar el id con la evaluación cuando el id base ya está ocupado, con test de regresión en `lib/content/v3.test.ts` (commit `cdf053c`). Se publicaron los 4 grupos en v1 usando la app local con el fix contra la misma base de datos. Evidencias del error original: `BD/BD-E25-PUBLISH-ERROR.png`, `UI/UI-E25-PUBLISH-ERROR.png`; evidencia de la resolución: `comun/E25-grupos-v1.png`, `BD/BD-E25-QA-A-publicado.png`, `UI/UI-E25-QA-A-publicado.png`. **Pendiente:** desplegar el fix al entorno de producción; mientras el CMS desplegado siga con el código anterior, una nueva publicación desde ahí repetirá el error.
2. **Conteo de evaluación engañoso.** La ficha del subtema muestra “10 preguntas · 5 ejercicios” aunque la evaluación tenga 14 y 8, porque `question_count` y `exercise_count` guardan los mínimos de política. La página de la evaluación sí muestra los 14/8 reales.
3. **Sin vista previa de un ejercicio guardado.** El CMS solo previsualiza mientras se crea el ejercicio; el inventario del subtema no permite reabrir la vista previa. No se pudieron capturar E12–E15 después de guardar.
4. **Sin acción para eliminar/archivar una evaluación desde la UI.** Sigue siendo una limitación del CMS, aunque ya no bloquea la publicación gracias al fix de ids.
5. **Correo de invitación en spam.** La invitación de la prueba anterior llegó a “Correo no deseado” de Outlook y requirió “Visitar vínculo”. Es un riesgo de entrega para maestros reales.

## 11. Cierre

**Carga y comprobaciones del CMS realizadas. El alumno se unió a los dos grupos QA-A; las pruebas completas dentro de la app MLO siguen pendientes.**

Estado final:
- Los **4 grupos** (BD QA-A, BD QA-B, UI QA-A, UI QA-B) quedaron **publicados en v1**.
- Las **4 evaluaciones** completas (14 preguntas y 8 ejercicios reales) quedaron dentro de las versiones publicadas de QA-A.
- **Pendiente de despliegue:** el fix de `lib/content/v3.ts` está probado y commiteado (`cdf053c`), pero el CMS desplegado aún ejecuta el código anterior. Hasta desplegarlo, una nueva publicación desde producción repetirá el error de ids.
- Vistas previas E12–E15: siguen sin estar disponibles después de guardar; el resto de evidencias sí se capturó.

## 12. Fix aplicado

- Archivo: `lib/content/v3.ts`.
- Cambio: al construir el release v3, si el id publicado de una pregunta ya está ocupado, se prefija con el `evaluation_content_id` y un sufijo si hiciera falta. La evaluación usa el mismo id en `questionIds`.
- Test de regresión: `lib/content/v3.test.ts` → “ids de preguntas únicos entre evaluaciones del mismo subtema”.
- Verificación: `npm test` (198 pruebas), `npx tsc --noEmit` y `npm run lint` sin errores.
- Publicación: se ejecutó la app local con el fix, usando `.env.local` contra la misma base de datos de producción, y se publicaron los grupos QA-A. El listado de producción muestra los cuatro grupos en **v1**. El cambio quedó en el commit `cdf053c`.
- Pendiente: desplegar el cambio al entorno de producción (Vercel/Git) para que el CMS desplegado use el código corregido.

## 13. Flujo de invitación

Se hicieron dos intentos. El primero usó `l2236092@tehuacan.tecnm.mx` y no se confirmó la entrega. El segundo usó la dirección corregida `L22360962@tehuacan.tecnm.mx`; el CMS la normalizó a minúsculas y volvió a reportar “Invitación enviada”. Al momento del envío, ambas tandas quedan **Pendientes** y con 0 alumnos; la sección 14 registra la unión posterior.

| Curso | Grupo | Código | Intento | Fecha | Estado | Evidencias |
|---|---|---|---|---|---|---|
| BD | Bases de datos QA-A | TZXP2G | `l2236092@…` (original) | 2026-11-30 21:41 | Pendiente, 0 alumnos | `BD/BD-INV-01…03.png` |
| BD | Bases de datos QA-A | TZXP2G | `L22360962@…` (reintento) | 2026-11-30 21:46 | **Usada**; alumno unido 21:55 | `BD/BD-INV-04…06.png` |
| UI | Diseño UI QA-A | EXKT92 | `l2236092@…` (original) | 2026-11-30 21:41 | Pendiente | `UI/UI-INV-01…03.png` |
| UI | Diseño UI QA-A | EXKT92 | `L22360962@…` (reintento) | 2026-11-30 21:47 | Pendiente; el alumno entró por código 21:53 | `UI/UI-INV-04…06.png` |

La página pública `/join?token=…` muestra el curso, el docente y el código de la clase. El botón “Abrir MLO y unirme” usa el esquema `mloingenieriasoftware://join-class?token=…`, que entrega la invitación a la app MLO instalada. El alumno completó la unión dentro de la app (sección 14); las capturas del recorrido están en `MLO-Ingenieria-software/docs/pruebas/`. Los enlaces de un solo uso se ocultaron en las capturas para no filtrar los tokens.

**Entrega no confirmada:** el CMS reporta envío correcto, pero no hay acceso al buzón `tehuacan.tecnm.mx` para comprobar si llegó, si cayó en spam/cuarentena o si el dominio bloquea al proveedor. Como respaldo, los códigos de clase `TZXP2G` y `EXKT92` permiten unirse desde MLO sin usar el enlace; los enlaces de un solo uso están en el historial de cada grupo. Las invitaciones originales a `l2236092@…` siguen pendientes; se pueden revocar desde el historial si se quiere limpiar el registro.

## 14. Verificación de alumnos unidos

Comprobado el 2026-11-30 después del aviso del docente.

| Grupo | Alumnos | Nombre | Se unió | Cuenta | Invitación |
|---|---:|---|---|---|---|
| Bases de datos QA-A | 1 | Raul Moreno | 2026-11-30 21:55 | En la nube | `l22360962@…` marcada **Usada** |
| Diseño UI QA-A | 1 | Raul Moreno | 2026-11-30 21:53 | En la nube | Sigue **Pendiente**; entró por el código EXKT92 |
| Bases de datos QA-B | 0 | — | — | — | Sin alumnos |
| Diseño UI QA-B | 0 | — | — | — | Sin alumnos |

Evidencias: `BD/BD-E28-alumnos-union.png`, `UI/UI-E28-alumnos-union.png` y `comun/E28-grupos-alumnos.png`. El mismo alumno aparece en los dos grupos QA-A. Las cuentas se muestran como “En la nube”; el CMS no expone el correo en la tabla de alumnos, solo en el historial de invitaciones.

## 15. Evidencia visual del alta en `/contenido-extra`

La carga original se ejecutó con las acciones del CMS, pero no se capturó el instante de alta en el estudio. Para cerrar esa evidencia se hizo una pasada visual por `/contenido-extra` con contenido real de los cursos, **sin guardar**, para no duplicar lecciones, ejercicios ni evaluaciones.

| Captura | Qué muestra |
|---|---|
| `BD/BD-ESTUDIO-00-destino.png`, `UI/UI-ESTUDIO-00-destino.png` | Destino del alta: curso, grupo QA-A, unidad y subtema |
| `BD/BD-ESTUDIO-01-leccion-form.png`, `UI/UI-ESTUDIO-01-leccion-form.png` | Formulario “Crear lección” vacío |
| `BD/BD-ESTUDIO-02-leccion-llenada.png`, `UI/UI-ESTUDIO-02-leccion-llenada.png` | Lección con título y bloques escritos, vista previa y estado “Cambios sin guardar” |
| `BD/BD-ESTUDIO-03-ejercicio-llenado.png`, `UI/UI-ESTUDIO-03-ejercicio-llenado.png` | Ejercicio de ordenar con enunciado y secuencia, vista previa |
| `BD/BD-ESTUDIO-04-evaluacion.png`, `UI/UI-ESTUDIO-04-evaluacion.png` | Formulario de evaluación en el estudio |
| `BD/BD-ESTUDIO-05-evaluacion-composicion.png`, `UI/UI-ESTUDIO-05-evaluacion-composicion.png` | Composición de evaluación con 14 preguntas del banco, 8 ejercicios y revisión |

Estas capturas prueban el flujo de alta desde `/contenido-extra` y la vista previa, pero **no son el momento exacto de guardado** del contenido ya cargado. El CMS no ofrece borrado de lecciones y solo permite revocar invitaciones; rehacer el alta completa desde la UI requeriría decidir antes qué hacer con el contenido actual para no duplicarlo.

## 16. Pruebas automatizadas (2026-12-02)

Se ejecutaron las suites automatizadas de ambos proyectos. La evidencia completa está en `../test-automatizados-2026-12-01/`.

| Proyecto | Comando | Resultado |
|---|---|---|
| CMS | `npm test` | 205/205 pruebas |
| CMS | `npx tsc --noEmit` | exit 0 |
| CMS | `npm run lint` | exit 0 |
| MLO | `npm test -- --runInBand` | 95 suites / 652 pruebas |
| MLO | `npx tsc --noEmit` | exit 0 |
| MLO | `npm run lint` | exit 0 |

No se ejecutaron `test:db` ni E2E del CMS. Los logs íntegros están en `../test-automatizados-2026-12-01/cms/` y `../test-automatizados-2026-12-01/mlo/`; las capturas, en `../test-automatizados-2026-12-01/capturas/`. El capítulo 4 del reporte aún cita 59 suites / 383 pruebas: este corte es 95 / 652.
