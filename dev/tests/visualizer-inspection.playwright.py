#!/usr/bin/env python3
"""Run against localhost; set ZW_QA_ORIGIN to verify public deployment, no submits."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[2]
class Quiet(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
origin=os.getenv('ZW_QA_ORIGIN',f'http://127.0.0.1:{server.server_port}')
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for width,height in [(320,568),(390,844),(768,1024),(1637,950)]:
  for lang in ('','es/'):
   c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce')
   c.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).netloc==urlparse(origin).netloc else r.abort())
   c.add_init_script("localStorage.setItem('zw-consent-v2','deny')")
   pg=c.new_page()
   for code in ('3M+GP281','3M+BR201'):
    pg.goto(origin+'/'+lang+'visualizer/?car=kia-k5&wrap='+code,wait_until='domcontentloaded')
    pg.wait_for_function("(code)=>document.querySelector('#film-selection-code').textContent.trim()===code && document.querySelector('.car__img').src.includes('/kia-k5.webp') && !document.querySelector('#viz-inspection-link').hasAttribute('aria-disabled')",arg=code.replace('+',' '))
    primary=pg.locator('#viz-inspection-link'); wa=pg.locator('#film-cta-link')
    assert primary.is_visible() and wa.is_visible()
    pg.locator('.zw-chat-launcher').wait_for(state='visible')
    assert all(a.get_attribute('href') == primary.get_attribute('href') for a in pg.locator('[data-build-link]').all())
    visit=parse_qs(urlparse(pg.locator('[data-visit-link]').get_attribute('href')).query)
    assert visit['service']==['advise-me'] and visit['visit']==['1'] and visit['vehicle']==['Kia K5']
    params=parse_qs(urlparse(primary.get_attribute('href')).query)
    assert params['service']==['full-color-change'] and params['vehicle']==['Kia K5'] and code.replace('+',' ') in params['film'][0]
    assert 'Kia K5' in parse_qs(urlparse(wa.get_attribute('href')).query)['text'][0]
    assert 'WhatsApp' in wa.inner_text()
    # No form submission. Real click should be actionable despite sticky vehicle/chat.
    primary.click()
    pg.wait_for_selector('#consult-form')
    assert urlparse(pg.url).fragment=='consult-form'
    assert pg.locator('#f-car').input_value()=='Kia K5'
    assert code.replace('+',' ') in pg.locator('#f-finish').input_value()
    assert pg.locator('#f-service').input_value()=='full-color-change'
    # Verify the user can act on important fields and buttons, without dispatching a request.
    pg.locator('#f-car').click(trial=True)
    pg.locator('#f-service').click(trial=True)
    pg.locator('#form-send').click(trial=True)
   pg.goto(origin+'/'+lang,wait_until='domcontentloaded')
   if width==320 and not lang:
    # A slow/shared-model transition cannot send Lamborghini by mistake.
    assert pg.evaluate('''()=>{const make=document.querySelector('#car-make'),select=document.querySelector('#car-select'), a=document.querySelector('#viz-inspection-link'); make.value='Kia';make.dispatchEvent(new Event('change')); return a.getAttribute('aria-disabled')==='true'}''')
    assert pg.evaluate('''()=>{const make=document.querySelector('#car-make'),a=document.querySelector('#viz-inspection-link');make.value='Lamborghini';make.dispatchEvent(new Event('change'));return !a.hasAttribute('aria-disabled')}''')
    pg.wait_for_timeout(300)
    assert 'lamborghini' in pg.locator('.car__img').get_attribute('src')
   pg.locator('#car-make').select_option(label='Kia')
   pg.locator('#car-select').select_option('kia-k5')
   pg.wait_for_function("document.querySelector('.car__img').src.includes('/kia-k5.webp') && !document.querySelector('#viz-inspection-link').hasAttribute('aria-disabled')")
   pg.locator('[data-set-film="pink"]').evaluate('(e)=>e.click()')
   primary=pg.locator('#viz-inspection-link'); assert primary.is_visible()
   # Locally entered fields/other scope must not be overwritten.
   pg.locator('#f-service').select_option('partial-wrap')
   primary.click(); assert pg.locator('#f-service').input_value()=='partial-wrap'
   assert pg.locator('#f-car').input_value()=='Kia K5'
   assert pg.locator('#f-finish').input_value() and urlparse(pg.url).fragment=='consult-form'
   assert pg.locator('#film-cta-link').is_visible()
   pg.goto(origin+'/'+lang+'films/',wait_until='domcontentloaded')
   pg.locator('.film__link').first.click()
   pg.wait_for_function("document.querySelector('#f-service') && document.querySelector('#f-service').value==='full-color-change'",timeout=4000)
   assert pg.locator('#f-service').input_value()=='full-color-change' and 'BR120' in pg.locator('#f-finish').input_value(), (pg.url,pg.locator('#f-service').input_value(),pg.locator('#f-finish').input_value())
   print(width,lang or 'en','passed',flush=True)
   c.close()
 b.close()
server.shutdown()
