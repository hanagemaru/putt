import type { CardResult } from '../dynamic-ogp';
import { WIDTH,HEIGHT,renderPng } from './ogp-png';
import { GLYPHS,FONT_WIDTH,FONT_HEIGHT } from './ogp-font';
const PALETTE=['#101c14','#edf6e9','#a5de7f','#1b3022','#243d2b','#abc5a6','#f1cd86'];
type Box={x:number;y:number;w:number;h:number};
type Align='left'|'center'|'right';
const CAP_TOP=2,CAP_HEIGHT=13;
const deltaText=(d:number)=>d===0?'E':d>0?'+'+d:String(d);
const deltaColor=(d:number)=>d<0?2:d>0?6:1;
// Use the actual ink bounds, not fixed-width cells, for labels; numeric
// advances stay tabular. All coordinates and scales are native PNG pixels.
const metrics=Object.fromEntries(Object.entries(GLYPHS).map(([char,glyph])=>{
  let left=FONT_WIDTH,right=-1;
  for(const row of glyph)for(let c=0;c<FONT_WIDTH;c++)if(row&(1<<(FONT_WIDTH-1-c))){
    left=Math.min(left,c);right=Math.max(right,c);
  }
  const ink=right<0?0:right-left+1;
  return [char,{left:ink?left:0,ink,advance:/^[0-9]$/.test(char)?9:ink||4}];
}));
export async function renderCard(result:CardResult):Promise<Uint8Array<ArrayBuffer>>{
  const raw=new Uint8Array((WIDTH+1)*HEIGHT);
  const rect=(x:number,y:number,w:number,h:number,c:number)=>{
    if(x<0||y<0||x+w>WIDTH||y+h>HEIGHT)throw Error('OGP rectangle outside canvas');
    for(let row=y;row<y+h;row++)raw.fill(c,row*(WIDTH+1)+1+x,row*(WIDTH+1)+1+x+w);
  };
  const used:Box[]=[];
  const text=(value:string,box:Box,preferred:number,color:number,align:Align='center',bold=0)=>{
    const {x,y,w,h}=box;
    if(x<0||y<0||x+w>WIDTH||y+h>HEIGHT||used.some(b=>x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y))
      throw Error('Overlapping or out-of-bounds OGP text: '+value);
    used.push(box);
    const chars=[...value].map(char=>{
      const glyph=GLYPHS[char],m=metrics[char];
      if(!glyph||!m)throw Error('Missing glyph '+char);
      return {glyph,...m};
    });
    // A one-dot tracking gap keeps adjacent glyphs separate even at 320px.
    const units=chars.reduce((sum,c)=>sum+c.advance,0)+chars.length-1;
    let scale=preferred;
    while(scale>1&&(units*scale+bold>w||CAP_HEIGHT*scale>h))scale--;
    const width=units*scale+bold;
    if(width>w||CAP_HEIGHT*scale>h)throw Error('OGP text cannot fit: '+value);
    let cursor=x+(align==='left'?0:align==='right'?w-width:Math.floor((w-width)/2));
    const top=y+Math.floor((h-CAP_HEIGHT*scale)/2);
    for(const char of chars){
      const left=cursor+Math.floor((char.advance-char.ink)*scale/2);
      for(let r=0;r<FONT_HEIGHT;r++)for(let c=0;c<FONT_WIDTH;c++)if(char.glyph[r]&(1<<(FONT_WIDTH-1-c))){
        const px=left+(c-char.left)*scale,py=top+(r-CAP_TOP)*scale;
        if(px<x||py<y||px+scale+bold>x+w||py+scale>y+h)throw Error('OGP ink outside text box: '+value);
        rect(px,py,scale+bold,scale,color);
      }
      cursor+=(char.advance+1)*scale;
    }
  };
  // Header, summary, scorecard and footer use disjoint vertical bands.
  text('PUTT',{x:44,y:32,w:540,h:84},6,2,'left',1);
  text(result.tourId.toUpperCase(),{x:616,y:32,w:540,h:84},4,5,'right');
  const diff=result.totalStrokes-result.totalPar;
  text(String(result.totalStrokes),{x:44,y:140,w:534,h:156},12,1,'center',2);
  text(deltaText(diff),{x:622,y:140,w:534,h:156},12,deltaColor(diff),'center',2);
  text('STROKES',{x:44,y:310,w:534,h:52},4,5);
  text('PAR '+result.totalPar,{x:622,y:310,w:534,h:52},4,5);
  for(const [i,hole] of result.scores.entries()){
    const x=44+i*124;
    rect(x,382,118,194,i%2?4:3);
    const box=(y:number,h:number)=>({x:x+6,y,w:106,h});
    text('H'+(i+1),box(392,39),3,5);
    text(String(hole.strokes),box(442,65),5,1,'center',1);
    const d=hole.strokes-hole.par;
    text(deltaText(d),box(518,52),4,deltaColor(d),'center',1);
  }
  // Concessions remain in the game result and token, but are not annotated
  // on the public image. A conceded hole still shows its actual recorded score.
  text('HANAGE.APP',{x:44,y:590,w:1112,h:26},2,5,'right');
  return renderPng(raw,PALETTE);
}
