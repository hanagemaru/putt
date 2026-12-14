import { decodeCard,HUB_PLAY,SHARE_PATH } from '../dynamic-ogp';
import { resultShareData } from '../result-share';
import { renderCard } from './dynamic-ogp-png';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Cache-Control':'public, max-age=60'};
export async function handleDynamicOgp(request:Request,path:string,mode:string|undefined):Promise<Response>{
  const fail=(status=404)=>new Response(null,{status,headers:{'Cache-Control':'no-store',...(status===405?{Allow:'GET, HEAD'}:{})}});
  if(mode!=='preview'&&mode!=='production')return fail();
  if(request.method!=='GET'&&request.method!=='HEAD')return fail(405);
  const match=/^([A-Za-z0-9_-]{1,64})\/(ja|en)(\.png)?$/.exec(path.slice(SHARE_PATH.length));
  const card=match&&decodeCard(match[1]);if(!match||!card)return fail();
  if(match[3])return new Response(request.method==='HEAD'?null:await renderCard(card),{headers:{...headers,'Content-Type':'image/png'}});
  const lang=match[2] as 'ja'|'en',url=new URL(request.url),base=url.pathname.startsWith(HUB_PLAY)?HUB_PLAY:'/';
  const page=new URL(base.slice(0,-1)+SHARE_PATH+match[1]+'/'+lang,url.origin);
  const play=new URL(mode==='production'?HUB_PLAY:base,mode==='production'?'https://hanage.app':url.origin);
  play.search=new URLSearchParams({tour:card.tourId,lang,utm_source:'share',utm_medium:'share'}).toString();
  const result=resultShareData({...card,tourName:card.tourId.toUpperCase()},lang);
  const [title,description]=result.text.split('\n');
  const meta=(name:string,value:string)=>'<meta '+(name.startsWith('twitter:')?'name':'property')+'="'+name+'" content="'+escape(value)+'">';
  const html='<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>'
    +meta('og:type','website')+meta('og:url',page.href)+meta('og:title',title)+meta('og:description',description)
    +meta('og:image',page.href+'.png')+meta('og:image:type','image/png')+meta('og:image:width','1200')+meta('og:image:height','630')
    +meta('twitter:card','summary_large_image')+meta('twitter:title',title)+meta('twitter:description',description)+meta('twitter:image',page.href+'.png')
    +'</head><body><a id="play" href="'+escape(play.href)+'">'+(lang==='ja'?'ゲームを開く':'OPEN GAME')+'</a><script>location.replace(document.getElementById("play").href);</script></body></html>';
  return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'sha256-SX/sKNpKxbsQ25fsXsSFb+mbRNEDpX4r+79YNh7hoOs='; base-uri 'none'; frame-ancestors 'none'"}});
}
