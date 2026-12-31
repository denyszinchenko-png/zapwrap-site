// Run with a local static HTTP server. All outbound requests are intercepted.
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
const base=process.env.TEST_URL || 'http://127.0.0.1:8165';
const future=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch({headless:true,...(engine.name()==='chromium'?{channel:'chrome'}:{})});
  for (const width of [320,390,1280]) {
    for (const lang of ['en','es']) {
      const context=await browser.newContext({viewport:{width,height:844}});
      const payloads=[], pageErrors=[];
      await context.route('**/*',async route=>{
        const req=route.request();
        if(req.url().startsWith(base+'/')) return route.continue();
        if(req.url().includes('/rest/v1/quote_requests') && req.method()==='POST') {
          payloads.push(req.postDataJSON());
          return route.fulfill({status:201,headers:{'access-control-allow-origin':'*'},body:''});
        }
        if(req.method()==='OPTIONS') return route.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'*'}});
        return route.abort();
      });
      const page=await context.newPage();
      page.on('pageerror',e=>pageErrors.push(e.message));
      const path=lang==='en'?'/inspection/':'/es/inspection/';
      await page.goto(base+path+'?utm_source=google&utm_medium=organic&utm_campaign=gbp_booking');
      await page.locator('#consent-no').click();
      assert.equal(await page.locator('#form-send').isEnabled(),true);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      await page.locator('#f-car').fill('Mock test vehicle');
      await page.locator('#f-service').selectOption('chrome-delete');
      await page.locator('#f-name').fill('Automated local test');
      await page.locator('#f-contact').fill('2395550134');
      await page.locator('#f-notes').fill('Intercepted completely; not a real lead');
      await page.locator('#f-appointment-date').fill('2020-01-01');
      await page.locator('#f-appointment-time').fill('12:00');
      await page.locator('#form-send').click();
      assert.equal(payloads.length,0);
      await page.locator('#f-appointment-date').fill(future);
      await page.locator('#f-appointment-time').fill('12:30');
      await page.locator('#form-send').click();
      await page.locator('#form-state.is-ok').waitFor({timeout:5000});
      assert.equal(payloads.length,1);
      assert.equal(payloads[0].lang,lang);
      assert.equal(payloads[0].page,path);
      assert.equal(payloads[0].campaign.utm_campaign,'gbp_booking');
      assert.ok(payloads[0].notes.includes(future+' at 12:30'));
      assert.match(payloads[0].notes,/not confirmed/);
      assert.equal(payloads[0].service_key,'chrome-delete');
      assert.equal(payloads[0].photos.length,0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
      assert.deepEqual(pageErrors,[]);
      console.log('OK',engine.name(),width,lang);
      await context.close();
    }
  }
  await browser.close();
}
