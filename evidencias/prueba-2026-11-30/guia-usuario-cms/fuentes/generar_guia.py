from pathlib import Path
from datetime import date
import json

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image

ROOT = Path(__file__).resolve().parents[4]
EVID = ROOT / 'evidencias/prueba-2026-11-30'
OUT = Path(__file__).resolve().parents[1]
OUT.mkdir(parents=True, exist_ok=True)
DOCX = OUT / 'Guia_de_usuario_CMS_MLO_v1_1.docx'

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin, sec.bottom_margin = Inches(.65), Inches(.65)
sec.left_margin, sec.right_margin = Inches(.75), Inches(.75)
sec.header_distance, sec.footer_distance = Inches(.28), Inches(.3)
styles = doc.styles
for style in styles:
    # Eliminar la regla azul que puede heredar el estilo Title del runtime.
    for border in list(style._element.iter(qn('w:pBdr'))):
        border.getparent().remove(border)
for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Heading 3', 'Caption', 'List Bullet', 'List Number']:
    s = styles[name]
    s.font.name = 'Arial'
    s.font.color.rgb = RGBColor(0, 0, 0)
    s._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:hAnsi'), 'Arial')
styles['Normal'].font.size = Pt(11)
styles['Normal'].paragraph_format.space_after = Pt(7)
styles['Normal'].paragraph_format.line_spacing = 1.08
styles['Normal'].paragraph_format.widow_control = True
for name, size in [('Heading 1', 19), ('Heading 2', 12.5), ('Heading 3', 11.5)]:
    styles[name].font.size = Pt(size)
    styles[name].font.bold = True
    styles[name].paragraph_format.space_before = Pt(9)
    styles[name].paragraph_format.space_after = Pt(8)
    styles[name].paragraph_format.keep_with_next = True
styles['Title'].font.size = Pt(31)
styles['Title'].font.bold = True
styles['Title'].paragraph_format.space_after = Pt(13)
styles['Subtitle'].font.size = Pt(14)
styles['Subtitle'].font.italic = False
for name in ['Title', 'Subtitle']:
    for spacing in list(styles[name]._element.iter(qn('w:spacing'))):
        if spacing.getparent().tag == qn('w:rPr'):
            spacing.getparent().remove(spacing)
styles['Caption'].font.size = Pt(9)
styles['Caption'].font.italic = False
styles['Caption'].paragraph_format.space_after = Pt(8)
styles['Caption'].paragraph_format.line_spacing = 1.0
doc.core_properties.title = 'Guía de usuario del CMS MLO'
doc.core_properties.subject = 'Operación del CMS para docentes y preparación de pruebas'
doc.core_properties.author = 'MLO'
doc.core_properties.keywords = 'CMS, MLO, manual, docentes, contenido, evaluación'

hp = sec.header.paragraphs[0]
hp.text = 'MLO  /  Guía de usuario del CMS'
hp.runs[0].font.size = Pt(8)
fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
rr = fp.add_run('Edición para pruebas  |  ')
rr.font.size = Pt(8)
for fld, tail in [('PAGE', ' de '), ('NUMPAGES', '')]:
    r = fp.add_run()
    f = OxmlElement('w:fldSimple'); f.set(qn('w:instr'), fld)
    r._r.addnext(f)
    if tail: fp.add_run(tail).font.size = Pt(8)

figures, chapters = [], []

def p(text, boldlead=None):
    x = doc.add_paragraph()
    if boldlead:
        x.add_run(boldlead).bold = True
        x.add_run(text)
    else: x.add_run(text)
    return x

def h(text):
    return doc.add_paragraph(text, 'Heading 2')

def bullets(items):
    for t in items:
        x = doc.add_paragraph(t, 'List Bullet')
        x.paragraph_format.space_after = Pt(4)

def steps(items):
    for i, t in enumerate(items, 1):
        x = doc.add_paragraph()
        x.paragraph_format.left_indent = Inches(.23)
        x.paragraph_format.first_line_indent = Inches(-.23)
        x.paragraph_format.space_after = Pt(5)
        x.add_run(f'{i}. ').bold = True
        x.add_run(t)

def table(headers, rows, widths):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for c, w in zip(t.columns, widths): c.width = Inches(w)
    for cell, text in zip(t.rows[0].cells, headers): cell.text = text
    for row in rows:
        cells = t.add_row().cells
        for c, text in zip(cells, row): c.text = str(text)
    for ri, row in enumerate(t.rows):
        trpr = row._tr.get_or_add_trPr()
        cant = OxmlElement('w:cantSplit'); trpr.append(cant)
        if ri == 0:
            repeat = OxmlElement('w:tblHeader'); trpr.append(repeat)
        for ci, cell in enumerate(row.cells):
            cell.width = Inches(widths[ci])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            pr = cell._tc.get_or_add_tcPr()
            sh = OxmlElement('w:shd'); sh.set(qn('w:fill'), '20374B' if ri == 0 else ('F2F5F7' if ri % 2 == 0 else 'FFFFFF')); pr.append(sh)
            borders = OxmlElement('w:tcBorders')
            for edge in ['top', 'left', 'bottom', 'right']:
                z = OxmlElement('w:' + edge); z.set(qn('w:val'), 'single'); z.set(qn('w:sz'), '4'); z.set(qn('w:color'), 'D9D9D9'); borders.append(z)
            pr.append(borders)
            mar = OxmlElement('w:tcMar')
            for edge, val in [('top', '85'), ('bottom', '85'), ('left', '105'), ('right', '105')]:
                z = OxmlElement('w:' + edge); z.set(qn('w:w'), val); z.set(qn('w:type'), 'dxa'); mar.append(z)
            pr.append(mar)
            for para in cell.paragraphs:
                para.paragraph_format.space_after = Pt(1)
                para.paragraph_format.line_spacing = 1.02
                for run in para.runs:
                    run.font.size = Pt(10)
                    run.font.bold = ri == 0
                    run.font.color.rgb = RGBColor(255, 255, 255) if ri == 0 else RGBColor(0, 0, 0)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)
    return t

