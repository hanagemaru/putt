import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
const base=process.env.PREVIEW_URL;
assert.ok(base,'Missing preview URL');
const pars=[4,3,5,4,4,3,5,4,4];
const deltas=[-1,0,0,2,-2,1,1,0,2];
const scores=(conceded,extreme=false)=>pars.map((par,i)=>({
  par,holedOut:!(conceded&&i===2),strokes:extreme?99:conceded&&i===2?par*2:par+deltas[i]
}));
const token=(tour,holes)=>tour+'-'+Buffer.from(holes.flatMap(h=>[h.par*2+Number(h.holedOut),h.strokes])).toString('base64url');
// Compare the actual indexed PNG pixels, not merely its dimensions, using the
// generated game font. Each band must contain exactly the expected glyphs/colors.
const fontSource=await readFile(new URL('../src/server/ogp-font.ts',import.meta.url),'utf8');
const fontWidth=Number(fontSource.match(/FONT_WIDTH=(\d+);/)[1]);
const fontHeight=Number(fontSource.match(/FONT_HEIGHT=(\d+);/)[1]);
const glyphs=JSON.parse(fontSource.match(/GLYPHS:Record<string,number\[\]>=(\{.*\});/)[1]);
const palette=['#101c14','#edf6e9','#a5de7f','#1b3022','#243d2b','#abc5a6','#f1cd86'];
function verifyPixels(b,holes){
  assert.deepEqual([...b.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(b.readUInt32BE(16),1200);
  assert.equal(b.readUInt32BE(20),630);
  let p=8;const chunks=[];let plte;
  while(p<b.length){
    const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);
    if(type==='IDAT')chunks.push(b.subarray(p+8,p+8+n));
    if(type==='PLTE')plte=b.subarray(p+8,p+8+n);
    p+=n+12;
  }
  assert.equal(p,b.length);
  assert.ok(plte);
  assert.deepEqual(plte.subarray(0,palette.length*3),Buffer.from(palette.map(c=>c.slice(1)).join(''),'hex'));
  const raw=inflateSync(Buffer.concat(chunks));
  assert.equal(raw.length,1201*630);
  for(let y=0;y<630;y++)assert.equal(raw[y*1201],0);
  function checkBand(i,value,y,scale,color,height){
    const x=24+i*61,background=i%2?4:3;
    const left=30-Math.floor(value.length*fontWidth*scale/2);
    assert.ok(left>=0 && left+value.length*fontWidth*scale<=60 && fontHeight*scale<=height);
    const expected=new Uint8Array(60*height).fill(background);
    for(const [j,ch] of [...value].entries()){
      assert.ok(glyphs[ch]?.some(Boolean),'Missing visible glyph '+ch);
      for(let r=0;r<fontHeight;r++)for(let c=0;c<fontWidth;c++){
        if(!(glyphs[ch][r]&(1<<(fontWidth-1-c))))continue;
        for(let sy=0;sy<scale;sy++)for(let sx=0;sx<scale;sx++){
          expected[(r*scale+sy)*60+left+(j*fontWidth+c)*scale+sx]=color;
        }
      }
    }
    for(let r=0;r<height*2;r++)for(let c=0;c<120;c++){
      assert.equal(raw[(y*2+r)*1201+1+x*2+c],expected[Math.floor(r/2)*60+Math.floor(c/2)],'H'+(i+1)+' '+value+' pixel '+c+','+r);
    }
    // The one-pixel gap between cells must remain untouched.
    for(let r=0;r<height*2;r++)assert.equal(raw[(y*2+r)*1201+1+(x+60)*2],0);
  }
  for(const [i,h] of holes.entries()){
    const score=String(h.strokes)+(h.holedOut?'':'*'),d=h.strokes-h.par;
    const relative=d===0?'E':d>0?'+'+d:String(d);
    const fit=s=>Math.min(2,Math.floor(60/(s.length*fontWidth)));
    checkBand(i,'H'+(i+1),206,1,5,16);
    checkBand(i,score,222,fit(score),h.holedOut?1:6,32);
    checkBand(i,relative,254,fit(relative),d<0?2:d>0?6:1,32);
  }
}
for(const tour of ['beginner','standard','advanced','expert'])for(const lang of ['ja','en'])for(const conceded of [false,true]){
  const holes=scores(conceded);
  const page=new URL('/api/share/v1/'+token(tour,holes)+'/'+lang,base);
  const response=await fetch(page,{headers:{'User-Agent':'Twitterbot/1.0'},redirect:'manual'});
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes('summary_large_image'));
  assert.ok(html.includes(page.href+'.png'));
  assert.ok(html.includes(tour.toUpperCase()));
  assert.ok(html.includes('content="PUTT'));
  assert.ok(!html.includes('content="Putt'));
  assert.ok(html.includes(conceded?'44':'39'));
  assert.ok(html.includes('tour='+tour+'&amp;lang='+lang+'&amp;utm_source=share&amp;utm_medium=share'));
  assert.ok(html.includes('location.replace('));
  assert.ok(!html.includes('<img '));
  const image=await fetch(page.href+'.png');
  assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/png');
  const b=Buffer.from(await image.arrayBuffer());
  verifyPixels(b,holes);
  if(tour==='beginner')await writeFile('putt-ogp-'+lang+'-'+(conceded?'conceded':'mixed')+'.png',b);
  console.log('PASS: exact nine-hole scores, relative scores, colors, bounds:',page.href,'PNG bytes',b.length);
}
const extreme=scores(true,true);
const edge=await fetch(new URL('/api/share/v1/'+token('expert',extreme)+'/en.png',base));
assert.equal(edge.status,200);
verifyPixels(Buffer.from(await edge.arrayBuffer()),extreme);
console.log('PASS: maximum-width scores (99, 99*, +96) fit');
assert.equal((await fetch(new URL('/api/share/v1/invalid/ja',base))).status,404);
assert.equal((await fetch(new URL('/api/share/v1/'+token('beginner',scores(false))+'/ja',base),{method:'POST'})).status,405);
const health=await(await fetch(new URL('/api/health',base))).json();
assert.equal(health.database,false);
console.log('PASS: isolated preview with no production DB');
