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
 // Temporary QA: real touch events against the deployed game, not just result previews.
 for (const [lang,width,height] of [['ja',390,844],['en',320,640]]) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  try {
   const page=await context.newPage();
   await page.goto(new URL('/?tour=beginner&lang='+lang,base).href);
   const adjust=page.locator('#hud-adjust'), panel=page.locator('#tuning-panel'), backdrop=page.locator('#tuning-backdrop'), stroke=page.locator('#stroke'), shot=page.locator('#hud-shot-value');
   await page.locator('#hud-hole-number').waitFor({state:'visible'});
   await page.touchscreen.tap(width/2,height/2);
   await stroke.waitFor({state:'visible'});await adjust.waitFor({state:'visible'});
   const origShot=await shot.innerText();
   const tapId=async id=>{const b=await page.locator('#'+id).boundingBox();assert.ok(b,id);await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
   const open=async()=>{await tapId('hud-adjust');await panel.waitFor({state:'visible'});assert.equal(await backdrop.isVisible(),true);};
   const closed=async()=>{await panel.waitFor({state:'hidden'});assert.equal(await backdrop.isVisible(),false);assert.equal(await shot.innerText(),origShot);assert.equal(await stroke.isVisible(),true);};
   await page.evaluate(()=>{window.__tuningEvents=[];for(const id of ['stroke','home-button','stroke-back','stroke-cup-check'])for(const event of ['pointerdown','pointerup','click'])document.getElementById(id).addEventListener(event,()=>window.__tuningEvents.push(id+':'+event));});
   await open();
   const slider=page.locator('#putter-power');const before=await slider.inputValue(), b=await slider.boundingBox();assert.ok(b);
   await page.touchscreen.tap(b.x+b.width*0.8,b.y+b.height/2);
   assert.notEqual(await slider.inputValue(),before);assert.equal(await panel.isVisible(),true);
   await page.touchscreen.tap(width/2,height/2);await closed();
   for(const id of ['home-button','stroke-back','stroke-cup-check','hud-adjust']) {
    await open();const b=await page.locator('#'+id).boundingBox();assert.ok(b);
    const x=b.x+b.width/2,y=b.y+b.height/2;
    assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).id,[x,y]),'tuning-backdrop');
    await page.touchscreen.tap(x,y);await closed();
    assert.equal(await page.locator('#home-dialog').isVisible(),false);
   }
   assert.deepEqual(await page.evaluate(()=>window.__tuningEvents),[],'No underlying pointer or click events during dismissal');
   await tapId('home-button');await page.locator('#home-dialog').waitFor({state:'visible'});await tapId('home-cancel');await page.locator('#home-dialog').waitFor({state:'hidden'});
   await tapId('stroke-cup-check');await stroke.waitFor({state:'hidden'});assert.equal(await adjust.isVisible(),true);
   await page.touchscreen.tap(width/2,height/2);await stroke.waitFor({state:'visible'});
   await tapId('stroke-back');await adjust.waitFor({state:'hidden'});
   console.log('PASS: real touch dismissal, slider, no click-through to stroke/home/camera/back, normal next taps',lang,width,height);
  }finally{await context.close();}
 }
}finally{await browser.close();}
