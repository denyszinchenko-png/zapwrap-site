#!/usr/bin/env python3
"""Check mobile chat button avoids form click targets. No third-party or real leads."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[2]
class Quiet(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);Thread(target=server.serve_forever,daemon=True).start()
origin=os.getenv('ZW_QA_ORIGIN',f'http://127.0.0.1:{server.server_port}')
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for width,height in [(320,568),(375,812),(390,844),(430,932),(720,900),(768,1024),(860,900),(1637,950)]:
  for lang in ('','es/'):
   c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<=720,has_touch=width<=720,reduced_motion='reduce')
   c.add_init_script("localStorage.setItem('zw-consent-v2','deny')")
   c.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).netloc==urlparse(origin).netloc else r.abort())
   pg=c.new_page();pg.goto(origin+'/'+lang+'?service=full-color-change#consult-form',wait_until='domcontentloaded')
   pg.locator('.zw-chat-form-area .zw-chat-launcher').wait_for(state='visible')
   info=pg.evaluate('''()=>{const b=document.querySelector('.zw-chat-launcher').getBoundingClientRect();const fields=[...document.querySelector('#consult-form').querySelectorAll('input,select,textarea,button,.pref__opt,.photos__pick')].filter(e=>e.getBoundingClientRect().width>4&&e.getBoundingClientRect().height>4&&!e.closest('.hp'));return {chat:[b.x,b.right,b.width,b.height],fieldLeft:Math.min(...fields.map(e=>e.getBoundingClientRect().left))}}''')
   if width<=860:
    assert info['chat'][2]>=44 and info['chat'][3]>=44 and info['chat'][1]<=info['fieldLeft'],(width,lang,info)
   else: assert info['chat'][2]>100
   launcher=pg.locator('.zw-chat-launcher');launcher.click()
   assert pg.locator('#zw-chat-panel').is_visible() and pg.locator('.zw-chat-start').is_visible()
   pg.locator('.zw-chat-close').click();assert not pg.locator('#zw-chat-panel').is_visible()
   # Verify the launcher stays accessible after clicking/scrolling within the form.
   for field in ('#f-name','#f-contact','#f-notes','#form-send'):
    pg.locator(field).click(trial=True)
   pg.evaluate('window.scrollTo(0,0)');pg.wait_for_function("!document.querySelector('.zw-live-chat').classList.contains('zw-chat-form-area')")
   assert launcher.bounding_box()['width']>100
   print(width,lang or 'en',info,flush=True)
   c.close()
 b.close()
server.shutdown()
