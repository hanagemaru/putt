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
const palette=['#101c14','#edf6e9','#a5de7f','#1b3022','#243d2b','#abc5a6','#f1cd86','#9ede8a','#0d140d','#27431f'];
assert.equal(fontHeight,16);
// Guard the corresponding game title style against accidental drift.
const entry=await readFile(new URL('../src/entry.ts',import.meta.url),'utf8');
const titleStyle=entry.match(/\.menu-title\s*\{([^}]+)\}/)[1];
for(const css of ['letter-spacing: 0.16em','color: #9ede8a','3px 0 #0d140d','-3px 0 #0d140d','0 3px #0d140d','0 -3px #0d140d','6px 6px 0 #27431f'])
  assert.ok(titleStyle.includes(css),'game title style changed: '+css);
function verifyPixels(b,holes,tour){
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
  assert.deepEqual(plte,Buffer.from(palette.map(c=>c.slice(1)).join(''),'hex'));
  const raw=inflateSync(Buffer.concat(chunks));
  assert.equal(raw.length,1201*630);
  // The expected full canvas includes every blank gap, so overlap, stray
  // strokes, concession markers and footer annotations all fail the test.
  const expected=Buffer.alloc(raw.length);
  function fill(x,y,w,h,color){
    assert.ok(x>=0&&y>=0&&x+w<=1200&&y+h<=630);
    for(let r=y;r<y+h;r++)expected.fill(color,r*1201+1+x,r*1201+1+x+w);
  }
  const areas=[];
  function label(value,x,y,w,h,preferred,color,align='center',weight=0){
    assert.ok(areas.every(a=>x>=a.x+a.w||x+w<=a.x||y>=a.y+a.h||y+h<=a.y),'overlapping boxes '+value);
    areas.push({x,y,w,h});
    const glyph=[...value].map(ch=>{
      const points=[];
      for(let r=0;r<fontHeight;r++)for(let c=0;c<fontWidth;c++)
        if(glyphs[ch][r]&(1<<(fontWidth-1-c)))points.push([c,r]);
      const min=points.length?Math.min(...points.map(p=>p[0])):0;
      const ink=points.length?Math.max(...points.map(p=>p[0]))-min+1:0;
      return {points,min,ink,advance:/[0-9]/.test(ch)?9:ink||4};
    });
    const units=glyph.map(g=>g.advance).reduce((s,n)=>s+n,0)+glyph.length-1;
    const scale=Math.min(preferred,Math.floor((w-weight)/units),Math.floor(h/13));
    assert.ok(scale>0);
    const used=units*scale+weight;
    let cursor=x+(align==='left'?0:align==='right'?w-used:Math.floor((w-used)/2));
    const top=y+Math.floor((h-13*scale)/2);
    for(const g of glyph){
      const start=cursor+Math.floor((g.advance-g.ink)*scale/2);
      for(const [c,r] of g.points){
        const px=start+(c-g.min)*scale,py=top+(r-2)*scale;
        assert.ok(px>=x&&py>=y&&px+scale+weight<=x+w&&py+scale<=y+h,'ink outside '+value);
        fill(px,py,scale+weight,scale,color);
      }
      cursor+=(g.advance+1)*scale;
    }
  }
  const relative=d=>d===0?'E':d>0?'+'+d:String(d);
  const color=d=>d===0?1:d>0?6:2;
  const total=holes.reduce((n,h)=>n+h.strokes,0),par=holes.reduce((n,h)=>n+h.par,0);
  areas.push({x:44,y:10,w:540,h:124});
  // Expected logo is rasterized from the game font and the menu CSS's
  // hard outline/shadow, with 2x offsets for its large title.
  const logoPoints=[];
  for(const [i,ch] of [...'PUTT'].entries()){
    const points=[];
    for(let r=0;r<fontHeight;r++)for(let c=0;c<fontWidth;c++)
      if(glyphs[ch][r]&(1<<(fontWidth-1-c)))points.push([c,r]);
    const min=Math.min(...points.map(p=>p[0])),max=Math.max(...points.map(p=>p[0]));
    const start=50+i*84+Math.floor((64-(max-min+1)*8)/2);
    for(const [c,r] of points)logoPoints.push([start+(c-min)*8,16+(r-2)*8]);
  }
  for(const [dx,dy,color] of [[12,12,9],[6,0,8],[-6,0,8],[0,6,8],[0,-6,8],[0,0,7]]){
    for(const [x,y] of logoPoints){
      assert.ok(x+dx>=44&&x+dx+13<=584&&y+dy>=10&&y+dy+8<=134,'logo outside header');
      fill(x+dx,y+dy,13,8,color);
    }
  }
  label(tour.toUpperCase(),616,32,540,84,4,5,'right');
  label(String(total),44,148,534,148,12,1,'center',2);
  label(relative(total-par),622,148,534,148,12,color(total-par),'center',2);
  label('STROKES',44,310,534,52,4,5);
  label('PAR '+par,622,310,534,52,4,5);
  for(const [i,h] of holes.entries()){
    const x=44+i*124;
    fill(x,382,118,194,i%2?4:3);
    label('H'+(i+1),x+6,392,106,39,3,5);
    label(String(h.strokes),x+6,442,106,65,5,1,'center',1);
    label(relative(h.strokes-h.par),x+6,518,106,52,4,color(h.strokes-h.par),'center',1);
  }
  label('HANAGE.APP',44,590,1112,26,2,5,'right');
  if(!raw.equals(expected)){
    const pos=raw.findIndex((v,i)=>v!==expected[i]);
    assert.fail('OGP pixel mismatch at '+(pos%1201-1)+','+Math.floor(pos/1201)+' expected '+expected[pos]+' got '+raw[pos]);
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
  verifyPixels(b,holes,tour);
  if(tour==='beginner')await writeFile('putt-ogp-'+lang+'-'+(conceded?'conceded':'mixed')+'.png',b);
  console.log('PASS: exact nine-hole scores, relative scores, colors, bounds:',page.href,'PNG bytes',b.length);
}
const extreme=scores(true,true);
const edge=await fetch(new URL('/api/share/v1/'+token('expert',extreme)+'/en.png',base));
assert.equal(edge.status,200);
verifyPixels(Buffer.from(await edge.arrayBuffer()),extreme,'expert');
console.log('PASS: maximum-width scores (99, +96) fit');
// Equal recorded scores must create byte-identical images irrespective of concession status.
const plain=scores(false),flagged=plain.map((h,i)=>({...h,holedOut:i!==2}));
const same=await Promise.all([plain,flagged].map(async holes=>{
  const r=await fetch(new URL('/api/share/v1/'+token('beginner',holes)+'/ja.png',base));
  assert.equal(r.status,200);
  return Buffer.from(await r.arrayBuffer());
}));
assert.deepEqual(same[0],same[1]);
console.log('PASS: no concession-specific marking or color in public PNG');
assert.equal((await fetch(new URL('/api/share/v1/invalid/ja',base))).status,404);
assert.equal((await fetch(new URL('/api/share/v1/'+token('beginner',scores(false))+'/ja',base),{method:'POST'})).status,405);
const health=await(await fetch(new URL('/api/health',base))).json();
assert.equal(health.database,false);
console.log('PASS: isolated preview with no production DB');