def figure(relative, caption, crop=None, width=7, maxheight=3.8, external=False):
    path = ROOT / relative if external else EVID / relative
    with Image.open(path) as im: iw, ih = im.size
    if crop is None: crop = (0, 0, iw, ih)
    x0, y0, x1, y1 = crop
    cw, ch = x1-x0, y1-y0
    w = min(width, maxheight * cw/ch)
    ht = w * ch/cw
    q = doc.add_paragraph()
    q.paragraph_format.space_after = Pt(3)
    q.paragraph_format.keep_with_next = True
    q.alignment = WD_ALIGN_PARAGRAPH.CENTER
    inline = q.add_run().add_picture(str(path), width=Inches(w), height=Inches(ht))
    # La ventana se define en Word; el archivo de evidencia original se conserva íntegro.
    pic = inline._inline.graphic.graphicData.pic
    fill = pic.blipFill
    rect = OxmlElement('a:srcRect')
    for key, val in [('l', x0/iw), ('t', y0/ih), ('r', (iw-x1)/iw), ('b', (ih-y1)/ih)]:
        rect.set(key, str(round(val*100000)))
    fill.insert(1, rect)
    inline._inline.docPr.set('descr', caption)
    inline._inline.docPr.set('title', caption)
    n = len(figures)+1
    doc.add_paragraph(f'Figura {n}. {caption}', 'Caption')
    figures.append({'numero': n, 'archivo': str(path.relative_to(ROOT)).replace('\\', '/'), 'descripcion': caption, 'ventana_px': crop})

def chapter(_legacy_number, title):
    number = len(chapters) + 1
    doc.add_page_break()
    heading = doc.add_paragraph(f'{number}  {title}', 'Heading 1')
    bookmark = OxmlElement('w:bookmarkStart'); bookmark.set(qn('w:id'), str(number)); bookmark.set(qn('w:name'), f'cap_{number}')
    heading._p.insert(0, bookmark)
    end = OxmlElement('w:bookmarkEnd'); end.set(qn('w:id'), str(number)); heading._p.append(end)
    chapters.append((number, title))

def outcome(text):
    p(text, 'Resultado esperado. ')

# Portada con orientación útil, sin credenciales ni vínculos personales.
p('GUÍA PARA DOCENTES Y ADMINISTRACIÓN').runs[0].font.size = Pt(10)
doc.add_paragraph('Guía de usuario\ndel CMS MLO', 'Title')
doc.add_paragraph('Creación y publicación de contenido educativo', 'Subtitle')
p('Versión 1.1 para pruebas  |  30 de noviembre de 2026')
p('Esta guía explica el alta y la activación de maestros, la creación y publicación de contenido educativo y la incorporación de alumnos a grupos desde el CMS MLO.')
p('Sigue el recorrido completo para preparar un curso nuevo o consulta el capítulo de la tarea que necesitas realizar. Los nombres de botones y pantallas corresponden al CMS MLO para maestros.')
h('Recorrido recomendado')
steps(['El administrador registra al maestro y envía su invitación.', 'El maestro crea su contraseña, activa la cuenta e inicia sesión.', 'Crea el curso, agrega unidades y subtemas y guarda la estructura.', 'Crea un grupo y asígnale el curso.', 'Prepara lecciones, actividades, preguntas y evaluaciones.', 'Revisa y publica el contenido del grupo.', 'Invita a los alumnos y comprueba su incorporación en el CMS.'])
h('Antes de comenzar')
p('Necesitas una cuenta docente activa, conexión a internet y acceso al CMS proporcionado por el responsable de las pruebas. Ten preparados los textos, imágenes y enlaces de YouTube que utilizarás.')
p('Las capturas ya muestran alumnos incorporados a los grupos de prueba. Las comprobaciones de sincronización, resolución de actividades, evaluaciones y progreso en MLO se registran por separado; ver al alumno en el CMS no acredita esos recorridos.')

