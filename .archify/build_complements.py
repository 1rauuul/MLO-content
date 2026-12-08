from pathlib import Path
from datetime import datetime
import json
import subprocess
import os

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.archify' / ('complementos-mlo-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
OUT.mkdir()
REPO = {'url': 'https://github.com/1rauuul/MLO-content.git', 'revision': '13cde614ce7ff932032b94409797c4ef5abcf098'}


def src(path, a, b):
    return {'path': path, 'line': a, 'end_line': b}


def meta(title, slug):
    return {'title': title, 'locale': 'es', 'output': (OUT / (slug + '.html')).relative_to(ROOT).as_posix(), 'quality_profile': 'showcase', 'repository': REPO}


def card(title, *items, dot='cyan'):
    return {'dot': dot, 'title': title, 'items': list(items)}


def write(slug, data):
    (OUT / (slug + '.json')).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


contract = 'docs/contracts/mlo-v3.md'
validator = 'lib/content/contract-v3.ts'
nodes = []
for ident, parent, label, sublabel, sources in [
    ('course', None, 'Curso', 'Ámbito del catálogo', [src(contract, 87, 111)]),
    ('unit', 'course', 'Unidad', 'number + position', [src(contract, 123, 145)]),
    ('topic', 'unit', 'Subtema', 'unitId · contenedor común', [src(contract, 147, 168), src(validator, 409, 421)]),
    ('lesson', 'topic', 'Lecciones', 'Lectura · topicId', [src(contract, 170, 203)]),
    ('example', 'topic', 'Ejemplos', 'Guiados · topicId', [src(contract, 309, 325)]),
    ('exercise', 'topic', 'Ejercicios', 'Práctica · topicId', [src(contract, 270, 307)]),
    ('evaluation', 'topic', 'Evaluaciones', 'topicId · preguntas y ejercicios', [src(contract, 205, 236), src(validator, 448, 466)]),
    ('question', 'evaluation', 'Preguntas', 'evaluationId', [src(validator, 469, 479)]),
]:
    node = {'id': ident, 'label': label, 'sublabel': sublabel, 'sources': sources}
    if parent:
        node['parent'] = parent
    nodes.append(node)
write('jerarquia-pedagogica', {
    'schema_version': 1, 'diagram_type': 'tree',
    'meta': meta('CMS y MLO · jerarquía pedagógica v3', 'jerarquia-pedagogica'),
    'layout': {'direction': 'right'}, 'nodes': nodes,
    'cards': [
        card('Cómo leer el árbol', 'Las ramas expresan pertenencia conceptual del contenido intercambiado; no son tablas físicas ni llamadas de red.', 'Una colección puede estar vacía. Los ejemplos, ejercicios y evaluaciones pertenecen al subtema; las lecciones contienen lectura.'),
        card('Relaciones que no son un árbol', 'Una evaluación puede reutilizar ejercicios de su mismo subtema mediante exerciseIds. Esa referencia no cambia la pertenencia del ejercicio.', 'Referencias y avisos son recursos transversales del release. Consulta docs/contracts/mlo-v3.md:205–236 y 327–364.', dot='amber'),
        card('Curso y grupo', 'El grupo puede añadir su propia jerarquía y recursos a unidades o subtemas del curso. No reemplaza el contenido del curso.', 'additions[] agrega bloques al final de lecciones del curso; la composición aplica primero el release de curso referenciado y luego el de grupo (contrato:488–531).', dot='violet'),
    ],
})

