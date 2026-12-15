const {Miniflare}=require('miniflare')
const fs=require('node:fs'),assert=require('node:assert/strict')
const {pbkdf2Sync,randomBytes}=require('node:crypto')
const claim=require('../scripts/claim-account.cjs')
const script=require('esbuild').buildSync({entryPoints:['cloudflare/index.ts'],loader:{'.css':'text','.sql':'text'},external:['cloudflare:workers'],format:'esm',bundle:true,write:false}).outputFiles[0].text
const key=()=>randomBytes(32).toString('hex')
const origin='https://example.org'
const m=new Miniflare({modules:true,script,d1Databases:['DB'],bindings:{EF_VAULT_KEY:key()},compatibilityDate:'2026-05-01'})
function call(path='/',body,cookie='',scope='',src=origin){
 return m.dispatchFetch(origin+path,{method:body?'POST':'GET',headers:{origin:src,'x-ef':'1','content-type':'application/json','x-ef-scope':scope,cookie,'oai-authenticated-user-id':'access:old'},body:JSON.stringify(body)})
}
const auth=(body,cookie)=>call('/api/auth',body,cookie)
const getCookie=r=>r.headers.get('set-cookie').split(';')[0]
async function main(){
 const db=await m.getD1Database('DB')
 const run=sql=>db.prepare(sql).run()
 const first=sql=>db.prepare(sql).first()
 if(process.env.EMPTY_DB){
  assert.match(await (await call()).text(),/Kayıt ol/)
 }
 for(const f of fs.readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort()){
  if(f.startsWith('0004')){
   await run("INSERT INTO ef_members VALUES('access:old','oldScope',0,0)")
   await run("INSERT INTO issued_codes VALUES('616000000001','access:old','old',0)")
   await run("INSERT INTO ikas_vault VALUES('access:old','opaque')")
   break
  }
  if(process.env.EMPTY_DB)continue
  for(const sql of fs.readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))await run(sql)
 }
 assert.match(await (await call()).text(),/Kayıt ol/)
 assert.equal((await call('/api/ikas',{action:'status'})).status,401)
 const username='tester',proof=pbkdf2Sync(key(),'ef-etiket:v1:'+username,600000,32,'sha256').toString('hex')
 const signup={username,proof,action:'register',owner:'access:old'}
 assert.equal((await call('/api/auth',signup,'','','https://other.example')).status,403)
 const registered=await auth(signup)
 assert.equal(registered.status,200)
 const {recovery}=await registered.json()
 assert.match(recovery,/^[a-f0-9]{64}$/)
 assert.equal((await auth(signup)).status,409)
 assert.equal((await first('SELECT count(*) n FROM ef_members')).n,2)
 const row=await first('SELECT * FROM ef_users')
 assert.ok(!JSON.stringify(row).includes(proof)&&!JSON.stringify(row).includes(recovery))
 assert.notEqual(row.owner,'access:old')
 const login={action:'login',username,proof}
 assert.equal((await auth({...login,proof:key()})).status,401)
 const session=await auth({...login,remember:true})
 assert.equal(session.status,200)
 const header=session.headers.get('set-cookie')
 for(const value of ['__Host-','Path=/','Secure','HttpOnly','SameSite=Lax','Max-Age=2592000'])assert.ok(header.includes(value))
 const cookie=getCookie(session)
 const page=await (await call('/',undefined,cookie)).text()
 assert.match(page,/Çıkış yap/)
 const scope=page.match(/data-scope="([^"]+)"/)[1]
 assert.notEqual(scope,'oldScope')
 const status=(id,s)=>call('/api/ikas',{action:'status'},id,s)
 assert.equal((await status(cookie,'oldScope')).status,403)
 assert.deepEqual(await (await status(cookie,scope)).json(),{saved:false})
 assert.deepEqual((await (await call('/api/barcodes',{action:'history'},cookie,scope)).json()).rows,[])
 const reset={action:'reset',username,code:recovery,proof:key()}
 const attempts=await Promise.all([auth(reset),auth(reset)])
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,400])
 assert.notEqual((await attempts.find(x=>x.ok).json()).recovery,recovery)
 assert.equal((await status(cookie,scope)).status,401)
 assert.equal((await auth(login)).status,401)
 const fresh=await auth({...login,proof:reset.proof})
 assert.ok(!fresh.headers.get('set-cookie').includes('Max-Age'))
 const freshCookie=getCookie(fresh)
 assert.match((await auth({action:'logout'},freshCookie)).headers.get('set-cookie'),/Max-Age=0/)
 assert.equal((await status(freshCookie,scope)).status,401)
 const old=claim('access:old','legacy')
 assert.equal((await first(old.sql)).username,'legacy')
 assert.equal(await first(claim('access:old','legacy').sql),null)
 await run("UPDATE ef_users SET claim_expiry=1 WHERE username='legacy'")
 assert.equal((await auth({...reset,username:'legacy',code:old.code})).status,400)
 const renewed=claim('access:old','legacy')
 assert.equal((await first(renewed.sql)).username,'legacy')
 const recover={...reset,username:'legacy',code:renewed.code}
 assert.equal((await auth(recover)).status,200)
 assert.equal((await auth(recover)).status,400)
 assert.equal(await first(claim('access:old','legacy').sql),null)
 const legacy=getCookie(await auth({...login,username:'legacy',proof:recover.proof}))
 assert.deepEqual(await (await status(legacy,'oldScope')).json(),{saved:true})
 assert.equal((await (await call('/api/barcodes',{action:'history'},legacy,'oldScope')).json()).rows[0].note,'old')
 await run('UPDATE ef_sessions SET expires=0')
 assert.equal((await status(legacy,'oldScope')).status,401)
 let result
 for(let i=0;i<11;i++)result=await auth({...login,username:'unknown'})
 assert.equal(result.status,429)
 console.log('PASS auth, isolation, recovery, legacy claim, expiry, throttling')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>m.dispose())
