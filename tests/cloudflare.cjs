const {Miniflare,Response}=require('miniflare'),fs=require('fs'),assert=require('assert')
const script=require('esbuild').buildSync({entryPoints:['cloudflare/index.ts'],loader:{'.css':'text'},external:['cloudflare:workers'],format:'esm',bundle:true,write:false}).outputFiles[0].text
;(async()=>{
const {generateKeyPair,exportJWK,SignJWT}=await import('jose')
const k=await generateKeyPair('RS256')
const jwk={...await exportJWK(k.publicKey),kid:'test',alg:'RS256',use:'sig'}
const m=new Miniflare({modules:true,script,d1Databases:['DB'],bindings:{EF_VAULT_KEY:'a'.repeat(64),ACCESS_AUD:'test',EF_INVITE:'test'},compatibilityDate:'2026-05-01',outboundService:async()=>Response.json({keys:[jwk]})})
try{
const db=await m.getD1Database('DB')
for(const f of fs.readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())for(const sql of fs.readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))await db.prepare(sql).run()
const origin='https://example.org'
const token=async aud=>new SignJWT({email:'test@example.org'}).setProtectedHeader({kid:'test',alg:'RS256'}).setSubject('abc').setIssuer('https://orhann.cloudflareaccess.com').setAudience(aud).setExpirationTime('5m').sign(k.privateKey)
const auth=await token('test')
function call(jwt,path='/',body,src=origin){return m.dispatchFetch(origin+path,{method:body?'POST':'GET',headers:{'Cf-Access-Jwt-Assertion':jwt,origin:src,'x-ef':'1','oai-authenticated-user-id':'untrusted'},body:JSON.stringify(body)})}
assert.equal((await call('')).status,401)
assert.equal((await call(await token('wrong'))).status,403)
assert.match(await (await call(auth)).text(),/Davet kodu/)
assert.equal((await call(auth,'/api/join',{code:'test'},'https://other.example')).status,403)
assert.equal((await call(auth,'/api/join',{code:'test'})).status,200)
assert.match(await (await call(auth)).text(),/id="workspace"/)
assert.equal((await db.prepare('SELECT owner FROM ef_members').first()).owner,'access:abc')
assert.equal((await call(auth,'/api/ikas',{action:'status'})).status,200)
console.log('PASS')
}finally{await m.dispose()}
})()
