const {Miniflare,Response}=require('miniflare'),fs=require('fs'),assert=require('assert')
const script=require('esbuild').buildSync({stdin:{contents:`import {POST as a} from './app/api/ikas/route';import {POST as b} from './app/api/barcodes/route'; export default {fetch(r){return r.url.endsWith('ikas')?a(r):b(r)}}`,resolveDir:process.cwd()},external:['cloudflare:workers'],format:'esm',bundle:true,write:false}).outputFiles[0].text
let vs=[{id:'x',sku:null,barcodeList:[]},{id:'y',sku:'ORG',barcodeList:[]},{id:'z',sku:null,barcodeList:['old']}],writes=0
const m=new Miniflare({modules:true,script,d1Databases:['DB'],bindings:{EF_VAULT_KEY:'a'.repeat(64)},compatibilityDate:'2026-05-01',outboundService:async r=>{
if(r.url.endsWith('token'))return Response.json({access_token:'fake'})
const {query,variables}=await r.json()
if(query.startsWith('mutation')){
 writes++
 if(writes===1)return Response.json({errors:[{message:'retry'}]})
 const v=variables.input.variants[0]
 if(v.id==='y')assert(!('sku'in v))
 Object.assign(vs.find(x=>x.id===v.id),v)
 return Response.json({data:{updateProduct:{id:'p',variants:vs}}})
}
const empty={count:0,data:[]}
return Response.json({data:query.includes('byCode')?{byCode:empty,bySku:empty}:{listProduct:{data:[{id:'p',name:'Kalem',variants:vs}]}}})
}})
async function call(body,path='ikas',owner='a'){
const r=await m.dispatchFetch('https://example.org/'+path,{method:'POST',headers:{'x-ef':'1','oai-authenticated-user-id':owner},body:JSON.stringify(body)})
return r.json()
}
;(async()=>{try{
const db=await m.getD1Database('DB')
for(const f of fs.readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())for(const sql of fs.readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))await db.prepare(sql).run()
await db.prepare("insert into ef_members values('a','a',0,0),('b','b',0,0)").run()
await call({action:'store',client:'a',key:'fake'})
const plan={product:'p',variant:'x',action:'plan',exclude:['EF00000001']}
const first=await call(plan);console.log(first);assert.equal(first.sku,'EF00000002')
assert.equal(writes,0)
const apply={...plan,action:'apply',confirmedCode:first.code,confirmedSku:first.sku}
assert((await call(apply)).error)
assert.equal((await call(plan)).code,first.code)
assert((await call(apply)).done)
assert((await call(apply)).done);assert.equal(writes,2)
const second=await call({...plan,variant:'y'});assert.equal(second.sku,'ORG')
assert((await call({...apply,variant:'y',confirmedCode:second.code,confirmedSku:'ORG'})).done)
assert((await call({...plan,variant:'z'})).error)
const issue={action:'issue',count:100,exclude:[]}
const rows=(await Promise.all(['a','b'].map(owner=>call(issue,'barcodes',owner)))).flatMap(r=>r.rows)
assert.equal(new Set(rows.map(r=>r.sku)).size,200)
assert.equal(new Set(rows.map(r=>r.code)).size,200)
console.log('PASS')
}finally{await m.dispose()}})()
