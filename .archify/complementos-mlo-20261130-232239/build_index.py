from pathlib import Path
from datetime import datetime
import hashlib
import html
import json
import os

OUT = Path(__file__).resolve().parent
ORIGINAL = OUT.parent / 'architecture-mlo-cms-20261130-230734'
GROUPS = [
    ('01', 'Visión general y modelo pedagógico', [
        (ORIGINAL, 'arquitectura', 'Arquitectura conjunta', 'Componentes del CMS, API v3, cliente MLO y medios.'),
        (OUT, 'jerarquia-pedagogica', 'Jerarquía pedagógica', 'Curso → unidad → subtema; lecturas y actividades independientes.'),
        (ORIGINAL, 'mlo-mvvm', 'Arquitectura interna de MLO', 'Vistas, ViewModels, proveedores, repositorios y SQLite.'),
        (ORIGINAL, 'operacion', 'Operación y despliegue', 'Dependencias de ejecución y configuración; no inventario de servicios en vivo.'),
    ]),
    ('02', 'Procesos, identidad e integración', [
        (OUT, 'recorrido-docente-alumno', 'Recorrido docente–alumno', 'Carriles de responsabilidades para publicar un grupo y habilitar el ingreso.'),
        (OUT, 'sesion-alumno', 'Inicio de sesión del alumno', 'Credenciales, token opaco, sesión remota y petición autenticada.'),
        (ORIGINAL, 'publicacion', 'Publicación del curso', 'Autorización, composición, validación y persistencia del snapshot.'),
        (ORIGINAL, 'integracion-api', 'Secuencia de la API v3', 'Ingreso al grupo, descubrimiento y descarga del release del curso.'),
        (ORIGINAL, 'contenido-estados', 'Estados de actualización', 'Detección, confirmación, bloqueo por actividad y aplicación de contenido.'),
        (ORIGINAL, 'progreso', 'Progreso y restauración', 'Respaldo, transporte y restauración del progreso por cuenta.'),
    ]),
    ('03', 'Persistencia y versiones del esquema', [
        (ORIGINAL, 'db-cms', 'Base de datos del CMS', 'Esquema físico reconstruido de las migraciones confirmadas.'),
        (ORIGINAL, 'db-mlo', 'SQLite confirmado · v25', 'Esquema fijado al commit de MLO; conserva la versión de referencia.'),
        (ORIGINAL, 'db-mlo-actual', 'SQLite local · v26', 'Cambios locales preservados por el trabajo original en un snapshot aislado.'),
    ]),
]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def receipt(folder, slug):
    artifact = folder / (slug + '.html')
    candidate = folder / (slug + '.json')
    artifact_hash = digest(artifact)
    candidate_hash = digest(candidate)
    matching = []
    for path in folder.rglob(slug + '.finalize-summary.json'):
        data = json.loads(path.read_text(encoding='utf8'))
        if data.get('artifact', {}).get('sha256') == artifact_hash and data.get('specification', {}).get('sha256') == candidate_hash:
            matching.append((path.stat().st_mtime_ns, path, data))
    if not matching:
        raise RuntimeError('No existe comprobación vigente para ' + slug)
    _, path, data = max(matching)
    if not data.get('ok') or any(data.get('gates', {}).get(gate) != 'pass' for gate in ['validate', 'deliver', 'check', 'browser-check']):
        raise RuntimeError('Comprobación pendiente para ' + slug)
    return path, data


def link(path):
    return html.escape(os.path.relpath(path, OUT).replace('\\', '/'), quote=True)


sections = []
review = {'reviewed_at_local': datetime.now().isoformat(timespec='seconds'), 'thread_content_read': False, 'review_basis': 'Archivos locales, fuentes del repositorio y recibos vigentes; read_thread no disponible.', 'artifacts': []}
for number, title, entries in GROUPS:
    rows = []
    for folder, slug, label, purpose in entries:
        rpath, data = receipt(folder, slug)
        is_new = folder == OUT
        review['artifacts'].append({'name': slug, 'new': is_new, 'artifact': str(folder / (slug + '.html')), 'receipt': str(rpath), 'sha256': data['artifact']['sha256'], 'candidate_sha256': data['specification']['sha256'], 'gates': data['gates'], 'repositoryReferences': data.get('repositoryReferences'), 'visual_review': 'Capturas inspeccionadas para el complemento' if is_new else 'No se hizo inspección visual adicional del original'})
        rows.append(f'<tr><th scope="row"><a href="{link(folder / (slug + ".html"))}">{html.escape(label)}</a>{" <span class=badge>Nuevo</span>" if is_new else ""}</th><td>{html.escape(purpose)}</td><td><a class="check" href="{link(rpath)}" aria-label="Comprobaciones de {html.escape(label, quote=True)}">Verificado ↗</a></td></tr>')
    sections.append(f'<section aria-labelledby="section-{number}"><h2 id="section-{number}"><span>{number}</span>{title}</h2><div class="table-wrap"><table><thead><tr><th>Diagrama</th><th>Qué responde</th><th>Comprobación</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div></section>')