chapter(1, 'Orientación y acceso')
p('El CMS es el sitio donde el docente administra el contenido. MLO es la aplicación en la que el alumno utilizará las versiones publicadas.')
table(['Sección', 'Para qué se utiliza'], [
    ['Mis cursos', 'Crear cursos y organizar unidades y subtemas.'],
    ['Grupos', 'Asignar un curso, revisar contenido y publicar una versión por grupo.'],
    ['Contenido adicional', 'Crear lecciones, ejemplos, ejercicios y evaluaciones; guardar preguntas en el banco.'],
    ['Salir', 'Cerrar la sesión del usuario actual.'],
], [1.65, 5.35])
steps(['Abre la dirección del CMS indicada para las pruebas.', 'Escribe el correo y la contraseña de tu cuenta.', 'Selecciona Entrar.', 'Comprueba tu nombre y las opciones del menú superior.'])
figure('comun/01-login.png', 'Formulario de inicio de sesión.', (452, 15, 904, 583), width=3.5, maxheight=3.2)
p('Si olvidaste tu contraseña, selecciona ¿Olvidaste tu contraseña? y sigue las instrucciones de recuperación. Si todavía no tienes una cuenta activa, solicita al administrador la invitación de maestro; no utilices el formulario de invitación de alumnos del grupo.')

chapter(0, 'Dar de alta a un maestro')
p('Esta tarea corresponde a una cuenta con rol Administrador. Un maestro sin ese permiso administra sus cursos y grupos, pero no puede dar de alta a otros maestros.')
steps(['Inicia sesión con la cuenta de administrador.', 'Abre Maestros en el menú superior. Se mostrará Cuentas de maestros.', 'Escribe el Nombre y el Correo del nuevo maestro. Verifica que la dirección sea correcta.', 'Selecciona Enviar invitación.', 'Comprueba la confirmación y el registro de la cuenta en el listado.'])
figure('comun/04-menu-maestros.png', 'Cuentas de maestros con el formulario de alta y envío de invitación.', (50, 10, 1312, 414), maxheight=2.7)
outcome('La cuenta queda registrada para que el maestro la active desde su invitación. El administrador no establece la contraseña del maestro.')
p('Si el CMS informa que no pudo enviar el correo, utiliza Copiar enlace y compártelo directamente con el destinatario. Si es necesario renovar la invitación, usa la acción de reenvío de esa cuenta.')
p('El maestro debe revisar su bandeja de entrada y Correo no deseado. Una confirmación de envío en el CMS no garantiza que el mensaje ya esté visible en el buzón.')

chapter(0, 'Crear la contraseña y activar la cuenta')
p('El maestro realiza este paso con la invitación que recibió del administrador. Cada maestro crea su propia contraseña.')
steps(['Abre el correo de invitación y entra al enlace de activación.', 'Comprueba que la invitación corresponda a tu cuenta.', 'Escribe tu Contraseña y repítela en Confirmar contraseña.', 'Cumple los requisitos indicados: entre 8 y 128 caracteres, una mayúscula, una minúscula, un número y un carácter especial.', 'Selecciona Crear contraseña y entrar.', 'Comprueba que se abre Mis cursos con tu nombre en el menú superior.'])
figure('comun/10-invitacion-abierta.png', 'Campos para crear y confirmar la contraseña del maestro.', (445, 273, 912, 583), width=4.7, maxheight=3.1)
outcome('La cuenta queda activada y el maestro puede utilizar el CMS. Para los siguientes accesos utiliza su correo y la contraseña que creó.')
p('Si las contraseñas no coinciden, corrige la confirmación. Si el enlace no es válido o ya venció, solicita al administrador una nueva invitación. Si la cuenta ya está activa, utiliza Inicia sesión o la recuperación de contraseña.')

chapter(2, 'Crear un curso')
steps(['En Mis cursos, selecciona Crear curso.', 'Escribe el Nombre del curso y una Descripción breve.', 'Selecciona el nivel: Fundamental, Intermedio o Avanzado.', 'Abre Cambiar en Icono del curso y elige el que represente el tema.', 'Decide si utilizarás Cargar contenido base. Para comenzar vacío, déjalo desactivado.', 'Revisa la tarjeta de la derecha y selecciona Crear curso.'])
figure('BD/BD-E01-crear-curso.png', 'Creación de Bases de datos relacionales aplicadas sin contenido base.', (55, 230, 1315, 985), maxheight=3.9)
outcome('Se abre el curso creado. Si no cargaste contenido base, todavía no contiene unidades ni lecciones.')
p('El curso se publica automáticamente al crearlo. Después debes guardar su estructura y publicar los cambios de contenido de cada grupo. La clave del catálogo se genera automáticamente.')

chapter(3, 'Organizar unidades y subtemas')
p('La estructura sigue este orden: curso, unidades, subtemas y contenido. Por ejemplo, la unidad Modelado e integridad de datos contiene el subtema Modelo relacional y claves.')
steps(['Abre el curso desde Mis cursos.', 'Selecciona Agregar unidad y completa sus datos, nivel y color.', 'Abre la unidad con la flecha de despliegue.', 'Escribe el Título del subtema y, si lo necesitas, su Resumen. Selecciona Crear subtema.', 'Utiliza las flechas de movimiento para ajustar el orden de unidades o subtemas.', 'Guarda la estructura con el botón Guardar del curso.'])
figure('BD/BD-E03-estructura.png', 'Unidades, subtemas y controles de reordenamiento.', (55, 235, 1315, 776), maxheight=3.25)
outcome('Al volver a abrir el curso, las unidades y los subtemas conservan sus títulos y orden.')
p('La numeración del subtema y el código de una lección identifican elementos distintos. Para orientarte, comprueba también sus títulos y la unidad a la que pertenecen.')

