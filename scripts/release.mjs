// Reproducible source identity + byte-for-byte static asset verification.
// No deployment, admin credentials, or TLS bypass is performed here.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const sha=data=>createHash("sha256").update(data).digest("hex");
const manifestName="fairbid-release.json";
const revisionPattern=/^[a-f0-9]{40}$/;
const pathPattern=/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/;
const required=["index.html","art/aurora-city.png","art/integrity-vault.png"];
async function files(dir,prefix=""){
 const out=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const rel=prefix+entry.name;
  if(entry.isDirectory())out.push(...await files(join(dir,entry.name),rel+"/"));
  else if(entry.isFile()&&rel!==manifestName)out.push(rel);
  else if(!entry.isFile())throw Error("Non-regular release file: "+rel);
 }
 return out.sort();
}
function safeBase(value){
 const url=new URL(value);
 assert(!url.username&&!url.password&&!url.search&&!url.hash,"Use an uncredentialed base URL");
 assert(url.protocol==="https:"||(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)),"HTTPS required outside loopback");
 if(!url.pathname.endsWith("/"))url.pathname+="/";
 return url;
}
async function request(base,path){
 const response=await fetch(new URL(path,base),{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 assert(response.ok,`${path}: HTTP ${response.status}`);
 return response;
}
function validateFiles(entries){
 assert(Array.isArray(entries)&&entries.length>=5&&entries.length<=100,"Invalid file list");
 const seen=new Set();
 for(const file of entries){
  assert(pathPattern.test(file.path)&&!file.path.split("/").some(part=>part==="."||part==="..")&&file.path!==manifestName&&!seen.has(file.path),"Invalid/duplicate release path");
  assert(/^[a-f0-9]{64}$/.test(file.sha256)&&Number.isSafeInteger(file.bytes)&&file.bytes>0&&file.bytes<=30_000_000,"Invalid file identity");
  seen.add(file.path);
 }
 for(const path of required)assert(seen.has(path),"Missing required asset: "+path);
 assert([...seen].some(p=>/^assets\/[^/]+\.js$/.test(p))&&[...seen].some(p=>/^assets\/[^/]+\.css$/.test(p)),"Missing bundled JS/CSS");
}
const [mode,baseOrUnused,expected,referencePath]=process.argv.slice(2);
if(mode==="build"){
 assert(!git("status","--porcelain"),"Build from a clean committed checkout");
 assert(process.env.VITE_CONVEX_URL,"Explicitly set VITE_CONVEX_URL for the intended deployment");
 safeBase(process.env.VITE_CONVEX_URL);
 const revision=git("rev-parse","HEAD"),tree=git("rev-parse","HEAD^{tree}");
 execFileSync("npm",["run","build"],{stdio:"inherit",env:{...process.env,VITE_FAIRBID_RELEASE:revision}});
 assert(!git("status","--porcelain"),"Build modified source checkout");
 const entries=[];
 for(const path of await files("dist")){
  const bytes=await readFile(join("dist",path));entries.push({path,bytes:bytes.length,sha256:sha(bytes)});
 }
 validateFiles(entries);
 const manifest={format:1,revision,tree,builtAt:new Date().toISOString(),files:entries};
 await writeFile(join("dist",manifestName),JSON.stringify(manifest,null,2)+"\n");
 console.log("Release built:",revision,tree,entries.length+" files");
}else if(mode==="verify"){
 assert(revisionPattern.test(expected||""),"Pass the expected 40-character Git commit SHA");
 const base=safeBase(baseOrUnused);
 const manifestResponse=await request(base,manifestName);
 assert(/application\/json/i.test(manifestResponse.headers.get("content-type")||""),"Release manifest must be JSON (not an SPA fallback)");
 const manifest=await manifestResponse.json();
 assert(manifest.format===1&&manifest.revision===expected&&revisionPattern.test(manifest.tree),"Wrong release identity");
 // An explicit expected revision must be present in the checkout, and the
 // manifest source tree must equal that revision's tree.
 assert.equal(manifest.tree,git("rev-parse",expected+"^{tree}"),"Wrong Git source tree");
 validateFiles(manifest.files);
 if(referencePath){
  const trusted=JSON.parse(await readFile(referencePath,"utf8"));
  assert.equal(trusted.revision,manifest.revision,"Reference revision mismatch");
  assert.equal(trusted.tree,manifest.tree,"Reference tree mismatch");
  assert.deepEqual(trusted.files,manifest.files,"Release differs from trusted build manifest");
 }
 for(const file of manifest.files){
  const res=await request(base,file.path);
  const type=res.headers.get("content-type")||"";
  if(file.path.endsWith(".png"))assert(/^image\/png/i.test(type),"Wrong image content type: "+file.path);
  if(file.path.endsWith(".js"))assert(/javascript|ecmascript/i.test(type),"Wrong JavaScript content type: "+file.path);
  if(file.path.endsWith(".css"))assert(/^text\/css/i.test(type),"Wrong CSS content type: "+file.path);
  const data=Buffer.from(await res.arrayBuffer());
  assert(data.length===file.bytes&&sha(data)===file.sha256,"Asset mismatch: "+file.path);
 }
 const index=await request(base,"");
 const html=Buffer.from(await index.arrayBuffer()),expectedIndex=manifest.files.find(f=>f.path==="index.html");
 assert.equal(sha(html),expectedIndex.sha256,"Root URL serves a different index");
 console.log(JSON.stringify({verified:true,url:base.href,revision:manifest.revision,tree:manifest.tree,files:manifest.files.length,trustedReferenceMatched:Boolean(referencePath),verifiedAt:new Date().toISOString()}));
}else{
 console.error("Usage: node scripts/release.mjs build | verify <base-url> <expected-commit> [trusted-manifest.json]");
 process.exitCode=2;
}
