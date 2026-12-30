#!/usr/bin/env python3
"""Browser geometry regression for the two site visualizers (requires playwright).

Run from repository root with a Python environment containing playwright + WebKit:
    python dev/tests/visualizer-geometry.playwright.py
Tests only a localhost copy. No real leads, analytics or third-party requests.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from urllib.parse import urlparse
from collections import defaultdict
from html.parser import HTMLParser
import re
import json
import sys
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(os.environ.get('VIZ_QA_OUT','/tmp/zw-viz-mask-qa'))
OUT.mkdir(parents=True,exist_ok=True)
APP=(ROOT/'app.js').read_text()
BLOCK=APP[APP.index('  var CARS = {'):APP.index('  var siteAsset')]
CARS={key: {'src':src.split('?')[0], 'mask':mask, 'w':int(w),'h':int(h),'name':name}
      for key,src,mask,w,h,name in re.findall(r'"([\w-]+)": \{ src: "([^"]+)", mask: "([^"]+)", w: (\d+), h: (\d+), name: "([^"]+)" \}',BLOCK)}
class CarParser(HTMLParser):
    def __init__(self):super().__init__();self.carselect=False;self.group=None;self.models=[]
    def handle_starttag(self,tag,attributes):
        a=dict(attributes)
        if tag=='select' and a.get('id')=='car-select':self.carselect=True
        elif self.carselect and tag=='optgroup':self.group=a['label']
        elif self.carselect and tag=='option' and a['value'] in CARS:self.models.append({'make':self.group,'key':a['value'],**CARS[a['value']]})
    def handle_endtag(self,tag):
        if tag=='select' and self.carselect:self.carselect=False
        if tag=='optgroup':self.group=None
parser=CarParser();parser.feed((ROOT/'visualizer/index.html').read_text()); MODELS=parser.models
assert len(MODELS)==len(CARS) and {p['key'] for p in MODELS}==set(CARS), (len(MODELS),len(CARS))
FILMS=['shift','pink','glossblack','pearlsatin','mattepurple','twcherry','neongreen']
SIZES=[(320,568),(375,812),(390,844),(430,932),(768,1024),(1637,950)]
class Quiet(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet); Thread(target=server.serve_forever,daemon=True).start(); base=f'http://127.0.0.1:{server.server_port}'
MEASURE='''(async ({models,films})=>{
const car=document.querySelector('.car'),img=car.querySelector('.car__img'),make=document.querySelector('#car-make'),model=document.querySelector('#car-select');
const layers=[car,img,car.querySelector('.car__film'),car.querySelector('.car__film--next'),car.querySelector('.car__squeegee')];
function rect(el){const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}
const pause=()=>new Promise(r=>setTimeout(r,8));
let count=0,maxDelta=0; const failures=[];
for(const data of models){
 if(make.value!==data.make){make.value=data.make;make.dispatchEvent(new Event('change'));}
 if(model.value!==data.key || !img.src.includes('/'+data.src)) {model.value=data.key; model.dispatchEvent(new Event('change'));}
 const deadline=Date.now()+4000;
 while((!img.currentSrc.includes('/'+data.src) || !img.complete || !getComputedStyle(car).getPropertyValue('--mask').includes(data.mask)) && Date.now()<deadline)await pause();
 if(!img.currentSrc.includes('/'+data.src)||!img.complete||img.naturalWidth!==data.w||img.naturalHeight!==data.h||!getComputedStyle(car).getPropertyValue('--mask').includes(data.mask)){failures.push([data.key,'asset mismatch',img.currentSrc,img.naturalWidth,img.naturalHeight,getComputedStyle(car).getPropertyValue('--mask')]);continue;}
 for(const film of films){
  const tile=document.querySelector(`[data-set-film="${film}"]`); if(!tile) {failures.push([data.key,film,'missing tile']);continue;}
  tile.click(); const active=car.getAttribute('data-film');
  const photo=rect(img); let d=0;for(const l of layers){const b=rect(l); for(let i=0;i<4;i++)d=Math.max(d,Math.abs(photo[i]-b[i]));}
  const cs=getComputedStyle(layers[2]); const sculpt=getComputedStyle(layers[2],'::before');
  maxDelta=Math.max(maxDelta,d); count++;
  if(active!==film||d>0.25||Math.abs(photo[2]/photo[3]-2)>0.004||!cs.maskImage.includes(data.mask)||cs.maskSize!=='contain'||!sculpt.backgroundImage.includes(data.src)||sculpt.backgroundSize!=='contain'||cs.mixBlendMode!=='multiply') failures.push([data.key,film,active,d,photo,cs.maskImage,cs.maskSize,sculpt.backgroundImage,sculpt.backgroundSize,cs.mixBlendMode]);
 }
}
return {count,maxDelta,failures};})'''
try:
 with sync_playwright() as p:
    b=p.webkit.launch(headless=True)
    # Same engine and the exact real pages (full tool plus home mini); all 79 model
    # transitions exercised for each viewport and seven films, incl. light sculpt.
    for width,height in SIZES:
      ctx=b.new_context(viewport={'width':width,'height':height},reduced_motion='reduce',device_scale_factor=1,has_touch=width<500,is_mobile=width<500)
      ctx.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).hostname=='127.0.0.1' else r.abort())
      pg=ctx.new_page()
      for route in ['/visualizer/','/']:
        pg.goto(base+route,wait_until='domcontentloaded');pg.wait_for_selector('#car-make',state='attached')
        pg.locator('.car__img').scroll_into_view_if_needed()
        result=pg.evaluate(MEASURE,{'models':MODELS,'films':FILMS});
        print(width,height,route,json.dumps(result),flush=True)
        assert result['count']==len(CARS)*len(FILMS) and not result['failures'],(width,height,route,result)
      ctx.close()
    b.close()
finally:server.shutdown()
print(f'PASS {len(CARS)} models × {len(SIZES)} viewports × 2 surfaces × {len(FILMS)} films = {len(CARS)*len(SIZES)*2*len(FILMS)} browser geometry checks.',flush=True)