auth = 'lib/student-auth.ts'
login_route = 'app/api/mlo/v3/auth/login/route.ts'
classes_route = 'app/api/mlo/v3/students/me/classes/route.ts'
participants = [
    {'id': 'mlo', 'type': 'external', 'label': 'MLO', 'sublabel': 'Cliente de la API', 'sources': [src(contract, 1, 18), src(login_route, 21, 54)]},
    {'id': 'api', 'type': 'backend', 'label': 'API v3', 'sublabel': 'Rutas y consulta', 'sources': [src(login_route, 21, 69), src(classes_route, 13, 24), src('lib/student-classes.ts', 10, 41)]},
    {'id': 'auth', 'type': 'security', 'label': 'Identidad', 'sublabel': 'Servicio del CMS', 'sources': [src(auth, 338, 405), src(auth, 141, 148), src(auth, 460, 471)]},
    {'id': 'db', 'type': 'database', 'label': 'PostgreSQL', 'sublabel': 'Cuentas y sesiones', 'sources': [src(auth, 350, 380), src(auth, 141, 148), src('lib/student-classes.ts', 12, 35)]},
]
steps = [
    ('login', 'mlo', 'api', 'POST /auth/login', 'emphasis', 'Prefijo /api/mlo/v3. La API limita intentos por IP y global antes de loginStudent.'),
    ('login_service', 'api', 'auth', 'loginStudent(usuario, clave)', 'security', None),
    ('credentials', 'auth', 'db', 'Consultar intentos y cuenta', 'default', None),
    ('credentials_result', 'db', 'auth', 'Contador + hash de contraseña', 'return', 'El servicio compara la contraseña. Si falla, registra el intento y devuelve invalid_credentials.'),
    ('session', 'auth', 'db', 'Guardar token_hash + caducidad', 'security', 'Solo con credenciales válidas y sin bloqueo por intentos. El token se genera en el servidor.'),
    ('session_result', 'db', 'auth', 'Sesión guardada', 'return', None),
    ('identity_result', 'auth', 'api', 'token + identidad del alumno', 'return', None),
    ('login_result', 'api', 'mlo', '200 · token + student', 'return', None),
    ('classes', 'mlo', 'api', 'GET /students/me/classes', 'emphasis', 'Petición posterior, con Authorization: Bearer <token>.'),
    ('resolve', 'api', 'auth', 'resolveStudentKey(request)', 'security', None),
    ('check_session', 'auth', 'db', 'Buscar hash + sesión vigente', 'security', None),
    ('check_result', 'db', 'auth', 'Identidad de la sesión', 'return', None),
    ('resolve_result', 'auth', 'api', 'externalKey autorizado', 'return', 'Si no se resuelve identidad, la ruta devuelve 401. El caso legacy sin Bearer se describe debajo.'),
    ('memberships', 'api', 'db', 'Consultar membresías activas', 'default', None),
    ('memberships_result', 'db', 'api', 'Grupos no archivados', 'return', None),
    ('classes_result', 'api', 'mlo', '200 · { classes }', 'return', None),
]
messages = []
y = 170
for ident, a, b, label, variant, note in steps:
    message = {'id': ident, 'from': a, 'to': b, 'y': y, 'label': label, 'variant': variant}
    if note:
        message['note'] = note
    messages.append(message)
    y += 100 if note else 48
write('sesion-alumno', {
    'schema_version': 1, 'diagram_type': 'sequence',
    'meta': meta('Alumno · inicio de sesión y petición autenticada', 'sesion-alumno'),
    'participants': participants, 'messages': messages,
    'cards': [
        card('Identificación remota', 'La vista describe el camino exitoso del servidor y dos peticiones separadas. No especifica cómo MLO almacena el token en el dispositivo.', 'El token es opaco: PostgreSQL guarda su hash y vencimiento. No se representa JWT ni Supabase Auth.'),
        card('Errores y alternativa legacy', 'Login devuelve 401 por credenciales incorrectas y 429 por límites de intentos. La consulta de clases devuelve 401 cuando no resuelve identidad.', 'X-MLO-Student-Key solo se admite sin Bearer y para una identidad sin cuenta remota. Un Bearer inválido no cae a esa alternativa (lib/student-auth.ts:460–471).', dot='amber'),
        card('Sesión docente y cierre', 'El panel docente usa otra sesión: cookie HttpOnly y tabla sessions (lib/auth.ts:17–45). No comparte la sesión del alumno.', 'POST /auth/logout elimina la sesión por hash del token y devuelve 204 (lib/student-auth.ts:495–499; app/api/mlo/v3/auth/logout/route.ts:12–14).', dot='violet'),
    ],
})