chapter(4, 'Crear y reconocer un grupo')
steps(['Abre Grupos en el menú superior.', 'En Nuevo grupo, escribe el Nombre del grupo.', 'Selecciona explícitamente el Curso asignado.', 'Selecciona Crear grupo y abre su ficha.'])
figure('comun/E25-grupos-v1.png', 'Formulario de grupos y tarjetas con su curso y versión.', (55, 94, 1315, 753), maxheight=3.6)
table(['Acción de la ficha', 'Uso'], [
    ['Editar estructura', 'Abrir la organización de unidades y subtemas.'],
    ['Editar contenido', 'Localizar contenido ya guardado y abrir sus editores.'],
    ['Agregar contenido', 'Entrar al estudio de creación con el grupo seleccionado.'],
    ['Publicar grupo', 'Crear la versión disponible del contenido del grupo.'],
], [1.75, 5.25])
p('Cada grupo tiene un código generado por el sistema. Después de publicar el grupo puedes invitar al alumno mediante un enlace o compartir el código para su incorporación desde MLO.')

chapter(5, 'Seleccionar el destino del contenido')
p('Antes de escribir, confirma el curso, el grupo y el subtema de destino. El contenido adicional puede asignarse a uno o varios grupos del mismo curso.')
steps(['Abre Contenido adicional o Agregar contenido desde la ficha del grupo.', 'Selecciona Cambiar destino.', 'Elige Curso, marca los Grupos y selecciona Unidad y Subtema.', 'Comprueba el destino que aparece arriba y junto al botón de guardado.', 'Selecciona la pestaña Lección, Ejemplo, Ejercicio o Evaluación.'])
figure('BD/BD-studio.png', 'Contexto del destino, tipos de contenido y encabezado del editor.', (25, 60, 1337, 510), maxheight=2.7)
p('Para una bienvenida compartida, marca ambos grupos antes de guardar. Para material exclusivo de un grupo, deja marcado únicamente ese destino.')
p('Si no hay grupos disponibles, crea uno y asígnale un curso. Si no aparecen unidades o subtemas, completa primero la estructura del curso.')

chapter(6, 'Crear una lección')
steps(['Selecciona Lección y escribe el Título de la lección.', 'Escribe o pega el texto en el editor.', 'Selecciona un párrafo o lista y utiliza Título, Párrafo, Subtítulo, Viñetas o Lista numerada según corresponda.', 'Utiliza Tabla para organizar datos comparables y agrega imágenes o videos cuando expliquen el tema.', 'Revisa Lectura del alumno en la vista previa. Puedes seleccionar Ampliar.', 'Abre Revisión, comprueba el destino y selecciona Guardar lección.'])
figure('BD/BD-E23-imagen-modelo.png', 'Lección con texto e imagen educativa insertada.', (75, 650, 899, 1235), width=6.1, maxheight=3.55)
outcome('El CMS confirma que la lección quedó guardada y ofrece publicar los cambios o hacerlo después.')
p('Al pegar desde Word, el editor adapta el texto al formato del contenido de MLO. Revisa especialmente listas, encabezados y tablas antes de guardar. Escribir solo el título no completa una lección.')

chapter(7, 'Insertar una imagen')
steps(['Coloca el cursor en la ubicación del contenido donde quieres insertar la imagen.', 'Selecciona Imagen y elige un archivo JPEG, PNG o WebP.', 'Escribe el Texto alternativo: una descripción del contenido que aporta la imagen.', 'Añade un Pie de imagen si necesitas explicar el recurso.', 'Confirma la inserción, revisa el bloque y guarda la lección.'])
figure('UI/UI-E23-imagen-formulario.png', 'Imagen didáctica y pie insertados en una lección de Diseño UI.', (95, 754, 879, 1205), width=6.5, maxheight=3.6)
p('El sistema comprime la imagen antes de subirla. El archivo comprimido no puede superar 3 MB. Si aparece un error de formato, utiliza JPEG, PNG o WebP; SVG no está admitido.')
p('Para retirar un recurso insertado, utiliza Quitar en el bloque y vuelve a guardar. Para sustituirlo, retira el anterior e inserta el nuevo.')
outcome('La imagen forma parte del contenido de la lección y conserva su descripción y pie después de reabrirla.')

chapter(8, 'Insertar un video de YouTube')
steps(['Selecciona Video desde el editor de la lección.', 'Pega el enlace del video de YouTube.', 'Completa el título solicitado y confirma la inserción.', 'Comprueba el bloque y el enlace Ver en YouTube cuando esté disponible.', 'Guarda la lección y publica cuando termine la revisión.'])
figure('BD/BD-E23-video-claves.png', 'Video de claves primarias y foráneas incorporado a la lección.', (95, 650, 900, 1210), width=6.3, maxheight=3.65)
p('Utiliza un video relacionado con el contenido y comprueba que sigue disponible. El editor incorpora enlaces de YouTube; no utiliza una carga directa de archivos MP4.')
p('Los videos requieren conexión a internet. La reproducción y la descarga de imágenes en la aplicación del alumno se comprobarán en la fase de pruebas de MLO.')
outcome('El video aparece como un bloque de la lección, sin sustituir las explicaciones escritas.')

