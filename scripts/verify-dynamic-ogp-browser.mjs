import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.PREVIEW_URL;
assert.ok(base);
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
try{
 for(const [lang,tour,review,width,height] of [['ja','beginner','0',320,480],['ja','standard','1',390,844],['en','advanced','0',320,480],['en','expert','1',390,844]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  try{
   const page=await context.newPage();
   await page.addInitScript(()=>{window.open=(url)=>{window.__intent=String(url);return null;};});
   const url=new URL('/',base);url.search=new URLSearchParams({lang,tour,resultPreview:'1',review}).toString();
   await page.goto(url.href);
   const button=page.locator('#score-share');
   await button.waitFor({state:'visible'});assert.equal(await button.innerText(),lang==='ja'?'Xでポスト':'POST ON X');
   assert.equal(await page.locator('#score-overlay').isVisible(),true);
   await page.screenshot({path:'putt-ogp-'+lang+'-'+width+'-result.png'});
   assert.equal(await page.title(),'PUTT');
   assert.equal(await page.locator('.share-card-image img').count(),0,'no eager image');
   await button.click();
   const dialog=page.locator('.share-confirm-dialog');
   await dialog.waitFor({state:'visible'});
   assert.equal(await dialog.locator('h1,h2,h3').count(),0);
   assert.equal(await page.evaluate(()=>window.__intent),undefined,'first tap only opens preview');
   await dialog.locator('.share-confirm-back').click();
   await dialog.waitFor({state:'hidden'});
   assert.equal(await button.evaluate(el=>el===document.activeElement),true);
   await button.click();
   const preview=dialog.locator('img');
   await page.waitForFunction(()=>{const i=document.querySelector('.share-card-image img');return i?.complete&&i.naturalWidth===1200&&i.naturalHeight===630;});
   const bounds=await dialog.boundingBox();
   assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1);
   await page.screenshot({path:'putt-ogp-'+lang+'-'+width+'-confirm.png'});
   const previewSrc=await preview.getAttribute('src');
   await dialog.locator('.share-confirm-post').click();
   await dialog.waitFor({state:'hidden'});
   const intent=new URL(await page.evaluate(()=>window.__intent));
   assert.equal(intent.hostname,'twitter.com');assert.ok(intent.searchParams.get('text').startsWith('PUTT'));assert.ok(intent.searchParams.get('text').includes(review==='1'?'44':'39'));
   const card=new URL(intent.searchParams.get('url'));assert.equal(card.origin,new URL(base).origin);
   assert.ok(card.pathname.includes('/api/share/v1/'+tour+'-'));
   assert.equal(previewSrc,card.href+'.png');
   let blocked=0;
   await page.route(card.href+'.png',route=>{blocked++;return route.abort();});
   await page.reload();
   await button.click();
   await dialog.locator('.share-card-status').filter({hasText:lang==='ja'?'画像を確認できませんでした':'Image unavailable'}).waitFor();
   assert.equal(blocked,1);
   assert.ok(await dialog.locator('.share-confirm-post').isEnabled());
   await dialog.locator('.share-confirm-post').click();
   await dialog.waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>window.__intent),intent.href,'posting remains possible after image failure');
   await button.click();
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   await page.unroute(card.href+'.png');
   const img=await context.newPage();await img.goto(card.href+'.png');await img.locator('img').waitFor({state:'visible'});
   assert.equal(await img.locator('img').evaluate(e=>e.naturalWidth),1200);
   await img.screenshot({path:'putt-ogp-'+lang+'-'+width+'-image.png'});await img.close();
   const dest=new URL('/',base);dest.search=new URLSearchParams({tour,lang,utm_source:'share',utm_medium:'share'}).toString();
   await page.goto(card.href);await page.waitForURL(dest.href);
   await page.locator('#hud-hole-number').waitFor({state:'visible'});
   assert.ok((await page.locator('#hud-hole-number').innerText()).length>0);
   console.log('PASS: confirmation, image failure, PUTT title, exact PNG and direct tour launch',lang,tour,width,height,page.url());
  }finally{await context.close();}
 }
}finally{await browser.close();}
