;(()=>{
const el=id=>document.getElementById(id)
const request=async body=>{
 const response=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json','X-EF':'1'},body:JSON.stringify(body)})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'İşlem tamamlanamadı.')
 return result
}
const channel=new BroadcastChannel('ef-session')
channel.onmessage=()=>location.replace('/')
if(el('logout')){
 el('logout').onclick=async()=>{
  try{
   await request({action:'logout'})
   channel.postMessage('logout')
   location.replace('/')
  }catch{el('msg').textContent='Çıkış yapılamadı. Yeniden deneyin.'}
 }
 return
}
let action
function mode(){
 if(!el('saved').hidden)return
 action=location.hash==='#register'?'register':location.hash==='#reset'?'reset':'login'
 const login=action==='login'
 el('title').textContent=el('submit').textContent=login?'Giriş yap':action==='register'?'Kayıt ol':'Şifreyi yenile'
 el('caption').textContent=login?'Şifre':'Yeni şifre (en az 15 karakter)'
 el('password').autocomplete=login?'current-password':'new-password'
 el('password').value=el('again').value=el('code').value=el('error').textContent=''
 el('repeat').hidden=el('hint').hidden=login
 el('again').required=!login
 el('keep').hidden=!login
 el('recover').hidden=action!=='reset'
 el('code').required=action==='reset'
 for(const link of document.querySelectorAll('.links a'))link.hidden=link.hash==='#'+action
}
mode()
window.addEventListener('hashchange',mode)
el('auth').onsubmit=async e=>{
 e.preventDefault()
 if(el('submit').disabled)return
 const username=el('username').value.trim().toLowerCase()
 const password=el('password').value
 const payload={action,username,remember:el('remember').checked}
 const fail=message=>el('error').textContent=message
 if(!/^[a-z0-9_.-]{3,32}$/.test(username))return fail('Kullanıcı adını kontrol edin.')
 if(action!=='login'){
  if([...password].length<15)return fail('En az 15 karakterlik bir şifre seçin.')
  if(password!==el('again').value)return fail('Şifreler eşleşmiyor.')
 }
 if(action==='reset')payload.code=el('code').value.trim().toLowerCase()
 el('submit').disabled=true
 fail('')
 try{
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('ef-etiket:v1:'+username),iterations:600000},key,256)
  payload.proof=Array.from(new Uint8Array(bits),x=>x.toString(16).padStart(2,'0')).join('')
  const result=await request(payload)
  if(result.recovery){
   el('auth').reset()
   el('auth').hidden=true
   el('saved').hidden=false
   el('recovery').textContent=result.recovery
   el('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(result.recovery);el('copy').textContent='Kopyalandı'}
    catch{el('copy').textContent='Kodu seçip kopyalayın'}
   }
  }else{
   channel.postMessage('login')
   location.replace('/')
  }
 }catch(err){fail(err instanceof SyntaxError?'Sunucuya ulaşılamadı. Tekrar deneyin.':err.message)}
 finally{el('submit').disabled=false}
}
})()