chapter(9, 'Crear un ejemplo guiado')
steps(['Selecciona Ejemplo y el Formato de actividad.', 'En Actividad, completa Título del ejemplo, Enunciado y la solución del formato.', 'En Resolución guiada, añade pasos con Qué debe hacer y Por qué se hace así.', 'En Ayudas y cierre, incorpora pistas y una explicación final si aportan valor.', 'En Publicación, elige Solo como ejemplo o Como ejemplo y ejercicio.', 'Revisa Actividad y Solución en la vista previa y selecciona Guardar ejemplo.'])
figure('mockups/cms-desktop/implementacion/ejemplo.png', 'Resolución guiada con explicación de cada paso.', (40, 290, 1555, 975), external=True, maxheight=3.3)
p('En Ordenar se utiliza Como ejemplo y ejercicio. Los otros formatos permiten guardar únicamente el ejemplo. Una resolución guiada debe explicar el razonamiento, además de mostrar la respuesta.')
p('Ver muestra permite cargar una actividad de referencia. Si ya escribiste contenido, confirma el reemplazo solo cuando quieras sustituirlo.')

chapter(10, 'Crear un ejercicio')
steps(['Selecciona Ejercicio y el Formato de actividad.', 'Completa el Enunciado y configura la respuesta correcta.', 'Añade Instrucciones para el alumno si la consigna necesita aclaraciones.', 'En Retroalimentación, escribe la Explicación final.', 'Si también necesitas una demostración, activa Añadir también un ejemplo resuelto y completa su título y pasos.', 'Comprueba la actividad, revisa Publicación y selecciona Guardar ejercicio.'])
figure('mockups/cms-desktop/implementacion/ejercicio.png', 'Ejercicio de completar con las respuestas marcadas en el editor.', (40, 290, 1555, 970), external=True, maxheight=3.2)
table(['Formato', 'Contenido que preparas'], [
    ['Ordenar', 'Elementos en su secuencia correcta.'],
    ['Completar', 'Oraciones con palabras marcadas como respuestas.'],
    ['Relacionar', 'Pares de conceptos o elementos correspondientes.'],
    ['Crucigrama', 'Palabras, pistas, dirección y posición en una cuadrícula.'],
], [1.25, 5.75])

chapter(11, 'Configurar ordenar y completar')
h('Ordenar')
steps(['Escribe los elementos que se mostrarán al alumno.', 'Colócalos en el orden que define la solución utilizando los controles de movimiento.', 'Escribe una consigna que precise el criterio de orden.', 'Revisa la secuencia en Solución y prueba la interacción en Actividad.'])
p('Ejemplo de orden de escritura SQL: SELECT nombre → FROM usuarios → WHERE activo = TRUE → ORDER BY nombre. La consigna debe pedir el orden de escritura y no el orden de procesamiento interno de SQL.')
h('Completar')
steps(['Escribe una oración completa, por ejemplo: Una fila representa un registro.', 'Selecciona con el cursor la palabra fila.', 'Pulsa Crear / quitar espacio. La palabra marcada se convierte en respuesta.', 'Añade otras oraciones si las necesitas.', 'En Palabras adicionales, incorpora distractores opcionales.', 'Resuelve la actividad desde la vista previa y revisa la solución.'])
p('Las respuestas correctas se toman de las palabras marcadas. No basta con escribir guiones o dejar una palabra vacía. Para retirar una marca, vuelve a seleccionarla y usa Crear / quitar espacio.')
h('Comprobación antes de guardar')
bullets(['La secuencia tiene un criterio claro y no contiene pasos intercambiables sin explicación.', 'Cada espacio corresponde a la respuesta esperada.', 'Los distractores son distintos y no generan dos respuestas igualmente válidas.', 'La explicación final coincide con la solución configurada.'])

chapter(12, 'Configurar relacionar y crucigrama')
h('Relacionar')
steps(['Añade un par por cada correspondencia correcta.', 'Escribe el concepto en un lado y su definición o equivalente en el otro.', 'Usa al menos dos pares y evita definiciones ambiguas.', 'Comprueba las correspondencias en la vista previa.'])
p('Ejemplo: tabla ↔ conjunto de registros; fila ↔ registro; columna ↔ atributo.')
h('Crucigrama')
steps(['Define el número de Filas y Columnas.', 'Añade cada Palabra y su Pista.', 'Selecciona la palabra y su casilla inicial en la cuadrícula, o completa Fila y Columna.', 'Selecciona la Dirección: Horizontal o Vertical.', 'Comprueba que las palabras caben y que las letras coinciden en los cruces.', 'Resuelve el crucigrama en la vista previa antes de guardar.'])
p('Ejemplo válido en una cuadrícula de 5 × 5. Las posiciones de la interfaz comienzan en 1:')
table(['Palabra', 'Pista', 'Fila', 'Columna', 'Dirección'], [
    ['TABLA', 'Estructura de registros', '3', '1', 'Horizontal'],
    ['FILA', 'Registro horizontal', '1', '4', 'Vertical'],
], [1.0, 2.6, .55, .8, 1.05])
p('Ambas palabras comparten la L en fila 3, columna 4. Utiliza palabras en mayúsculas sin tildes para este ejemplo y conserva pistas que permitan deducir la respuesta.')

