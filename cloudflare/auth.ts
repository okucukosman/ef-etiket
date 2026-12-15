const encoder = new TextEncoder()
const hex = (data: ArrayBuffer) => Array.from(new Uint8Array(data), x => x.toString(16).padStart(2,'0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
const digest = async (s:string) => hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)))
const cookie = '__Host-ef_session'
const minute = 60000
const tokenOf = (req:Request) => req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-ef_session=([a-f0-9]{64})(?:;|$)/)?.[1]
const setCookie = (value:string, age?:number) =>
 `${cookie}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax`+(age===undefined?'':'; Max-Age='+age)

export type Account = {owner:string, scope:string}
export async function cacheKey(owner:string,pepper:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode('ef-cache-v1:'+owner)))
}
export async function account(req:Request, db:D1Database){
 const token=tokenOf(req)
 if(!token)return null
 return db.prepare(`SELECT s.owner,m.scope FROM ef_sessions s JOIN ef_users u ON u.owner=s.owner
 JOIN ef_members m ON m.owner=u.owner WHERE s.digest=? AND s.expires>? AND s.version=u.version
 AND m.scope IS NOT NULL AND u.password_hash IS NOT NULL`).bind(await digest(token),Date.now()).first<Account>()
}

// Browser performs PBKDF2-SHA256 (600k). A second, independently salted
// derivation keeps the submitted proof out of D1. The pepper lives only in Worker secrets.
async function verifier(proof:string, pepper:string, salt:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const signed=await crypto.subtle.sign('HMAC',key,encoder.encode('ef-v1:'+proof))
 const material=await crypto.subtle.importKey('raw',signed,'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:10000},material,256)
 return salt+':'+hex(bits)
}
async function allowed(db:D1Database,req:Request,name:string,action:string){
 const now=Date.now()
 const ip=req.headers.get('cf-connecting-ip')||'local'
 const limits:[string,number][]=[['ip:'+ip,40],[action+':'+name,10]]
 if(action==='register')limits.push(['signup:'+ip,8])
 const ops=await Promise.all(limits.map(async ([id])=>db.prepare(`INSERT INTO ef_auth_limits VALUES(?,?,1)
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,
 expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits`)
 .bind(await digest(id),now+15*minute,now,now)))
 const result=await db.batch<{hits:number}>([...ops,
  db.prepare('DELETE FROM ef_auth_limits WHERE rowid IN (SELECT rowid FROM ef_auth_limits WHERE expires<=? LIMIT 50)').bind(now),
  db.prepare('DELETE FROM ef_sessions WHERE rowid IN (SELECT rowid FROM ef_sessions WHERE expires<=? LIMIT 50)').bind(now)])
 return limits.every(([,max],i)=>result[i].results[0].hits<=max)
}

type User={owner:string,password_hash:string|null,version:number}
export async function auth(req:Request,db:D1Database,pepper:string){
 const reply=(value:object,status=200,session?:string)=>{
  const headers=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  if(session)headers.set('Set-Cookie',session)
  return Response.json(value,{status,headers})
 }
 const invalid=()=>reply({error:'Bilgileri kontrol edip tekrar deneyin.'},400)
 if(!req.body||Number(req.headers.get('content-length'))>2048)return invalid()
 const reader=req.body.getReader(),bytes=new Uint8Array(2048)
 let size=0
 while(true){
  const {value,done}=await reader.read()
  if(done)break
  if(size+value.length>bytes.length){void reader.cancel();return invalid()}
  bytes.set(value,size)
  size+=value.length
 }
 let body:Record<string,unknown>
 try{body=JSON.parse(new TextDecoder().decode(bytes.subarray(0,size)))}catch{return invalid()}
 if(!body)return invalid()
 const {action,username,proof,code,remember}=body
 if(action==='logout'){
  const token=tokenOf(req)
  if(token)await db.prepare('DELETE FROM ef_sessions WHERE digest=?').bind(await digest(token)).run()
  return reply({},200,setCookie('',0))
 }
 if(action!=='register'&&action!=='login'&&action!=='reset')return invalid()
 if(typeof username!=='string'||!/^[a-z0-9_.-]{3,32}$/.test(username)||
    typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof))return invalid()
 if(!await allowed(db,req,username,action))return reply({error:'Çok fazla deneme. 15 dakika sonra tekrar deneyin.'},429)

 if(action==='register'){
  const owner='local:'+crypto.randomUUID(), recovery=random()
  const hash=await verifier(proof,pepper,random())
  try{
   await db.batch([
    db.prepare('INSERT INTO ef_members(owner,scope,attempts,window_start) VALUES(?,?,0,0)').bind(owner,crypto.randomUUID()),
    db.prepare('INSERT INTO ef_users(owner,username,password_hash,recovery_hash) VALUES(?,?,?,?)')
     .bind(owner,username,hash,await digest(recovery))
   ])
  }catch(e){
   if(String(e).includes('UNIQUE constraint failed: ef_users.username'))return reply({error:'Bu kullanıcı adı kullanımda.'},409)
   throw e
  }
  return reply({recovery})
 }
 if(action==='reset'){
  if(typeof code!=='string'||!/^[a-f0-9]{64}$/.test(code))return invalid()
  const recovery=random()
  // Compare and rotate in one write. The version change invalidates even concurrent logins.
  const changed=await db.prepare(`UPDATE ef_users SET password_hash=?,recovery_hash=?,claim_expiry=NULL,version=version+1
   WHERE username=? AND recovery_hash=? AND (claim_expiry IS NULL OR claim_expiry>?) RETURNING owner`)
   .bind(await verifier(proof,pepper,random()),await digest(recovery),username,await digest(code),Date.now()).first<{owner:string}>()
  if(!changed)return invalid()
  return reply({recovery})
 }
 const user=await db.prepare('SELECT owner,password_hash,version FROM ef_users WHERE username=?').bind(username).first<User>()
 const stored=user?.password_hash||random()+':'+random()
 const actual=await verifier(proof,pepper,stored.split(':')[0])
 const a=encoder.encode(stored),b=encoder.encode(actual)
 const subtle=crypto.subtle as SubtleCrypto & {timingSafeEqual(a:Uint8Array,b:Uint8Array):boolean}
 if(a.length!==b.length||!subtle.timingSafeEqual(a,b)||!user?.password_hash)
  return reply({error:'Kullanıcı adı veya şifre hatalı.'},401)
 const token=random(), seconds=remember===true?2592000:43200
 const old=tokenOf(req)
 await db.batch([
  db.prepare('DELETE FROM ef_sessions WHERE digest=?').bind(old?await digest(old):''),
  db.prepare('INSERT INTO ef_sessions(digest,owner,version,expires) VALUES(?,?,?,?)')
   .bind(await digest(token),user.owner,user.version,Date.now()+seconds*1000)
 ])
 return reply({},200,setCookie(token,remember===true?seconds:undefined))
}
