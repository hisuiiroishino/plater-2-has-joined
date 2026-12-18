# Builds the 3D game (game.html) from the 2D game (../index.html) + r3.js + chars.js + glbchar.js + models.
import re, base64, os
D = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(D, '..', 'index.html')).read()
def rep(old, new, count=1):
    global src
    assert old in src, 'missing: ' + old[:80]
    src = src.replace(old, new, count)
rep("const cx=WC.getContext('2d');", "let cx=WC.getContext('2d');window.__swapCx=c=>{const o=cx;cx=c;return o};")
rep("function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;G.t+=dt;update(dt);render();present();requestAnimationFrame(loop)}",
    "function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;G.t+=dt;update(dt);let ok=false;if(window.R3&&R3.active()){try{R3.frame(dt);ok=true}catch(err){console.error(err);window.__NO3D=1}}if(!ok){if(window.R3)R3.hide();render();present();}requestAnimationFrame(loop)}")
rep("const FP=(id,x,y,kind,w,h,extra)=>prop(id,x,y,w||12,h||6,e=>F[kind](e),extra);",
    "const FP=(id,x,y,kind,w,h,extra)=>prop(id,x,y,w||12,h||6,e=>F[kind](e),Object.assign({fk:kind},extra));")
rep("const TREE=(x,y,kind,s,extra)=>prop('tree'+x+'_'+y,x,y,8,4,()=>kind==='pine'?pine(x,y,s||1,extra):kind==='bush'?bush(x,y,extra):oak(x,y,s||1,extra));",
    "const TREE=(x,y,kind,s,extra)=>prop('tree'+x+'_'+y,x,y,8,4,()=>kind==='pine'?pine(x,y,s||1,extra):kind==='bush'?bush(x,y,extra):oak(x,y,s||1,extra),{tree:kind,ts:s,tx:extra});")
rep('content="A short cozy pixel-art story game', 'content="A short cozy 3D anime story game')
chars = open(os.path.join(D, 'chars.js')).read().replace('export function makeChar', 'function makeChar')
glbc = open(os.path.join(D, 'glbchar.js')).read().replace('export async function', 'async function')
r3 = open(os.path.join(D, 'r3.js')).read().replace('/*CHARS*/', chars + '\n' + glbc)
models = ''
for n in ['tess', 'matt', 'eve', 'cute']:
    b = base64.b64encode(open(os.path.join(D, 'models', n + '.glb'), 'rb').read()).decode()
    models += f'window.__GLB=window.__GLB||{{}};window.__GLB["{n}"]="data:model/gltf-binary;base64,{b}";\n'
for bn in sorted(os.listdir(os.path.join(D, 'bg'))):
    if bn.endswith('.jpg') and not bn.endswith('_full.jpg'):
        bb = base64.b64encode(open(os.path.join(D, 'bg', bn), 'rb').read()).decode()
        models += f'window.__BG=window.__BG||{{}};window.__BG["{bn[:-4]}"]="data:image/jpeg;base64,{bb}";\n'

for fn in sorted(os.listdir(os.path.join(D, 'models', 'ph'))):
    if fn.endswith('.glb'):
        fb = base64.b64encode(open(os.path.join(D, 'models', 'ph', fn), 'rb').read()).decode()
        models += f'window.__PH=window.__PH||{{}};window.__PH["{fn[:-4]}"]="data:model/gltf-binary;base64,{fb}";\n'
for fn in sorted(os.listdir(os.path.join(D, 'tex'))):
    if fn.endswith('.jpg'):
        fb = base64.b64encode(open(os.path.join(D, 'tex', fn), 'rb').read()).decode()
        models += f'window.__TEX=window.__TEX||{{}};window.__TEX["{fn[:-4]}"]="data:image/jpeg;base64,{fb}";\n'
for mn in sorted(os.listdir(os.path.join(D, 'music'))):
    if mn.endswith('.mp3'):
        mb = base64.b64encode(open(os.path.join(D, 'music', mn), 'rb').read()).decode()
        models += f'window.__MUS=window.__MUS||{{}};window.__MUS["{mn[:-4]}"]="data:audio/mpeg;base64,{mb}";\n'

import io
from PIL import Image
for cn in ['dinner', 'fire', 'joust', 'dance']:
    im = Image.open(os.path.join(D, '..', 'cutscenes', 'gen', cn + '.png')).convert('RGB').resize((1600, 900), Image.LANCZOS)
    bb = io.BytesIO(); im.save(bb, 'JPEG', quality=84)
    models += f'window.__CUT=window.__CUT||{{}};window.__CUT["{cn}"]="data:image/jpeg;base64,{base64.b64encode(bb.getvalue()).decode()}";\n'
models += open(os.path.join(D, '..', 'cutscenes', 'cutscene.js')).read() + '\n'
head = ('<script>' + models + '</script>\n'
        '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>\n')
rep('</head>', head + '</head>')
credit = '<div style="position:absolute;bottom:-30px;left:0;font-size:12px;opacity:.45">3D characters based on “Taila” by Partaevil; “Anime Character Model - Boy”, “Eve - Character Model” and “Cute Anime Girl” by VR Avatars (Sketchfab, CC BY 4.0). Skies, furniture and textures from Poly Haven (CC0). Music by Kevin MacLeod (incompetech.com), CC BY 4.0</div>'
rep('<div id="mute"', credit + '<div id="mute"')
i = src.rindex('</body>')
src = src[:i] + '<script type="module">\n' + r3 + '\n</script>\n' + src[i:]
open(os.path.join(D, 'game.html'), 'w').write(src)
print('ok', len(src))