page = '''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CMS y MLO · documentación visual</title>
<style>
:root{color-scheme:light dark;--paper:#f7f8fa;--surface:#fff;--ink:#162a35;--muted:#50616b;--rule:#d8e0e5;--accent:#086c65}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:1120px;margin:auto;padding:56px 28px 64px}.eyebrow{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);font-weight:700}h1{font-size:clamp(30px,5vw,48px);line-height:1.13;letter-spacing:-.035em;margin:12px 0 18px;max-width:830px}.lead{font-size:20px;max-width:850px}a{color:var(--accent);text-underline-offset:4px}a:focus-visible{outline:3px solid currentColor;outline-offset:4px}.summary{border-left:4px solid var(--accent);padding:2px 20px;margin:28px 0 42px;max-width:930px}.summary p{margin:8px 0}section{margin:36px 0 44px}h2{font-size:23px;line-height:1.3}h2 span{font-size:13px;color:var(--muted);margin-right:14px;font-weight:500}.table-wrap{overflow:auto;border:1px solid var(--rule);border-radius:6px;background:var(--surface)}table{width:100%;border-collapse:collapse;text-align:left}thead{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}td,th{padding:16px 18px;border-bottom:1px solid var(--rule);vertical-align:top}tbody th{font-size:15px;width:31%;font-weight:650}tbody td{font-size:14px}tbody tr:last-child>*{border-bottom:0}.badge{display:inline-block;margin-left:7px;color:var(--accent);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.check{white-space:nowrap;font-size:12px}aside{border-top:1px solid var(--rule);padding-top:20px;color:var(--muted);font-size:14px}code{font-size:.9em;overflow-wrap:anywhere}footer{font-size:12px;color:var(--muted);margin-top:30px}@media(prefers-color-scheme:dark){:root{--paper:#111a20;--surface:#16232b;--ink:#e3edf1;--muted:#a5b7c0;--rule:#31434d;--accent:#87d3bc}}@media(max-width:640px){main{padding:30px 18px}td,th{padding:12px}table{min-width:600px}.lead{font-size:18px}}@media print{main{padding:0;max-width:none}body{background:white;color:#162a35}.table-wrap{overflow:visible}table{min-width:0}section{break-inside:avoid}a{color:inherit}}
</style></head><body><main>
<p class="eyebrow">MLO Teachers + MLO · revisión y complementos</p><h1>Un recorrido por la documentación visual de ambos proyectos</h1>
<p class="lead">El conjunto cubre estructura, publicación, integración y persistencia. Se añadieron tres vistas para explicar la jerarquía pedagógica, las responsabilidades de docente y alumno, y la sesión remota del alumno.</p>
<div class="summary"><p><strong>13 diagramas:</strong> diez del conjunto original y tres complementos. Todos tienen comprobaciones automáticas aprobadas y referencias de repositorio verificadas para sus archivos actuales.</p><p><strong>Regla central de v3:</strong> lecciones, ejemplos, ejercicios y evaluaciones pertenecen al subtema. El árbol conceptual explica esa pertenencia; los ERD muestran las relaciones SQL declaradas.</p></div>
SECTIONS
<aside><p><strong>Resultado de la revisión.</strong> Se revisó la cobertura de las diez especificaciones locales y sus comprobaciones vigentes, y se contrastaron los puntos de integración y los nuevos diagramas con fuentes del código. Las tres vistas nuevas también se inspeccionaron en capturas de navegador. Los originales se conservaron sin cambios.</p>
<p><strong>Versiones de referencia.</strong> CMS: <code>13cde614ce7ff932032b94409797c4ef5abcf098</code>. MLO confirmado: <code>f050f04ae9d0c634caf14e266cee761c4d8424ec</code>. El diagrama SQLite v26 del conjunto original utiliza un snapshot independiente del esquema local; no sustituye el commit de MLO ni demuestra que todos los cambios locales estén integrados.</p>
<p><strong>Procedencia.</strong> El chat enlazado no pudo leerse porque <code>read_thread</code> no está disponible en esta sesión. La revisión se basa en archivos locales y fuentes verificadas. <a href="revision.json">Registro de revisión y comprobaciones</a>.</p></aside>
<footer>Artefactos HTML locales · leer de arriba hacia abajo o abrir directamente la vista de interés.</footer>
</main></body></html>'''.replace('SECTIONS', ''.join(sections))
(OUT / 'index.html').write_text(page, encoding='utf8')
(OUT / 'revision.json').write_text(json.dumps(review, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
print(json.dumps({'index': str(OUT / 'index.html'), 'originals': sum(not x['new'] for x in review['artifacts']), 'complements': sum(x['new'] for x in review['artifacts']), 'checks': 'pass'}, ensure_ascii=False))
