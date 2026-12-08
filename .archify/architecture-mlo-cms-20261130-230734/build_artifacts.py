"""Rebuild source-backed Archify inputs; reads source only, never connects to a DB."""
from pathlib import Path
import subprocess, json, re, sqlite3, hashlib

OUT = Path(__file__).resolve().parent
CMS = Path('D:/devvv/MLO-content/mlo-teachers')
MLO = Path('D:/devvv/MLO/MLO-Ingenieria-software')
REL = OUT.relative_to(CMS).as_posix()

def git(root, *args):
    return subprocess.check_output(['git','-C',str(root),*args], encoding='utf-8')

def committed(root, path):
    return git(root, 'show', 'HEAD:'+path)

def dump(name, obj):
    (OUT/name).write_text(json.dumps(obj, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

REPOS = {key: {'url':git(root,'remote','get-url','origin').strip(), 'revision':git(root,'rev-parse','HEAD').strip()} for key,root in [('cms',CMS),('mlo',MLO)]}

def meta(title, slug, repo='cms', quality='showcase'):
    return {'title':title,'locale':'es','output':f'{REL}/{slug}.html','quality_profile':quality,'repository':REPOS[repo]}

def src(path, line, end=None):
    return {'path':path,'line':line,'end_line':end or line}

def card(title, *items, dot='cyan'):
    return {'dot':dot,'title':title,'items':list(items)}

def node(id, typ, label, sublabel, sources, **kw):
    return dict(id=id,type=typ,label=label,sublabel=sublabel,sources=sources,**kw)

def edge(a,b,label,**kw):
    return dict(id=a+'_'+b,from_=a,to=b,label=label,**kw)

def edges(items):
    return [{('from' if k=='from_' else k):v for k,v in item.items()} for item in items]

def strip_comments(s):
    # Preserve exact line count for citations. SQL sources contain no multiline literals.
    return re.sub(r'--[^\n]*', lambda m:' '*len(m[0]), s)

def parts(s, sep=','):
    result=[]; start=0; depth=0; quoted=False; i=0
    while i<len(s):
        c=s[i]
        if c=="'":
            if quoted and i+1<len(s) and s[i+1]=="'": i+=2; continue
            quoted=not quoted
        elif not quoted:
            if c=='(':depth+=1
            elif c==')':depth-=1
            elif c==sep and depth==0:
                result.append((start,s[start:i]));start=i+1
        i+=1
    result.append((start,s[start:]));return result

def closing(s, start):
    depth=0; quoted=False; i=start
    while i<len(s):
        c=s[i]
        if c=="'":
            if quoted and i+1<len(s) and s[i+1]=="'":i+=2;continue
            quoted=not quoted
        elif not quoted:
            if c=='(':depth+=1
            elif c==')':
                depth-=1
                if depth==0:return i
        i+=1
    raise ValueError('Unbalanced DDL')

def column(defn):
    m=re.match(r'\s*(\w+)\s+(.+)',defn,re.S)
    name,rest=m.groups()
    typ=re.split(r'\s+(?:not\s+null|null|primary\s+key|unique|references|default|check|constraint|collate)\b',rest,1,flags=re.I)[0].strip()
    roles=[]
    if re.search(r'\bprimary\s+key\b',rest,re.I):roles.append('pk')
    if re.search(r'\bunique\b',rest,re.I):roles.append('uk')
    ref=re.search(r'\breferences\s+(\w+)\s*\(\s*(\w+)\s*\)',rest,re.I)
    if ref:roles.append('fk')
    value={'name':name,'type':typ,'roles':roles,'not_null':bool(re.search(r'\bnot\s+null|primary\s+key',rest,re.I)),'definition':defn.strip()}
    if ref:value['references']='.'.join(ref.groups())
    return value

def parse_schema(items):
    tables={}; removed=[]; unhandled=[]
    for path,original in items:
        text=strip_comments(original)
        # Match only real top-level DDL. Trigger bodies in this repo contain no CREATE TABLE.
        events=[]
        for m in re.finditer(r'\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(\w+)\s*\(',text,re.I):
            end=closing(text,m.end()-1)
            events.append((m.start(),'create',m,end))
        for m in re.finditer(r'\balter\s+table\s+(\w+)\s+([^;]+);',text,re.I|re.S):events.append((m.start(),'alter',m,m.end()))
        for m in re.finditer(r'\bdrop\s+table\s+(?:if\s+exists\s+)?(\w+)\s*;',text,re.I):events.append((m.start(),'drop',m,m.end()))
        for _,kind,m,end in sorted(events):
            name=m[1]
            line=text[:m.start()].count('\n')+1
            cite=src(path,line,text[:end].count('\n')+1)
            if kind=='drop':
                tables.pop(name,None); removed.append(name);continue
            if kind=='create':
                cols={}; constraints=[]
                for offset,p in parts(text[m.end():end]):
                    p=p.strip()
                    if re.match(r'(?:constraint|primary|unique|foreign|check)\b',p,re.I):constraints.append(p)
                    else:
                        c=column(p);cols[c['name']]=c
                tables[name]={'columns':cols,'constraints':constraints,'sources':[cite]}
            else:
                t=tables[name]
                for _,action in parts(m[2]):
                    action=action.strip()
                    add=re.match(r'add\s+column\s+(?:if\s+not\s+exists\s+)?(.+)',action,re.I|re.S)
                    null=re.match(r'alter\s+column\s+(\w+)\s+(set|drop)\s+not\s+null',action,re.I)
                    addc=re.match(r'add\s+constraint\s+(.+)',action,re.I|re.S)
                    dropc=re.match(r'drop\s+constraint\s+(?:if\s+exists\s+)?(\w+)',action,re.I)
                    if add:
                        c=column(add[1]);t['columns'][c['name']]=c
                    elif null:t['columns'][null[1]]['not_null']=null[2].lower()=='set'
                    elif addc:t['constraints'].append('constraint '+addc[1])
                    elif dropc:
                        # PostgreSQL's implicit single-column UNIQUE constraint names.
                        for c in t['columns'].values():
                            if dropc[1]==f"{name}_{c['name']}_key" and 'uk' in c['roles']:c['roles'].remove('uk')
                        t['constraints']=[c for c in t['constraints'] if not c.startswith('constraint '+dropc[1]+' ')]
                        if dropc[1]==f'{name}_lesson_id_key':
                            t['constraints']=[c for c in t['constraints'] if not re.match(r'unique\s*\(lesson_id\)',c,re.I)]
                    elif not re.match(r'enable\s+row\s+level\s+security',action,re.I):unhandled.append([path,line,action])
                if cite not in t['sources']:t['sources'].append(cite)
        for m in re.finditer(r'create\s+unique\s+index\s+(?:if\s+not\s+exists\s+)?(\w+)\s+on\s+(\w+)\s*\(([^)]+)\)([^;]*);',text,re.I):
            if m[2] in tables:
                tables[m[2]]['constraints'].append('unique index '+m[1]+' ('+m[3]+')'+m[4])
    for t in tables.values():
        for cons in t['constraints']:
            p=re.search(r'primary\s+key\s*\(([^)]+)\)',cons,re.I)
            if p:
                for name in p[1].split(','):
                    c=t['columns'][name.strip()]
                    if 'pk' not in c['roles']:c['roles'].append('pk')
                    c['not_null']=True
            u=re.search(r'unique(?:\s+index\s+\w+)?\s*\(([^)]+)\)',cons,re.I)
            if u:
                for name in u[1].split(','):
                    name=name.strip()
                    if name in t['columns'] and 'uk' not in t['columns'][name]['roles']:t['columns'][name]['roles'].append('uk')
    if unhandled:raise ValueError(unhandled)
    return tables,removed

cms_items=[(p,committed(CMS,p)) for p in git(CMS,'ls-tree','-r','--name-only','HEAD','supabase/migrations').splitlines() if p.endswith('.sql')]
CMS_TABLES, removed=parse_schema(cms_items)
schema_path='src/shared/services/db/schema.ts'
mlo_source=committed(MLO,schema_path)
mlo_ddl=mlo_source.split('export const SCHEMA_DDL = `',1)[1].split('`;',1)[0]
# Keep source line positions while excluding DROP_ALL_DDL.
mlo_input=mlo_source[:mlo_source.index('`;',mlo_source.index('export const SCHEMA_DDL'))]
MLO_TABLES,_=parse_schema([(schema_path,mlo_input)])
db=sqlite3.connect(':memory:');db.executescript(mlo_ddl)
for table,t in MLO_TABLES.items():
    physical=db.execute('PRAGMA table_info('+table+')').fetchall()
    assert [(r[1],r[2]) for r in physical]==[(c['name'],c['type']) for c in t['columns'].values()],table
    fks=db.execute('PRAGMA foreign_key_list('+table+')').fetchall()
    assert {(r[3],r[2]+'.'+r[4]) for r in fks}=={(c['name'],c['references']) for c in t['columns'].values() if 'references' in c},table

CMS_DOMAINS={
 'Identidad docente':['teachers','sessions','teacher_tokens'],
 'Catálogo editorial':['courses','units','topics','lessons','media'],
 'Actividades':['examples','exercises','evaluations','questions','evaluation_exercises','question_bank'],
 'Bibliografía':['content_references','lesson_references','example_references','exercise_references','evaluation_references','question_references'],
 'Grupos y acceso':['classes','class_members','course_access','class_invitations','class_content_changes'],
 'Alumnado':['students','student_accounts','student_sessions','student_progress','student_password_resets','student_link_codes'],
 'Publicación e historial':['releases_v3','class_releases_v3','releases','class_releases','lesson_extras','extra_classes'],
 'Operación':['auth_rate_limits','student_auth_attempts','schema_migrations'],
}
MLO_DOMAINS={
 'Cuenta y sesión':['accounts','auth_session','remote_session','learner_profile'],
 'Contenido local':['units','topics','lessons','content_references'],
 'Actividades':['examples','exercises','evaluations','questions','evaluation_exercises'],
 'Progreso personal':['module_progress','attempts','evaluation_results','example_state','last_location'],
 'Cursos y clases':['remote_courses','account_courses','class_cache','account_classes','class_extras_cache'],
 'Caché y control':['media_cache','meta'],
}

def erd(tables,domains,slug,repo):
    assert set(sum(domains.values(),[]))==set(tables),set(tables)-set(sum(domains.values(),[]))
    entities=[]; relationships=[]
    for col,(domain,names) in enumerate(domains.items()):
        for row,name in enumerate(names):
            t=tables[name];attrs=[]
            for c in t['columns'].values():
                a={'name':c['name'],'type':c['type']}
                if c['roles']:a['key']=c['roles'][0] if len(c['roles'])==1 else c['roles']
                if c.get('references'):a['references']=c['references']
                attrs.append(a)
                if c.get('references'):
                    parent=c['references'].split('.')[0]
                    own_pk=[x['name'] for x in t['columns'].values() if 'pk' in x['roles']]
                    single_unique=own_pk==[c['name']] or bool(re.search(r'\bunique\b',c['definition'],re.I))
                    relationships.append({'id':f'{name}_{c["name"]}_{parent}','from':name,'to':parent,'fromCardinality':'one' if single_unique else 'many','toCardinality':'one','fromOptional':True,'toOptional':not c['not_null'],'identifying':'pk' in c['roles']})
            selected=t['sources'] if len(t['sources'])<=3 else [t['sources'][0],t['sources'][1],t['sources'][-1]]
            entities.append(dict(id=name,label=name,tag=domain,row=row,col=col,attributes=attrs,sources=selected))
    notes=[card('Lectura del modelo físico','Se muestran todas las tablas y columnas declaradas en la revisión indicada; no se consultó una base remota.','Las líneas son solo FOREIGN KEY declaradas. Un sufijo _id sin REFERENCES no crea una relación SQL.'),card('Claves e integridad','PK y FK pueden compartir columna. UK también marca columnas que participan en claves compuestas o índices únicos parciales; no implica unicidad individual.','Los extremos opcionales reflejan nulabilidad; una fila padre puede tener cero dependientes. Las reglas completas quedan en schema-inventory.json.',dot='amber')]
    if repo=='cms':notes.append(card('Historial que sí existe','releases y class_releases son tablas físicas conservadas de v2; la API móvil pública expone v3.','groups fue eliminada por una migración. class_members implementa la membresía; classes tiene curso padre y curso interno de contenido.',dot='violet'))
    else:notes.append(card('Revisión y trabajo pendiente','SQLite confirmado en HEAD: DATABASE_VERSION = 25. El árbol local declara v26 y añade practice_results; su DDL se conserva en mlo-schema-local.ts.','topic_id, catalog_id, group_id, reference_ids y attempts.item_id no siempre tienen FK SQL. reference_ids contiene JSON de referencias.',dot='violet'))
    candidate={'schema_version':1,'diagram_type':'erd','meta':meta('DB del CMS · PostgreSQL' if repo=='cms' else 'DB de MLO · SQLite v25 (HEAD)',slug,repo,'standard'),'layout':{'mode':'grid','gapX':90,'gapY':42},'entities':entities,'relationships':relationships,'cards':notes}
    dump(slug+'.json',candidate)

erd(CMS_TABLES,CMS_DOMAINS,'db-cms','cms')
erd(MLO_TABLES,MLO_DOMAINS,'db-mlo','mlo')
dump('schema-inventory.json',{'repositories':REPOS,'cms':CMS_TABLES,'mlo':MLO_TABLES,'removed_cms_tables':removed,'scope':'Committed schema, not a live database introspection.'})
(OUT/'mlo-schema-local.ts').write_bytes((MLO/schema_path).read_bytes())
(OUT/'mlo-schema-pending.patch').write_text(git(MLO,'diff','--',schema_path,'src/shared/services/db/database.ts'),encoding='utf-8')
dump('source-state.json',{'repositories':REPOS,'dirty':{k:git(root,'status','--short').splitlines() for k,root in [('cms',CMS),('mlo',MLO)]},'working_schema_sha256':hashlib.sha256((MLO/schema_path).read_bytes()).hexdigest()})

# The integration overview pins CMS evidence. Mobile internals are separately pinned in mlo-mvvm.
overview={
 'schema_version':1,'diagram_type':'architecture','meta':meta('MLO Teachers ↔ MLO · arquitectura e integración','arquitectura'),'layout':{'mode':'auto'},
 'components':[
  node('panel','frontend','Panel docente','Next.js · cursos y grupos',[src('app/(panel)/layout.tsx',9,39)],drilldowns=[{'href':'publicacion.html','label':'Flujo de publicación'},{'href':'operacion.html','label':'Operación y despliegue'}]),
  node('actions','security','Acciones del servidor','Sesión + permiso de edición',[src('lib/actions/publish.ts',12,28),src('lib/access.ts',48,55),src('lib/auth.ts',33,51)]),
  node('publication','backend','Publicación','Valida y genera snapshots v3',[src('lib/content/publish.ts',37,70),src('lib/content/publish.ts',304,361),src('lib/classes.ts',975,995)],href='publicacion.html'),
  node('postgres','database','PostgreSQL','Supabase · contenido y sesiones',[src('lib/db.ts',10,25),src('supabase/migrations/20261106000000_x02_courses_access_v3.sql',25,57)],href='db-cms.html'),
  node('api','backend','API /api/mlo/v3','Cursos · clases · cuenta · progreso',[src('lib/content/v3-api.ts',132,175),src('app/api/mlo/v3/students/me/progress/route.ts',23,63),src('lib/classes.ts',435,457)],drilldowns=[{'href':'integracion-api.html','label':'Secuencia de integración'},{'href':'progreso.html','label':'Flujo de progreso'}]),
  node('mlo','external','MLO · app del alumno','Cliente del contrato v3',[src('docs/contracts/mlo-v3.md',1,18)],drilldowns=[{'href':'mlo-mvvm.html','label':'Arquitectura MVVM de MLO'},{'href':'db-mlo.html','label':'Esquema SQLite de MLO'},{'href':'contenido-estados.html','label':'Ciclo de actualización de contenido'}]),
  node('media','backend','Entrega de imágenes','/api/media/:id · URL firmada',[src('app/api/media/[id]/route.ts',18,37),src('lib/media/signing.ts',16,28)])
 ],
 'connections':edges([edge('panel','actions','Formulario'),edge('actions','publication','Publicar si autoriza',variant='security'),edge('publication','postgres','Guarda release'),edge('api','postgres','Consulta / guarda'),edge('mlo','api','HTTP · petición v3',variant='emphasis'),edge('api','mlo','JSON · respuesta',variant='emphasis'),edge('mlo','media','GET imagen firmada'),edge('media','postgres','Lee bytes')]),
 'cards':[
  card('Dos fuentes de verdad','El CMS administra contenido, permisos y cuentas remotas. MLO estudia y registra progreso sobre SQLite local.','La vista principal usa evidencia del CMS; la arquitectura MVVM y el ERD móvil enlazados fijan por separado la revisión de MLO.'),
  card('Contrato y autenticación','Cursos y grupos viajan como releases schemaVersion 3, con versión y hash. El alumno inicia las consultas; no se dibuja push.','Bearer identifica cuentas remotas. La llave X-MLO-Student-Key solo es alternativa legacy para identidades sin cuenta remota (lib/student-auth.ts:460–492).',dot='rose'),
  card('Navegación','Abre PostgreSQL o MLO para consultar sus tablas. Las esquinas de los nodos llevan a diagramas complementarios.','En MLO, DATA_MODE=local desactiva la integración de contenido; hybrid la habilita. Consulta operación para ver la configuración de distribución.',dot='violet')
 ]}
dump('arquitectura.json',overview)

mvvm={'schema_version':1,'diagram_type':'architecture','meta':meta('MLO · MVVM, persistencia local y sincronización','mlo-mvvm','mlo'),'layout':{'mode':'auto'},'components':[
 node('route','frontend','Expo Router','Rutas y proveedores',[src('src/app/_layout.tsx',70,95)]),
 node('view','frontend','View','Pantallas React Native',[src('src/features/modules/view/LessonScreen.tsx',12,28)]),
 node('vm','backend','ViewModel','Hooks de estado y acciones',[src('src/features/modules/viewmodel/useLessonContent.ts',19,54)]),
 node('ports','backend','DataProvider','Puertos por feature',[src('src/shared/services/data/DataProvider.tsx',106,120),src('src/shared/services/data/DataProvider.tsx',308,320)]),
 node('repos','backend','Model / repositorios','Funciones SQL ligadas a la conexión',[src('src/shared/services/data/DataProvider.tsx',210,233),src('src/features/profile/model/backupRepository.ts',73,98)]),
 node('sqlite','database','SQLite · mlo.db','Contenido, sesión y progreso',[src('src/shared/services/db/database.ts',10,10),src('src/shared/services/db/database.ts',59,80)],href='db-mlo.html'),
 node('sync','backend','Sincronización','Contenido y respaldo de progreso',[src('src/shared/services/content/ContentSyncProvider.tsx',77,125),src('src/features/profile/viewmodel/useProgressSync.tsx',115,172)],drilldowns=[{'href':'contenido-estados.html','label':'Estados de contenido'},{'href':'progreso.html','label':'Progreso y restauración'}]),
 node('http','backend','Cliente HTTP','API v3 · token y reintentos',[src('src/shared/services/http/client.ts',64,99),src('src/shared/services/data/dataMode.ts',1,12)]),
 node('cms','external','CMS remoto','Proveedor de API y contenido',[src('eas.json',2,23)],href='arquitectura.html')
 ],'connections':edges([edge('route','view','Presenta'),edge('view','vm','Consume hooks'),edge('vm','ports','useRepositories'),edge('ports','repos','Inyecta conexión'),edge('repos','sqlite','SQL async'),edge('route','sync','Monta providers'),edge('sync','sqlite','Lee / aplica caché'),edge('sync','http','Si hybrid + URL'),edge('http','cms','HTTP + JSON')]),'cards':[
 card('Lectura sin conexión','Las vistas usan ViewModels; el acceso a SQLite se concentra en repositorios y servicios.','migrateAndSeed aplica esquema y contenido ya almacenado: el arranque no espera una descarga.'),
 card('Red condicional','Contenido: primer plano, cada hora y comprobación manual. Las actualizaciones se aplican cuando el alumno confirma; la primera descarga tiene tratamiento inicial.','Progreso: con cuenta vinculada y token, compara fingerprint y sincroniza cada minuto activo y al cambiar AppState.',dot='amber')
 ]}
dump('mlo-mvvm.json',mvvm)

operation={'schema_version':1,'diagram_type':'architecture','meta':meta('Operación · CMS, servicios y dispositivo MLO','operacion'),'layout':{'mode':'auto'},'components':[
 node('browser','frontend','Navegador docente','Sesión por cookie HttpOnly',[src('lib/auth.ts',17,30)]),
 node('server','backend','CMS · Next.js','Servidor y rutas de API',[src('lib/db.ts',10,25),src('app/api/mlo/v3/courses/route.ts',1,31)],href='arquitectura.html'),
 node('db','database','Supabase PostgreSQL','Pooler SQL · TLS',[src('lib/db.ts',12,25),src('supabase/migrations/20261027000000_init.sql',1,7)],href='db-cms.html'),
 node('mail','cloud','Proveedor de correo','Resend · si está configurado',[src('lib/email.ts',24,28),src('lib/email.ts',40,74)]),
 node('app','external','Dispositivo MLO','Cliente móvil del CMS',[src('docs/contracts/mlo-v3.md',1,6)],href='mlo-mvvm.html'),
 node('images','backend','Medios del CMS','Imágenes guardadas como bytea',[src('app/api/media/[id]/route.ts',25,37),src('supabase/migrations/20261117000000_media.sql',3,12)])
 ],'connections':edges([edge('browser','server','HTTP + cookie'),edge('server','db','postgres · TLS'),edge('server','mail','Credenciales configuradas',variant='dashed'),edge('app','server','HTTP API · hybrid'),edge('app','images','GET URL firmada'),edge('images','db','Consulta media')]),'cards':[
 card('Topología implementada','El servidor usa postgres.js directo al pooler: no se ha inferido un cliente Supabase Auth ni acceso de MLO a PostgreSQL.','RLS habilitada sin políticas públicas; la aplicación conecta con el rol de servidor descrito en la migración inicial.'),
 card('Configuración móvil verificada','MLO/eas.json configura preview y production en hybrid con el CMS en Vercel; el modo local es el valor por defecto en código.','No se verificó la disponibilidad de un despliegue real. Esta vista representa dependencias de ejecución, no un inventario de infraestructura en vivo.',dot='amber')
 ]}
dump('operacion.json',operation)

workflow={'schema_version':2,'diagram_type':'workflow','meta':meta('CMS · de la edición a la publicación v3','publicacion'),'lanes':[{'id':'publish','label':'Publicación de curso autorizada'}],'mainPath':['request','authorize','compose','validate','persist','result'],'nodes':[
 dict(node('request','frontend','Publicar curso','Formulario del docente',[src('lib/actions/publish.ts',12,18)]),lane='publish',col=0),
 dict(node('authorize','security','Autorizar','Sesión + dueño o admin',[src('lib/actions/publish.ts',16,21),src('lib/access.ts',48,55)]),lane='publish',col=0),
 dict(node('compose','backend','Componer contenido','Transacción + bloqueo del curso',[src('lib/content/publish.ts',37,70),src('lib/content/publish.ts',72,118)]),lane='publish',col=0),
 dict(node('validate','security','Validar release','Versión + hash + contrato v3',[src('lib/content/publish.ts',304,350)]),lane='publish',col=0),
 dict(node('persist','database','Guardar snapshot','releases_v3 + status publicado',[src('lib/content/publish.ts',352,361)]),lane='publish',col=0),
 dict(node('result','frontend','Confirmar resultado','Revalidar vistas del panel',[src('lib/actions/publish.ts',20,28)]),lane='publish',col=0)
 ],'edges':edges([edge('request','authorize','Enviar'),edge('authorize','compose','Si tiene permiso',variant='security'),edge('compose','validate','Contenido vigente'),edge('validate','persist','Solo si es válido',variant='security'),edge('persist','result','Commit')]),'cards':[
 card('Fallo y atomicidad','Si falla la validación o la escritura, la transacción no publica el nuevo release. La acción devuelve el error al panel.','El curso puede componer contenido base cuando uses_base está activo. El contenido de grupos se publica mediante publishClassRelease.'),
 card('Compatibilidad física','Si hay lecciones publicables también se guarda un snapshot v2; la API pública móvil retirada no se reactiva.','Las ediciones no llegan automáticamente a MLO: la app consulta una versión publicada y valida el payload.',dot='amber')
 ]}
dump('publicacion.json',workflow)

# A server-side sequence: the mobile participant is the external consumer, not an invented CMS process.
sequence={'schema_version':1,'diagram_type':'sequence','meta':meta('API v3 · unirse, descubrir y descargar contenido','integracion-api'),'participants':[
 node('mobile','external','MLO','Alumno con identidad',[src('docs/contracts/mlo-v3.md',1,18)]),
 node('api','backend','API v3','HTTP del CMS',[src('app/api/mlo/v3/classes/[code]/join/route.ts',22,85),src('app/api/mlo/v3/catalogs/[catalogId]/manifest/route.ts',17,43)]),
 node('identity','security','Identidad','Bearer o llave legacy',[src('lib/student-auth.ts',460,492)]),
 node('sql','database','PostgreSQL','Acceso y snapshots',[src('lib/classes.ts',435,457),src('lib/content/v3-api.ts',138,175)])
 ],'messages':[
 {'id':'join','from':'mobile','to':'api','y':170,'label':'POST /classes/:code/join','variant':'emphasis'},
 {'id':'identity_check','from':'api','to':'identity','y':220,'label':'Validar identidad + studentKey','variant':'security'},
 {'id':'identity_result','from':'identity','to':'api','y':270,'label':'externalKey autorizado','variant':'return'},
 {'id':'member','from':'api','to':'sql','y':320,'label':'Membresía + course_access','note':'Solo si grupo publicado, no archivado, con cupo y sin otra clase activa del curso.'},
 {'id':'member_result','from':'sql','to':'api','y':410,'label':'Commit de membresía','variant':'return'},
 {'id':'preview','from':'api','to':'mobile','y':460,'label':'joined + clase + curso','variant':'return'},
 {'id':'courses','from':'mobile','to':'api','y':510,'label':'GET /courses'},
 {'id':'query_list','from':'api','to':'sql','y':560,'label':'Cursos publicados y autorizados'},
 {'id':'list_rows','from':'sql','to':'api','y':610,'label':'Metadata version / hash','variant':'return'},
 {'id':'list_json','from':'api','to':'mobile','y':660,'label':'Lista de cursos v3','variant':'return'},
 {'id':'manifest','from':'mobile','to':'api','y':710,'label':'GET /catalogs/:id/manifest'},
 {'id':'query_snapshot','from':'api','to':'sql','y':760,'label':'Leer último release v3 autorizado'},
 {'id':'snapshot','from':'sql','to':'api','y':810,'label':'snapshot.release','variant':'return'},
 {'id':'release','from':'api','to':'mobile','y':860,'label':'Release completo schemaVersion=3','variant':'return'}
 ],'cards':[card('Precondiciones','La secuencia muestra el camino exitoso. Sin identidad: 400/401 según endpoint. Grupo sin publicar: 409. No disponible o acceso denegado al manifiesto: 404.','Si la membresía ya está activa se reutiliza; no se obliga a crear otra. Invitaciones tienen un endpoint de claim alternativo.'),card('Cliente MLO','Después de esta respuesta MLO valida el contrato, guarda el manifiesto y aplica el contenido localmente. El diagrama de estados explica la confirmación de actualizaciones.','La API aplica su control de acceso por configuración; no se presupone activado en todos los entornos.',dot='amber')]}
dump('integracion-api.json',sequence)

lifecycle={'schema_version':3,'diagram_type':'lifecycle','meta':meta('MLO · ciclo de actualización del contenido','contenido-estados','mlo'),'mainPath':['local','checking','staged','applying','current'],'states':[
 node('local','start','Copia local','Arranque sin esperar red',[src('src/shared/services/db/database.ts',59,80)]),
 node('checking','active','Comprobando','Solo hybrid + API URL',[src('src/shared/services/content/ContentSyncProvider.tsx',117,150)]),
 node('staged','waiting','Cambio disponible','Manifiesto nuevo en caché',[src('src/shared/services/content/ContentSyncProvider.tsx',77,114),src('src/shared/services/content/remote/applyStagedContent.ts',19,38)]),
 node('applying','active','Aplicando','Primero curso, luego grupo',[src('src/shared/services/content/remote/applyStagedContent.ts',10,16),src('src/shared/services/content/ContentSyncProvider.tsx',152,179)]),
 node('current','success','Contenido vigente','applied_hash actualizado',[src('src/shared/services/content/applyV3Content.ts',519,536)]),
 node('blocked','waiting','Aplicación diferida','Actividad bloquea actualizaciones',[src('src/shared/services/content/ContentSyncProvider.tsx',152,159),src('src/shared/services/content/ContentSyncProvider.tsx',210,215)]),
 node('retry','waiting','Conservar copia','Error de red o validación',[src('src/shared/services/content/ContentSyncProvider.tsx',88,112),src('src/shared/services/content/ContentSyncProvider.tsx',168,178)])
 ],'transitions':edges([
 edge('local','checking','hybrid + URL'),edge('checking','staged','Hay cambios'),edge('staged','applying','Confirma; libre'),edge('applying','current','Éxito'),edge('checking','current','Igual / inicial'),edge('staged','blocked','Confirma; bloqueado'),edge('blocked','applying','Se libera'),edge('checking','retry','Error al consultar'),edge('applying','retry','Error al aplicar'),edge('retry','checking','Reintentar'),edge('current','checking','Revisar de nuevo')
 ]),'cards':[card('Estados derivados del código','Esta vista abstrae checking, updateAvailable, applying, blocked y las hashes; no es una tabla de estados persistente.','La primera descarga no es una actualización pendiente. Los errores preservan lo ya aplicado; no se promete atomicidad entre todos los cursos y grupos.'),card('Dos relojes distintos','Contenido se revisa cada hora con la app activa. Progreso usa su propio proveedor y frecuencia de un minuto.','En local o sin URL, checkNow termina sin red. Una actividad puede diferir la aplicación hasta que se libere el bloqueo.',dot='amber')]}
dump('contenido-estados.json',lifecycle)

progress={'schema_version':1,'diagram_type':'dataflow','meta':meta('MLO · progreso local, respaldo y restauración','progreso','mlo'),'stages':[{'label':'Trabajo local'},{'label':'Respaldo'},{'label':'Transporte remoto'},{'label':'Restauración'}],'nodes':[
 dict(node('db','database','SQLite','Progreso por cuenta',[src('src/features/profile/model/backupRepository.ts',73,100)]),stage=0,row=0),
 dict(node('snapshot','backend','Snapshot v5','Perfil de progreso exportable',[src('src/features/auth/model/accountRestore.ts',105,118)]),stage=1,row=0),
 dict(node('remote','external','CMS · API v3','/students/me/progress',[src('src/shared/services/content/studentProgress.ts',24,55)]),stage=2,row=0),
 dict(node('restore','backend','Validar respaldo','Identidad + contenido previo',[src('src/features/auth/model/accountRestore.ts',37,101),src('src/shared/services/content/studentProgress.ts',31,40)]),stage=3,row=0),
 dict(node('session','database','remote_session','Hash y estado de sincronía',[src('src/features/auth/model/accountRestore.ts',109,117)]),stage=1,row=1),
 dict(node('applied','database','SQLite restaurado','Progreso reemplazado por cuenta',[src('src/features/auth/model/accountRestore.ts',78,101)]),stage=3,row=1)
 ],'flows':edges([edge('db','snapshot','Datos locales'),edge('snapshot','remote','PUT · si cambió'),edge('remote','restore','GET · respaldo'),edge('restore','applied','Reemplaza datos'),edge('remote','session','updatedAt'),edge('snapshot','session','Fingerprint')]),'cards':[
 card('Subida selectiva','Con sesión vinculada y token, se sube si cambia el fingerprint y existe progreso o una sincronización previa. Un equipo vacío nuevo no sobrescribe la nube.','Se reintenta en primer plano, al pasar a background y cada minuto mientras la app está activa.'),
 card('Orden de restauración','Primero descarga membresías y contenido para que existan las lecciones. Después valida la identidad del respaldo y reemplaza progreso de esa cuenta.','Si hay cambios locales pendientes y forceRemote es falso, se elige subirlos. Con forceRemote puede prevalecer la copia remota.',dot='amber'),
 card('Persistencia del lado CMS','El CMS guarda el respaldo como JSONB en student_progress, ligado a students.external_key. No replica cada tabla SQLite en PostgreSQL.','Evidencia del productor: MLO-content/lib/student-progress.ts:41–58; consulta también el ERD del CMS.',dot='violet')
 ]}
dump('progreso.json',progress)

print(json.dumps({'output':str(OUT),'cms_tables':len(CMS_TABLES),'mlo_tables':len(MLO_TABLES),'cms_columns':sum(len(t['columns']) for t in CMS_TABLES.values()),'mlo_columns':sum(len(t['columns']) for t in MLO_TABLES.values()),'candidates':9},ensure_ascii=False))