chapter(13, 'Guardar preguntas en el banco')
p('El banco permite preparar preguntas reutilizables sin crear una evaluación. Las preguntas del banco no se publican por separado.')
steps(['Selecciona Evaluación y Solo agregar preguntas al banco.', 'En Nueva pregunta, elige el Tipo de pregunta.', 'Escribe el enunciado y configura la respuesta.', 'En opción múltiple, completa las opciones y marca la correcta con el selector circular.', 'Añade una explicación si es necesaria.', 'Selecciona Guardar pregunta en el banco y comprueba el mensaje de confirmación.'])
figure('mockups/cms-desktop/implementacion/banco.png', 'Modo para guardar una pregunta sin construir una evaluación.', (40, 292, 1555, 970), external=True, maxheight=3.2)
p('Abre Banco para consultar las preguntas disponibles. Puedes utilizarlas al construir evaluaciones del mismo subtema. Confirma el subtema de destino antes de escribir.')
outcome('La pregunta aparece en el banco y no se genera una evaluación nueva por esa operación.')

chapter(14, 'Construir una evaluación completa')
steps(['Selecciona Evaluación y Construir evaluación completa.', 'En Datos generales, escribe título y descripción.', 'En Preguntas, selecciona al menos 10. Puedes buscar por enunciado.', 'Para añadir una nueva, pulsa Crear pregunta, complétala y selecciona Agregar a la evaluación.', 'Activa Guardar también las nuevas preguntas en el banco si quieres reutilizarlas.', 'En Ejercicios, selecciona al menos 5 del subtema.', 'Revisa Revisión y destino y pulsa Guardar evaluación completa.'])
figure('mockups/cms-desktop/implementacion/evaluacion.png', 'Revisión del conjunto y destino antes de guardar una evaluación.', (40, 292, 1555, 967), external=True, maxheight=3.2)
p('Puedes preparar más elementos que el mínimo. En los cursos de prueba se utilizaron 14 preguntas y 8 ejercicios por evaluación. La política del intento establece 10 preguntas y 5 ejercicios; su ejecución se comprobará con el alumno.')

chapter(15, 'Revisar y editar contenido guardado')
steps(['Abre Grupos y entra al grupo correspondiente.', 'Selecciona Editar contenido.', 'Localiza el elemento por su unidad, subtema y título.', 'Pulsa Editar y realiza el cambio.', 'Guarda y vuelve a publicar el grupo cuando quieras distribuir la actualización.'])
figure('BD/BD-E20-eval-1.1.png', 'Edición de una evaluación guardada y selección de sus ejercicios.', (60, 95, 1310, 1100), maxheight=3.8)
p('Las preguntas de una evaluación guardada se encuentran en su sección Preguntas. Allí se muestran controles para editarlas, moverlas y eliminarlas. Antes de eliminar una, revisa que la evaluación conserve el mínimo requerido.')
p('En los listados del subtema, los indicadores pueden reflejar mínimos de la política en vez del total real. Para comprobar la composición, abre la evaluación y revisa sus preguntas y ejercicios seleccionados.')
p('Realiza la comprobación interactiva mientras creas la actividad. La disponibilidad de una vista previa al reabrirla depende del editor y de la versión desplegada; el listado del subtema no ofrece siempre ese acceso.')

chapter(16, 'Guardar y publicar cambios')
p('Guardar conserva la edición en el CMS. Publicar crea la versión del grupo que podrá utilizar MLO. Son pasos separados.')
steps(['Después de guardar contenido, revisa el mensaje Contenido guardado.', 'Selecciona Publicar si la revisión terminó, o Publicar después para seguir trabajando.', 'Si lo dejaste pendiente, abre la ficha del grupo y pulsa Publicar grupo.', 'Espera la confirmación y revisa Versión del grupo.', 'Si el contenido se asignó a varios grupos, comprueba la versión de cada destino.'])
figure('BD/BD-E25-QA-A-publicado.png', 'Ficha de grupo con versión disponible después de publicar.', (55, 100, 1310, 825), maxheight=3.8)
outcome('El grupo muestra una versión disponible. Una edición posterior requiere otra publicación para distribuirla.')
p('Si la publicación devuelve un error, conserva el mensaje y comunícalo al responsable de las pruebas. El guardado previo no equivale a una publicación exitosa. No recrees preguntas o evaluaciones para intentar resolver un error técnico de publicación.')

