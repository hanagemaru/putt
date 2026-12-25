// Hanage fixed OGP versioning v1. Keep these helpers identical across the hub and games.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// The stable PNG path remains available, including previously shared image URLs.
// Only the image bytes influence this key, never dates or unrelated code changes.
export function versionedOgpUrl(file, url) {
  const bytes = readFileSync(file);
  if (bytes.length < 24 || !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    throw new Error('Fixed OGP is not a PNG: ' + file);
  }
  if (bytes.readUInt32BE(16) !== 1200 || bytes.readUInt32BE(20) !== 630) {
    throw new Error('Fixed OGP must be 1200 x 630: ' + file);
  }
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16);
  const parsed = new URL(url, 'https://hanage.app');
  parsed.searchParams.set('v', hash);
  return url.startsWith('/') ? parsed.pathname + parsed.search : parsed.toString();
}

export function versionedOgpMap(entries) {
  return Object.fromEntries(entries.map(([file,url])=>[url,versionedOgpUrl(file,url)]));
}

// Verify the emitted HTML, not just the source template or framework options.
export function verifyBuiltOgp(directory, versions) {
  const expected = new Map(Object.values(versions).map(url=>[new URL(url,'https://hanage.app').href,0]));
  const originals = new Set(Object.keys(versions).map(url=>new URL(url,'https://hanage.app').href));
  function walk(dir) {
    for (const entry of readdirSync(dir,{withFileTypes:true})) {
      const path=join(dir,entry.name);
      if(entry.isDirectory()) { walk(path); continue; }
      if(!entry.name.endsWith('.html')) continue;
      const html=readFileSync(path,'utf8');
      const images={};
      for(const match of html.matchAll(/<meta\b[^>]*>/gi)) {
        const tag=match[0];
        const key=tag.match(/(?:property|name)=["'](og:image|twitter:image)["']/i)?.[1];
        const content=tag.match(/content=["']([^"']+)["']/i)?.[1];
        if(key&&content) images[key]=new URL(content.replaceAll('&amp;','&'),'https://hanage.app').href;
      }
      if(Object.values(images).some(url=>originals.has(url))) throw new Error('Unversioned fixed OGP in '+path);
      const og=images['og:image'],twitter=images['twitter:image'];
      if(expected.has(og)||expected.has(twitter)) {
        if(og!==twitter) throw new Error('OGP/Twitter image mismatch in '+path);
        expected.set(og,expected.get(og)+1);
      }
    }
  }
  walk(directory);
  for(const [url,count] of expected) {
    if(!count) throw new Error('Expected fixed OGP not found in emitted HTML: '+url);
  }
  console.log('Verified fixed OGP:', JSON.stringify(Object.fromEntries(expected)));
}

// Run the normal framework build with server/build-only metadata values.
// No generated source files, no network calls, and no post-PWA HTML mutation.
function main(args) {
  const directory=args.shift();
  const separator = args.indexOf('--');
  if (separator < 1 || separator === args.length-1) throw new Error('Usage: node scripts/ogp-version.mjs output-dir file=url [file=url ...] -- command [args]');
  const entries = args.slice(0,separator).map(entry=>{
    const at=entry.indexOf('=');
    if(at<1) throw new Error('Expected file=url: '+entry);
    return [entry.slice(0,at),entry.slice(at+1)];
  });
  const versions=versionedOgpMap(entries);
  console.log('Fixed OGP:', JSON.stringify(versions));
  const [command,...commandArgs]=args.slice(separator+1);
  const result=spawnSync(command,commandArgs,{stdio:'inherit',env:{...process.env,HANAGE_FIXED_OGP_MAP:JSON.stringify(versions)},shell:process.platform==='win32'});
  if(result.error) throw result.error;
  process.exitCode=result.status ?? 1;
  if(process.exitCode===0) verifyBuiltOgp(directory,versions);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
