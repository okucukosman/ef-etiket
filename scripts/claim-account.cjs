// Offline only. Never pass a password or an existing recovery code on the command line.
const {randomBytes,createHash}=require('node:crypto')
function claim(owner,username){
 if(!/^access:[a-zA-Z0-9_-]{1,128}$/.test(owner)||!/^([a-z0-9_.-]{3,32})$/.test(username))
  throw Error('Eski owner veya küçük harfli kullanıcı adı geçersiz.')
 const code=randomBytes(32).toString('hex')
 const digest=createHash('sha256').update(code).digest('hex')
 const sql=`INSERT INTO ef_users(owner,username,recovery_hash,claim_expiry)
 SELECT owner,'${username}','${digest}',(unixepoch()+1800)*1000
 FROM ef_members WHERE owner='${owner}' AND scope IS NOT NULL
 ON CONFLICT(owner) DO UPDATE SET recovery_hash=excluded.recovery_hash,claim_expiry=excluded.claim_expiry
 WHERE ef_users.password_hash IS NULL AND ef_users.username=excluded.username AND ef_users.claim_expiry<=unixepoch()*1000
 RETURNING username;`
 return {sql,code}
}
module.exports=claim
if(require.main===module){
 const [owner,name]=process.argv.slice(2)
 if(!owner||!name)throw Error('node scripts/claim-account.cjs access:ESKI_KIMLIK kullanici_adi')
 const {sql,code}=claim(owner,name)
 console.log('D1 konsoluna sadece bu SQL sorgusunu yapıştırın.\n'+sql)
 console.log('\nYalnızca sorgu doğru adı döndürürse doğrulanmış kişiye özel olarak iletin.\n'+code)
}
