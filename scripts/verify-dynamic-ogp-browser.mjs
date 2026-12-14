import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.PREVIEW_URL;
assert.ok(base);
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
try{
 for(const [lang,tour,review] of [['ja','beginner','0'],['en','expert','1']]){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  try{
   const page=await context.newPage();
   await page.addInitScript(()=>{window.open=(url)=>{window.__intent=String(url);return null;};});
   const url=new URL('/',base);url.search=new URLSearchParams({lang,tour,resultPreview:'1',review}).toString();
   await page.goto(url.href);
   const button=page.locator('#score-share');
   await button.waitFor({state:'visible'});assert.equal(await button.innerText(),lang==='ja'?'Xでポスト':'POST ON X');
   assert.equal(await page.locator('#score-overlay').isVisible(),true);
   await page.screenshot({path:'putt-ogp-'+lang+'-result.png'});
   await button.click();
   const intent=new URL(await page.evaluate(()=>window.__intent));
   assert.equal(intent.hostname,'twitter.com');assert.ok(intent.searchParams.get('text').includes(review==='1'?'44':'39'));
   const card=new URL(intent.searchParams.get('url'));assert.equal(card.origin,new URL(base).origin);
   assert.ok(card.pathname.includes('/api/share/v1/'+tour+'-'));
   const img=await context.newPage();await img.goto(card.href+'.png');await img.locator('img').waitFor({state:'visible'});
   assert.equal(await img.locator('img').evaluate(e=>e.naturalWidth),1200);
   await img.screenshot({path:'putt-ogp-'+lang+'-image.png'});await img.close();
   const dest=new URL('/',base);dest.search=new URLSearchParams({tour,lang,utm_source:'share',utm_medium:'share'}).toString();
   await page.goto(card.href);await page.waitForURL(dest.href);
   await page.locator('#hud-hole-number').waitFor({state:'visible'});
   assert.ok((await page.locator('#hud-hole-number').innerText()).length>0);
   console.log('PASS: real result X button, PNG and direct tour launch',lang,tour,page.url());
  }finally{await context.close();}
 }
}finally{await browser.close();}
