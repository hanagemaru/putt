// Indexed PNG encoder adapted from Multicolor Sweeper's deployed result card.
export const WIDTH=1200, HEIGHT=630;
const CRC_TABLE = Uint32Array.from({length:256},(_,i)=>{
  let n=i;
  for(let bit=0;bit<8;bit++) n=(n&1)?0xedb88320^(n>>>1):n>>>1;
  return n>>>0;
});
function chunk(type:string,data:Uint8Array):Uint8Array<ArrayBuffer>{
  const out=new Uint8Array(data.length+12);
  const view=new DataView(out.buffer);
  view.setUint32(0,data.length);
  out.set(new TextEncoder().encode(type),4);
  out.set(data,8);
  let crc=0xffffffff;
  for(let i=4;i<out.length-4;i++) crc=CRC_TABLE[(crc^out[i])&255]^(crc>>>8);
  view.setUint32(out.length-4,(crc^0xffffffff)>>>0);
  return out;
}
export async function renderPng(raw:Uint8Array<ArrayBuffer>, PALETTE:readonly string[]):Promise<Uint8Array<ArrayBuffer>>{
  const compressed= new Uint8Array(await new Response(
    new Response(raw).body!.pipeThrough(new CompressionStream('deflate'))
  ).arrayBuffer());
  const ihdr=new Uint8Array(13);
  const view=new DataView(ihdr.buffer);
  view.setUint32(0,WIDTH);view.setUint32(4,HEIGHT);
  ihdr[8]=8;ihdr[9]=3; // 8-bit indexed color
  const palette=Uint8Array.from(PALETTE.flatMap(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))));
  const parts=[Uint8Array.of(137,80,78,71,13,10,26,10),chunk('IHDR',ihdr),chunk('PLTE',palette),chunk('IDAT',compressed),chunk('IEND',new Uint8Array())];
  const png=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let offset=0;for(const part of parts){png.set(part,offset);offset+=part.length;}
  return png;
}
