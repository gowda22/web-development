import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';
const hash=b=>createHash('sha256').update(b).digest('hex');
const assets=JSON.parse(await readFile(new URL('asset-manifest.json',import.meta.url)));
let errors=[];
for(const a of assets){
  const file=new URL(a.path,import.meta.url);
  let data=await readFile(file).catch(()=>null);
  if(data&&hash(data)===a.sha256)continue;
  try {
    const res=await fetch(a.url,{signal:AbortSignal.timeout(90000)});
    if(!res.ok) throw Error('HTTP '+res.status);
    data=Buffer.from(await res.arrayBuffer());
    if(hash(data)!==a.sha256)throw Error('Checksum mismatch');
    await mkdir(dirname(file.pathname),{recursive:true});await writeFile(file,data);
  }catch(e){ errors.push(a.path);console.warn(a.path,e.message); }
}
if(errors.length){console.error('Recover from original Site source:',errors);process.exitCode=1;}else console.log('All original portfolio assets verified.');
