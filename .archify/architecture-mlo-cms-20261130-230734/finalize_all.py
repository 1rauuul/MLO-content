from pathlib import Path
import subprocess,json,sys,os
OUT=Path(__file__).resolve().parent
CMS=Path('D:/devvv/MLO-content/mlo-teachers')
MLO=Path('D:/devvv/MLO/MLO-Ingenieria-software')
CLI='C:/Users/raul/.codex/skills/archify/bin/archify.mjs'
os.environ['ARCHIFY_CHROME']='C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'
names=sys.argv[1:] or ['arquitectura','mlo-mvvm','operacion','publicacion','integracion-api','contenido-estados','progreso','db-mlo']
for name in names:
    o=json.loads((OUT/(name+'.json')).read_text(encoding='utf-8'))
    root=(OUT/'source-snapshots'/'mlo-schema-v26') if name=='db-mlo-actual' else (MLO if o['meta']['repository']['url'].endswith('/MLO.git') else CMS)
    argv=['node',CLI,'finalize',o['diagram_type'],str(OUT/(name+'.json')),str(OUT/(name+'.html')),'--repo-root',str(root),'--quality',o['meta']['quality_profile'],'--json']
    previous=OUT/(name+'.browser-check.json')
    if (OUT/(name+'.html')).exists():
        i=2
        while (OUT/(name+'-review-'+str(i))).exists():i+=1
        argv+=['--out-dir',str(OUT/(name+'-review-'+str(i)))]
    run=subprocess.run(argv,cwd=CMS,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    (OUT/(name+'.last-stdout.json')).write_text(run.stdout,encoding='utf-8')
    try:
        receipt=json.loads(run.stdout)
        print(json.dumps({'name':name,'exit':run.returncode,**{k:receipt[k] for k in ['ok','failedStage','gates','diagnostics','diagnosticSummary','repositoryReferences','visualReviewRecommendation','layoutReviewRecommendation','codeAnalysisOffer','update','evidence'] if k in receipt}},ensure_ascii=False),flush=True)
    except ValueError:print(json.dumps({'name':name,'exit':run.returncode,'stdout':run.stdout[-2500:],'stderr':run.stderr[-1500:]}),flush=True)