chapter(0, 'Invitar alumnos a un grupo')
p('El grupo debe estar activo y tener una versión publicada. Si todavía no se ha publicado, el formulario indica que debes publicarlo antes de invitar.')
steps(['En Grupos, abre el grupo al que debe incorporarse el alumno.', 'En Invitaciones, escribe el Correo del alumno y verifica la dirección.', 'Selecciona Crear invitación.', 'Revisa el mensaje de envío. Si necesitas compartir el enlace, utiliza Copiar cuando se muestre tras crearlo.', 'Consulta Historial para revisar el estado y la fecha de vencimiento.'])
figure('BD/BD-INV-02-creada.png', 'Invitación de alumno creada desde la ficha de un grupo publicado.', (702, 235, 1304, 620), width=5.4, maxheight=2.8)
table(['Estado', 'Significado'], [
    ['Pendiente', 'El enlace no se ha utilizado; comprueba también la lista de alumnos.'],
    ['Usada', 'La invitación fue aceptada.'],
    ['Vencida', 'El enlace superó su fecha de vigencia.'],
    ['Revocada', 'El docente anuló esa invitación.'],
], [1.2, 5.8])
p('Si el correo es incorrecto, revoca la invitación pendiente y crea otra con la dirección correcta. Si pierdes el enlace de un solo uso, revoca esa invitación y genera una nueva. El historial no recupera el enlace completo.')

chapter(0, 'Abrir la invitación o utilizar el código')
p('La página de invitación muestra el grupo, el curso, el docente y el código de la clase. Abrir esta página todavía no incorpora al alumno.')
steps(['El alumno abre el enlace recibido en un dispositivo que tenga MLO instalado.', 'Comprueba el curso y el grupo de la invitación.', 'Selecciona Abrir MLO y unirme.', 'Completa la incorporación en MLO.', 'Si el botón no abre la aplicación, abre MLO y utiliza Unirme a una clase con el código mostrado.'])
figure('BD/BD-INV-06-reintento-join.png', 'Página pública de invitación con acceso a MLO y código de la clase.', (429, 94, 939, 527), width=4.9, maxheight=3.5)
p('El enlace es de un solo uso y tiene fecha de vencimiento. El código de la clase no vence por el vencimiento del enlace; su utilización depende de que el grupo siga disponible.')
outcome('La incorporación se confirma después desde la sección Alumnos del grupo. La recepción del correo y la apertura del enlace son pasos diferentes de la aceptación.')

chapter(0, 'Comprobar la incorporación de alumnos')
steps(['Abre el grupo en el CMS y actualiza la página después de la incorporación.', 'En Alumnos, comprueba el contador, el nombre, Se unió y Cuenta.', 'Consulta Historial para distinguir la aceptación por enlace de una entrada por código.'])
figure('BD/BD-E28-alumnos-union.png', 'Alumno incorporado en Bases de datos y una invitación marcada como Usada.', (705, 513, 1295, 884), width=4.7, maxheight=2.75)
figure('UI/UI-E28-alumnos-union.png', 'Alumno incorporado también en Diseño UI.', (705, 513, 1295, 698), width=5.0, maxheight=1.4)
table(['Grupo de prueba', 'Resultado visible en el CMS'], [
    ['Bases de datos QA-A', '1 alumno; invitación utilizada.'],
    ['Diseño UI QA-A', '1 alumno; invitación pendiente, con incorporación por código según el registro de la prueba.'],
], [2.0, 5.0])
p('Una invitación Pendiente no significa necesariamente que el alumno no esté en el grupo: puede haberse unido por código. La lista Alumnos confirma la pertenencia. En la evidencia, Cuenta aparece como En la nube; esto no acredita la resolución de actividades ni el progreso.')

chapter(17, 'Borradores y mantenimiento')
h('Continuar preparando contenido')
p('Dentro del estudio, puedes cambiar entre Lección, Ejemplo, Ejercicio y Evaluación sin perder lo escrito durante esa sesión de edición. En actividades, el editor conserva la configuración al explorar otros formatos.')
p('Cambiar de curso, unidad o subtema puede descartar los borradores de ese destino. Lee la advertencia y cancela el cambio si todavía necesitas guardar. La conservación al cambiar de pestaña no es una garantía de recuperación después de recargar o cerrar el navegador.')
h('Reordenar contenido')
p('Abre el subtema y utiliza las flechas de movimiento junto al contenido cuando estén disponibles. Revisa el orden final y publica los cambios correspondientes.')
h('Archivar y restaurar')
p('Los cursos y grupos disponen de acciones de archivo y restauración en sus pantallas de administración. Revisa el elemento seleccionado y el mensaje de confirmación antes de archivar. Restaurar un elemento no crea por sí solo una nueva versión publicada.')
h('Cerrar sesión')
p('Selecciona Salir en el menú superior al terminar, especialmente en una computadora compartida.')
h('Invitaciones y alumnos')
p('La ficha del grupo contiene Invitaciones, Alumnos e Historial. Utiliza Alumnos para comprobar la pertenencia y el historial para revisar cada enlace. Las capturas de la prueba ya muestran incorporación en ambos grupos QA-A; todavía se deben registrar por separado la sincronización y el uso del contenido en MLO.')

