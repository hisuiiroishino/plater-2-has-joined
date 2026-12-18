import base64,io,json
from PIL import Image
imgs={}
for n in ['dinner','fire','joust','dance']:
    im=Image.open(f'gen/{n}.png').convert('RGB'); pass
    b=io.BytesIO(); im.save(b,'JPEG',quality=88); imgs[n]='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
mus={k:'data:audio/mpeg;base64,'+base64.b64encode(open(f'../3d/music/{v}.mp3','rb').read()).decode() for k,v in {'dinner':'cozy','beachfire':'night','joust':'faire','dance':'wedding'}.items()}
js=open('cutscene.js').read()
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Player 2 Has Joined: cutscene preview</title><style>
html,body{{margin:0;height:100%;background:#120c10;color:#f6ead8;font-family:Georgia,serif}}
.w{{max-width:900px;margin:0 auto;padding:28px 18px;text-align:center}}
h1{{font-weight:normal;letter-spacing:.04em;margin:.2em 0}} p{{opacity:.8}}
.g{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-top:22px}}
button{{font:inherit;color:inherit;background:#2a1c24;border:1px solid #6b4a58;border-radius:12px;padding:0;cursor:pointer;overflow:hidden}}
button img{{width:100%;display:block;aspect-ratio:16/9;object-fit:cover}} button span{{display:block;padding:10px}}
.all{{padding:14px 26px;font-size:18px;margin-top:18px;background:#7a3550;border-color:#b0607e}}
</style></head><body><div class="w"><h1>Anime cutscenes</h1><p>Preview for Matt. Tap one to play, or play them all. Tap during a cutscene to skip a shot.</p>
<button class="all" id="all">▶ Play all four</button><div class="g" id="g"></div></div>
<script>window.__CUT={json.dumps(imgs)};const MUS={json.dumps(mus)};</script>
<script>{js}</script>
<script>
const L=[['dinner','Chapter 1 · The first dinner'],['beachfire','Chapter 3 · Fire on the beach'],['joust','Chapter 5 · The joust'],['dance','The wedding dance (just for fun)']];
let au=null;function music(n){{if(au){{au.pause()}}au=new Audio(MUS[n]);au.volume=.5;au.loop=true;au.play().catch(()=>{{}})}}
async function run(n){{music(n);await CUT.play(n);if(au){{au.pause();au=null}}}}
const g=document.getElementById('g');for(const [n,t] of L){{const b=document.createElement('button');const im=document.createElement('img');im.src=__CUT[CUT.SCENES[n].img];const s=document.createElement('span');s.textContent=t;b.append(im,s);b.addEventListener('click',()=>run(n));g.append(b)}}
document.getElementById('all').addEventListener('click',async()=>{{for(const [n] of L)await run(n)}});
</script></body></html>'''
open('preview.html','w').write(html); print(len(html))
