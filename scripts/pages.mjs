// Stage the built game for Cloudflare Pages: / serves the game, /lab the Motion Lab.
// Run after `npm run build`; publish the dist/pages directory.
import {copyFileSync,mkdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const dist=fileURLToPath(new URL('../dist/',import.meta.url)),out=dist+'pages/'
const LIMIT=25*1024*1024 // Cloudflare Pages rejects any single file above 25 MiB
rmSync(out,{recursive:true,force:true});mkdirSync(out)
for(const [from,to] of [['AEGIS.html','index.html'],['Motion Lab.html','lab.html']]){
  const size=statSync(dist+from).size
  if(size>LIMIT)throw Error(`${from} is ${(size/2**20).toFixed(1)} MiB, above the 25 MiB Pages limit`)
  copyFileSync(dist+from,out+to)
  console.log(`dist/pages/${to} ${(size/2**20).toFixed(1)} MiB`)
}
// Each release is one file with everything inlined: let browsers revalidate it.
writeFileSync(out+'_headers','/*\n  Cache-Control: public, max-age=0, must-revalidate\n  X-Content-Type-Options: nosniff\n')
