// QA/build-time utility only. The emitted source is committed, not a runtime dependency.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const source=await readFile('src/fonts/dotgothic16-en-00.woff2');
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  const atlas=await page.evaluate(async data=>{
    const face=new FontFace('ActualPuttFont','url(data:font/woff2;base64,'+data+')');
    document.fonts.add(await face.load());
    const canvas=document.createElement('canvas'); canvas.width=16;canvas.height=20;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.font='16px ActualPuttFont';ctx.textBaseline='alphabetic';ctx.fillStyle='white';
    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 +-*./:';
    const advance=Math.max(...[...chars].map(ch=>Math.ceil(Math.max(ctx.measureText(ch).width,ctx.measureText(ch).actualBoundingBoxRight))))+1;
    if(advance<6||advance>16)throw Error('Unexpected font advance '+advance);
    const glyphs={};let top=20,bottom=0;
    for(const char of chars){
      ctx.clearRect(0,0,16,20);ctx.fillText(char,0,16);
      const pixels=ctx.getImageData(0,0,16,20).data;const rows=[];
      for(let y=0;y<20;y++){
        let row=0;
        for(let x=0;x<16;x++)if(pixels[(y*16+x)*4+3]>=128){
          if(x>=advance)throw Error('Glyph exceeds its cell: '+char);
          row|=1<<(advance-1-x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        rows.push(row);
      }
      if(char!==' '&&!rows.some(Boolean))throw Error('Blank glyph '+char);
      glyphs[char]=rows;
    }
    for(const c of Object.keys(glyphs))glyphs[c]=glyphs[c].slice(top,bottom+1);
    return {width:advance,height:bottom-top+1,glyphs};
  },source.toString('base64'));
  assert.notDeepEqual(atlas.glyphs['1'],atlas.glyphs['0']);
  const content='// Derived from the game\'s bundled DotGothic16 (OFL 1.1). See src/fonts/DotGothic16-OFL.txt.\nexport const FONT_WIDTH='+atlas.width+';\nexport const FONT_HEIGHT='+atlas.height+';\nexport const GLYPHS:Record<string,number[]>='+JSON.stringify(atlas.glyphs)+';\n';
  await writeFile('src/server/ogp-font.ts',content);
  console.log('OGP_FONT_SOURCE '+JSON.stringify(content));
}finally{await browser.close();}
