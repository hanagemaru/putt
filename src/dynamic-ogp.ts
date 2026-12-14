import type { ShareResult } from './result-share';
import type { HoleScore } from './round';
import type { Language } from './i18n';
export const HUB_PLAY='/games/putt/play/';
export const SHARE_PATH='/api/share/v1/';
const TOURS=['beginner','standard','advanced','expert'] as const;
export type CardResult={tourId:typeof TOURS[number];scores:{par:number;strokes:number;holedOut:boolean}[];totalPar:number;totalStrokes:number;gaveUp:boolean};
export function decodeCard(token:string):CardResult|null{
  if(token.length>64)return null;
  const m=/^(beginner|standard|advanced|expert)-([A-Za-z0-9_-]{24})$/.exec(token);
  if(!m)return null;
  let bytes:Uint8Array;
  try{bytes=Uint8Array.from(atob(m[2].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}catch{return null;}
  if(bytes.length!==18)return null;
  const scores=[];
  for(let i=0;i<18;i+=2){
    const par=bytes[i]>>1,holedOut=(bytes[i]&1)===1,strokes=bytes[i+1];
    if(par<3||par>5||strokes<1||strokes>99)return null;
    scores.push({par,strokes,holedOut});
  }
  const totalPar=scores.reduce((s,h)=>s+h.par,0),totalStrokes=scores.reduce((s,h)=>s+h.strokes,0);
  if(totalPar!==36||totalStrokes>999)return null;
  return {tourId:m[1] as CardResult['tourId'],scores,totalPar,totalStrokes,gaveUp:scores.some(h=>!h.holedOut)};
}
export function encodeCard(result:ShareResult,scores:readonly HoleScore[]):string|null{
  if(!TOURS.some(id=>id===result.tourId)||scores.length!==9)return null;
  if(scores.some((h,i)=>h.number!==i+1||!Number.isInteger(h.par)||h.par<3||h.par>5||!Number.isInteger(h.strokes)||h.strokes<1||h.strokes>99||typeof h.holedOut!=='boolean'))return null;
  const bytes=scores.flatMap(h=>[h.par*2+Number(h.holedOut),h.strokes]);
  const token=result.tourId+'-'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_');
  const decoded=decodeCard(token);
  return decoded&&decoded.totalPar===result.totalPar&&decoded.totalStrokes===result.totalStrokes&&decoded.gaveUp===result.gaveUp?token:null;
}
export function shareUrl(origin:string,base:string,token:string,lang:Language):string{
  return new URL((base===HUB_PLAY?HUB_PLAY.slice(0,-1):'')+SHARE_PATH+token+'/'+lang,origin).href;
}
export function xIntent(text:string,url:string):string{
  return 'https://twitter.com/intent/tweet?'+new URLSearchParams({text,url}).toString();
}