workflow_nodes = [
    ('configure', 'teacher', 0, 'frontend', 'Crear grupo', 'Seleccionar curso y cupo', [src('lib/actions/classes.ts', 61, 84)]),
    ('register', 'cms', 0, 'database', 'Registrar grupo', 'Código + ámbito propio', [src('lib/actions/classes.ts', 87, 105)]),
    ('publish_request', 'teacher', 1, 'frontend', 'Publicar grupo', 'Docente dueño o admin', [src('lib/actions/classes.ts', 389, 403)]),
    ('published', 'cms', 1, 'backend', 'Guardar release', 'Curso previo + validación', [src('lib/classes.ts', 589, 605), src('lib/classes.ts', 978, 988)]),
    ('share', 'teacher', 2, 'external', 'Comunicar código', 'Coordinación del docente', [src('app/(panel)/grupos/[id]/page.tsx', 223, 237)]),
    ('join', 'student', 2, 'frontend', 'Solicitar ingreso', 'Código + identidad + nombre', [src('app/api/mlo/v3/classes/[code]/join/route.ts', 37, 63)]),
    ('validate', 'cms', 3, 'security', 'Validar ingreso', 'Grupo, cupo y membresías', [src('lib/classes.ts', 389, 442), src('app/api/mlo/v3/classes/[code]/join/route.ts', 26, 55)]),
    ('grant', 'cms', 4, 'database', 'Conceder acceso', 'Membresía + course_access', [src('lib/classes.ts', 444, 457)]),
    ('preview', 'student', 4, 'frontend', 'Recibir confirmación', 'joined + grupo + curso', [src('app/api/mlo/v3/classes/[code]/join/route.ts', 65, 86)]),
]
wnodes = [{'id': ident, 'lane': lane, 'col': col, 'type': kind, 'label': label, 'sublabel': sub, 'sources': sources} for ident, lane, col, kind, label, sub, sources in workflow_nodes]
edge_data = [
    ('configure', 'register', 'Sesión autorizada'),
    ('register', 'publish_request', 'Grupo creado'),
    ('publish_request', 'published', 'Publicación válida'),
    ('published', 'share', 'Grupo publicado'),
    ('share', 'join', 'Entrega manual'),
    ('join', 'validate', 'POST /join'),
    ('validate', 'grant', 'Ingreso nuevo válido'),
    ('grant', 'preview', 'Commit + respuesta'),
]
write('recorrido-docente-alumno', {
    'schema_version': 2, 'diagram_type': 'workflow',
    'meta': {**meta('Docente y alumno · publicación e ingreso al grupo', 'recorrido-docente-alumno'), 'legend': {'mode': 'hidden'}},
    'lanes': [{'id': 'teacher', 'label': 'Docente · panel web'}, {'id': 'cms', 'label': 'CMS · servidor y API'}, {'id': 'student', 'label': 'Alumno · cliente MLO'}],
    'mainPath': [n['id'] for n in wnodes], 'nodes': wnodes,
    'edges': [{'id': a + '_' + b, 'from': a, 'to': b, 'label': label} for a, b, label in edge_data],
    'cards': [
        card('Precondición y alcance', 'El recorrido parte de un curso disponible. Crear curso ya invoca publicación; si falla, se elimina el alta (lib/actions/content.ts:90–106).', 'Comunicar el código es una acción humana usando el código visible del grupo; no se afirma que el CMS lo envíe automáticamente.'),
        card('Ingreso condicionado', 'Camino exitoso de una nueva membresía. Se requiere grupo publicado, no archivado, cupo disponible y ausencia de otra membresía activa en el mismo curso.', 'Una membresía ya activa se reutiliza antes de esas comprobaciones. Identidad o nombre inválido: 400; grupo sin publicar: 409; límites: 429; otros rechazos: 404.', dot='amber'),
        card('Después del ingreso', 'La respuesta confirma la membresía y describe grupo y curso. La descarga posterior es otra operación; no ocurre por compartir el código.', 'Consulta integracion-api.html del conjunto original para ver descubrimiento y descarga; contenido-estados.html explica la aplicación del contenido.', dot='violet'),
    ],
})

(OUT / 'origen.json').write_text(json.dumps({'reviewed_artifacts': '.archify/architecture-mlo-cms-20261130-230734', 'thread_read': False, 'thread_read_limitation': 'read_thread no disponible entre las herramientas de esta sesión', 'repository': REPO, 'new_diagrams': ['jerarquia-pedagogica', 'sesion-alumno', 'recorrido-docente-alumno']}, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print(OUT)