chapter(18, 'Resolver problemas frecuentes')
table(['Situación', 'Qué hacer'], [
    ['No aparece un curso en el estudio', 'Comprueba que tienes un grupo asociado a ese curso.'],
    ['No aparecen unidades o subtemas', 'Completa y guarda la estructura del curso. Después vuelve a abrir el estudio.'],
    ['El botón de guardar no permite completar la acción', 'Revisa los campos obligatorios, la solución y los mensajes de validación.'],
    ['La imagen no se acepta', 'Utiliza JPEG, PNG o WebP y comprueba el mensaje sobre el tamaño comprimido.'],
    ['El video no aparece correctamente', 'Revisa el enlace de YouTube, la disponibilidad del video y tu conexión.'],
    ['No puedo guardar una evaluación', 'Comprueba que tenga título, al menos 10 preguntas válidas y 5 ejercicios.'],
    ['El total del listado no coincide con el editor', 'Abre la evaluación; distingue el mínimo del intento del conjunto preparado.'],
    ['Guardé pero el grupo sigue sin versión', 'Publica desde la confirmación de guardado o con Publicar grupo.'],
    ['La publicación muestra un error técnico', 'Captura el mensaje, el grupo y la hora. Solicita revisión antes de repetir la operación.'],
], [2.25, 4.75])
h('Cómo reportar una incidencia')
p('Indica pantalla, curso, grupo, pasos realizados, resultado esperado y resultado obtenido. Adjunta una captura del mensaje, fecha y navegador. No incluyas contraseñas ni enlaces de activación.')
h('Problemas con cuentas e invitaciones')
p('Si no aparece Maestros, comprueba que utilizas una cuenta Administrador. Si no llega una invitación, revisa la dirección y Correo no deseado. Si el enlace de alumno no abre MLO, utiliza el código de la clase. Comprueba siempre Alumnos antes de concluir que la incorporación falló.')

chapter(19, 'Lista de revisión para las pruebas')
p('Utiliza esta lista después de completar el contenido. Las casillas se dejan vacías para que el responsable de pruebas registre la revisión.')
for text in [
    'El maestro recibió su invitación, creó su contraseña y activó la cuenta.',
    'El curso contiene las unidades y subtemas previstos.',
    'El grupo está asociado al curso correcto.',
    'Cada contenido tiene el destino y título correctos.',
    'Las lecciones conservan encabezados, listas y tablas después de reabrirlas.',
    'Las imágenes tienen texto alternativo y pie cuando corresponde.',
    'Los enlaces de YouTube corresponden a las lecciones.',
    'Se configuraron actividades de ordenar, completar, relacionar y crucigrama.',
    'Los ejemplos explican qué hacer y por qué.',
    'Las preguntas guardadas en el banco pueden seleccionarse al construir la evaluación.',
    'Cada evaluación cumple al menos 10 preguntas y 5 ejercicios.',
    'El contenido guardado se volvió a abrir para comprobar su persistencia.',
    'Cada grupo de destino muestra la versión publicada correspondiente.',
    'Se revisaron las invitaciones y la incorporación en la lista de alumnos.',
    'Los errores o bloqueos quedaron documentados.',
]:
    x = doc.add_paragraph('☐  ' + text)
    x.paragraph_format.space_after = Pt(8)
h('Pendiente para la siguiente fase')
bullets(['Verificar la sincronización del contenido publicado en MLO.', 'Recorrer lecciones, ejemplos, ejercicios y evaluaciones en la aplicación.', 'Comprobar progreso y comportamiento con y sin conexión.'])

# Índice al final de la elaboración, insertado al principio mediante XML.
# Una hoja independiente conserva referencias de página verificables en Word/PDF.
toc_anchor = doc.paragraphs[0]._p
toc_nodes = []
tp = doc.add_paragraph('Contenido', 'Heading 1'); toc_nodes.append(tp._p)
intro = doc.add_paragraph('Consulta el capítulo de la tarea que necesitas realizar.'); toc_nodes.append(intro._p)
for num, title in chapters:
    para = doc.add_paragraph()
    para.paragraph_format.space_after = Pt(7)
    para.paragraph_format.tab_stops.add_tab_stop(Inches(6.85), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    link = OxmlElement('w:hyperlink'); link.set(qn('w:anchor'), f'cap_{num}')
    run = OxmlElement('w:r'); props = OxmlElement('w:rPr')
    color = OxmlElement('w:color'); color.set(qn('w:val'), '000000'); props.append(color)
    run.append(props); tx = OxmlElement('w:t'); tx.text = f'{num}  {title}'; run.append(tx); link.append(run); para._p.append(link)
    para.add_run('\t')
    field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), f'PAGEREF cap_{num} \\h')
    fr = OxmlElement('w:r'); ft = OxmlElement('w:t'); ft.text = str(num + 2); fr.append(ft); field.append(fr); para._p.append(field)
    toc_nodes.append(para._p)
br = doc.add_paragraph(); br.add_run().add_break(__import__('docx').enum.text.WD_BREAK.PAGE); toc_nodes.append(br._p)
# Después de la portada y antes del capítulo 1.
first_h = next(x for x in doc.paragraphs if x.style.name == 'Heading 1' and x.text.startswith('1  '))
# El salto previo al capítulo 1 inicia la página del índice.
for node in toc_nodes: first_h._p.addprevious(node)

settings = doc.settings.element
update = OxmlElement('w:updateFields'); update.set(qn('w:val'), 'true'); settings.append(update)
doc.save(DOCX)
(OUT / 'fuentes/figuras.json').write_text(json.dumps(figures, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'docx': str(DOCX), 'capitulos': len(chapters), 'figuras': len(figures)}, ensure_ascii=False))
