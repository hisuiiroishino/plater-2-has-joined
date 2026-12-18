import os
D=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(D,'sample.tpl.html')).read()
g=open(os.path.join(D,'glbchar.js')).read().replace('export async function','async function')
s=s.replace('/*GLBCHAR*/',g)
for n in ['tess','matt']:
    js=open(os.path.join(D,f'models/{n}.glb.js')).read()
    s=s.replace(f'<script src="models/{n}.glb.js"></script>',f'<script>{js}</script>')
open(os.path.join(D,'sample.html'),'w').write(s);print('ok',len(s))
