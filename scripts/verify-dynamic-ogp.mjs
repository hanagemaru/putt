import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
const base=process.env.PREVIEW_URL;
assert.ok(base,'Missing preview URL');
const pars=[4,3,5,4,4,3,5,4,4];
const token=(tour,conceded)=>tour+'-'+Buffer.from(pars.flatMap((p,i)=>[p*2+Number(!(conceded&&i===2)),conceded&&i===2?p*2:p+Number(i%3===0)])).toString('base64url');
for(const tour of ['beginner','standard','advanced','expert'])for(const lang of ['ja','en']){
  const page=new URL('/api/share/v1/'+token(tour,lang==='en')+'/'+lang,base);
  const response=await fetch(page,{headers:{'User-Agent':'Twitterbot/1.0'},redirect:'manual'});
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes('summary_large_image'));
  assert.ok(html.includes(page.href+'.png'));
  assert.ok(html.includes(tour.toUpperCase()));
  assert.ok(html.includes('content="PUTT'));
  assert.ok(!html.includes('content="Putt'));
  assert.ok(html.includes(lang==='en'?'44':'39'));
  assert.ok(html.includes('tour='+tour+'&amp;lang='+lang+'&amp;utm_source=share&amp;utm_medium=share'));
  assert.ok(html.includes('location.replace('));
  assert.ok(!html.includes('<img '));
  const image=await fetch(page.href+'.png');
  assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/png');
  const b=Buffer.from(await image.arrayBuffer());
  assert.deepEqual([...b.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(b.readUInt32BE(16),1200);
  assert.equal(b.readUInt32BE(20),630);
  let p=8;const chunks=[];
  while(p<b.length){const n=b.readUInt32BE(p);if(b.toString('ascii',p+4,p+8)==='IDAT')chunks.push(b.subarray(p+8,p+8+n));p+=n+12;}
  assert.equal(p,b.length);
  assert.equal(inflateSync(Buffer.concat(chunks)).length,1201*630);
  console.log('PASS:',page.href,'PNG bytes',b.length);
}
assert.equal((await fetch(new URL('/api/share/v1/invalid/ja',base))).status,404);
assert.equal((await fetch(new URL('/api/share/v1/'+token('beginner',false)+'/ja',base),{method:'POST'})).status,405);
const health=await(await fetch(new URL('/api/health',base))).json();
assert.equal(health.database,false);
console.log('PASS: isolated preview with no production DB');
