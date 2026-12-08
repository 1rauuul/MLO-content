from pathlib import Path
import subprocess,json,sqlite3,re,hashlib,shutil
out=Path(__file__).resolve().parent
source=Path('D:/devvv/MLO/MLO-Ingenieria-software')
snapshot=out/'source-snapshots'/'mlo-schema-v26'
snapshot.mkdir(parents=True,exist_ok=True)
paths=['src/shared/services/db/schema.ts','src/shared/services/db/database.ts']
manifest={'description':'Isolated evidence snapshot of uncommitted schema files; not a commit in the MLO project.','original_repository':'https://github.com/1rauuul/MLO.git','original_head':subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip(),'files':{}}
for path in paths:
    dest=snapshot/path;dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes((source/path).read_bytes())
    manifest['files'][path]={'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
(snapshot/'snapshot-origin.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
def git(*args):return subprocess.check_output(['git','-C',str(snapshot),*args],encoding='utf-8',stderr=subprocess.STDOUT)
if not (snapshot/'.git').exists():
    git('init','--quiet')
    git('remote','add','origin','https://github.com/1rauuul/MLO.git')
    git('add','--',*paths,'snapshot-origin.json')
    git('-c','user.name=Diagram evidence','-c','user.email=evidence@localhost','-c','core.autocrlf=false','commit','--quiet','-m','Capture local SQLite v26 schema for architecture evidence')
revision=git('rev-parse','HEAD').strip()
raw=(snapshot/paths[0]).read_text(encoding='utf-8')
ddl=raw.split('export const SCHEMA_DDL = `',1)[1].split('`;',1)[0]
db=sqlite3.connect(':memory:');db.executescript(ddl)
candidate=json.loads((out/'db-mlo.json').read_text(encoding='utf-8'))
candidate['meta']['title']='DB de MLO · SQLite v26 (código local)'
candidate['meta']['output']=candidate['meta']['output'].replace('/db-mlo.html','/db-mlo-actual.html')
candidate['meta']['repository']={'url':manifest['original_repository'],'revision':revision,'link_mode':'local-only'}
for e in candidate['entities']:
    pattern=re.search(r'CREATE TABLE IF NOT EXISTS '+re.escape(e['id'])+r'\s*\(',raw)
    end=raw.index('\n);',pattern.end())+3
    e['sources']=[{'path':paths[0],'line':raw[:pattern.start()].count('\n')+1,'end_line':raw[:end].count('\n')+1}]
    assert [(r[1],r[2]) for r in db.execute('PRAGMA table_info('+e['id']+')')]==[(a['name'],a['type']) for a in e['attributes']]
rows=db.execute('PRAGMA table_info(practice_results)').fetchall()
fks={r[3]:r[2]+'.'+r[4] for r in db.execute('PRAGMA foreign_key_list(practice_results)')}
attrs=[]
for r in rows:
    a={'name':r[1],'type':r[2]};roles=[]
    if r[5]:roles.append('pk')
    if r[1] in fks:roles.append('fk');a['references']=fks[r[1]]
    if roles:a['key']=roles[0] if len(roles)==1 else roles
    attrs.append(a)
for e in candidate['entities']:
    if e['tag']=='Progreso personal':e['row']+=1
pattern=re.search(r'CREATE TABLE IF NOT EXISTS practice_results\s*\(',raw);end=raw.index('\n);',pattern.end())+3
candidate['entities'].append({'id':'practice_results','label':'practice_results','tag':'Progreso personal','row':5,'col':2,'attributes':attrs,'sources':[{'path':paths[0],'line':raw[:pattern.start()].count('\n')+1,'end_line':raw[:end].count('\n')+1}]})
for column,ref in fks.items():
    candidate['relationships'].append({'id':'practice_results_'+column+'_'+ref.split('.')[0],'from':'practice_results','to':ref.split('.')[0],'fromCardinality':'many','toCardinality':'one','fromOptional':True,'toOptional':False,'identifying':False})
candidate['cards'][-1]={'dot':'violet','title':'Esquema local preservado','items':['Esta vista incluye DATABASE_VERSION = 26 y practice_results del árbol de trabajo, además de las tablas confirmadas en HEAD.','Las fuentes apuntan a un snapshot Git aislado dentro de source-snapshots/mlo-schema-v26; no es un commit del proyecto MLO ni una revisión publicada en GitHub. El origen, HEAD original y hashes de archivos están en snapshot-origin.json.','Las asociaciones sin REFERENCES SQL se conservan como campos, sin inventar claves foráneas. El diagrama db-mlo.html conserva el esquema confirmado v25.']}
(out/'db-mlo-actual.json').write_text(json.dumps(candidate,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'snapshot':str(snapshot),'revision':revision,'tables':len(candidate['entities']),'columns':sum(len(e['attributes']) for e in candidate['entities'])}))
