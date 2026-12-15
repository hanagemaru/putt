import type { CardResult } from '../dynamic-ogp';
import { WIDTH,HEIGHT,renderPng } from './ogp-png';
import { GLYPHS,FONT_WIDTH,FONT_HEIGHT } from './ogp-font';
const PALETTE=['#101c14','#edf6e9','#a5de7f','#1b3022','#243d2b','#abc5a6','#f1cd86','#4c8246','#365e32'];
// All layout coordinates are logical pixels at 2x, independent of client dimensions.
export async function renderCard(result:CardResult):Promise<Uint8Array<ArrayBuffer>>{
  const raw=new Uint8Array((WIDTH+1)*HEIGHT);
  const rect=(x:number,y:number,w:number,h:number,c:number)=>{
    for(let row=y*2;row<(y+h)*2;row++)raw.fill(c,row*(WIDTH+1)+1+x*2,row*(WIDTH+1)+1+(x+w)*2);
  };
  const text=(value:string,x:number,y:number,scale:number,color:number,align:'left'|'center'='left')=>{
    const chars=[...value];
    const width=chars.length*FONT_WIDTH*scale;
    const left=align==='center'?x-Math.floor(width/2):x;
    for(const [i,char] of chars.entries()){
      const glyph=GLYPHS[char];if(!glyph)throw Error('Missing glyph '+char);
      for(let r=0;r<FONT_HEIGHT;r++)for(let c=0;c<FONT_WIDTH;c++)if(glyph[r]&(1<<(FONT_WIDTH-1-c)))rect(left+(i*FONT_WIDTH+c)*scale,y+r*scale,scale,scale,color);
    }
  };
  text('PUTT',26,17,4,2);text(result.tourId.toUpperCase(),210,28,2,5);
  const diff=result.totalStrokes-result.totalPar;
  const relative=diff===0?'E':diff>0?'+'+diff:String(diff);
  text(String(result.totalStrokes),30,79,Math.min(7,Math.floor(96/FONT_HEIGHT),Math.floor(270/(String(result.totalStrokes).length*FONT_WIDTH))),1);
  text('STROKES',30,184,2,5);
  text(relative,425,82,Math.min(5,Math.floor(230/(relative.length*FONT_WIDTH))), diff>0?6:2,'center');
  text('PAR '+result.totalPar,425,163,2,5,'center');
  // The result table, not a fabricated course screenshot, represents the actual round.
  for(const [i,hole] of result.scores.entries()){
    const x=24+i*61;
    rect(x,204,60,82,i%2?4:3);
    text('H'+(i+1),x+30,206,1,5,'center');
    const score=String(hole.strokes)+(hole.holedOut?'':'*');
    const delta=hole.strokes-hole.par;
    const parDiff=delta===0?'E':delta>0?'+'+delta:String(delta);
    const fit=(value:string)=>Math.min(2,Math.floor(60/(value.length*FONT_WIDTH)));
    text(score,x+30,222,fit(score),hole.holedOut?1:6,'center');
    text(parDiff,x+30,254,fit(parDiff),delta<0?2:delta>0?6:1,'center');
  }
  if(result.gaveUp)text('* CONCEDED HOLE',24,289,1,6);
  text('HANAGE.APP',455,289,1,2);
  return renderPng(raw,PALETTE);
}
