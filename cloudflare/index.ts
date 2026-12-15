import {createRemoteJWKSet,jwtVerify} from 'jose'
import markup from '../app/markup'
import css from '../app/globals.css'
import {membership} from '../app/membership'
import {POST as ikas} from '../app/api/ikas/route'
import {POST as barcodes} from '../app/api/barcodes/route'
import {POST as join} from '../app/api/join/route'

const issuer='https://orhann.cloudflareaccess.com'
const jwks=createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs'))
const routes=new Map([['/api/join',join],['/api/ikas',ikas],['/api/barcodes',barcodes]])
const base={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}
const plain=(text:string,status:number)=>new Response(text,{status,headers:base})
const html=(body:string)=>new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EF Raf Etiketleri</title><style>${css}</style></head><body>${body}</body></html>`,{headers:{...base,'Content-Type':'text/html;charset=utf-8'}})
type Config={ACCESS_AUD?:string,EF_INVITE?:string,EF_VAULT_KEY?:string,ASSETS:Fetcher}
export default {
 async fetch(req:Request,env:Config){
  const url=new URL(req.url)
  const aud=env.ACCESS_AUD?.trim()
  if(!aud)return plain('EF Etiket • Cloudflare Access kurulumu bekleniyor.',503)
  const jwt=req.headers.get('Cf-Access-Jwt-Assertion')
  if(!jwt)return plain('Cloudflare Access oturumu gerekli.',401)
  let owner:string
  try{
   const {payload}=await jwtVerify(jwt,jwks,{issuer,audience:aud,algorithms:['RS256'],requiredClaims:['exp','sub','email']})
   if(!payload.sub||typeof payload.email!=='string'||!payload.email)return plain('Kullanıcı bulunamadı.',403)
   owner='access:'+payload.sub
  }catch{return plain('Cloudflare Access oturumu doğrulanamadı.',403)}
  if(!env.EF_INVITE||!/^[a-f0-9]{64}$/.test(env.EF_VAULT_KEY||''))return plain('EF_INVITE veya EF_VAULT_KEY ayarı eksik.',503)
  const path=url.pathname
  const route=routes.get(path)
  if(route){
   if(req.method!=='POST'||req.headers.get('x-ef')!=='1'||req.headers.get('origin')!==url.origin)return plain('Geçersiz istek.',403)
   // Forward only the verified subject, never client-provided identity headers.
   return route(new Request(req.url,{method:'POST',headers:{'oai-authenticated-user-id':owner,'x-ef':'1','content-type':'application/json'},body:req.body}))
  }
  if(req.method!=='GET')return plain('Geçersiz istek.',405)
  if(path==='/join.js')return new Response(joinScript,{headers:{...base,'Content-Type':'application/javascript'}})
  const scope=await membership(owner)
  if(!scope)return html('<main class="entry"><article><strong>EF</strong><h1>Raf etiketleri</h1><p>İlk giriş için davet kodunu gir.</p><form><label>Davet kodu<input type="password" required maxlength="128" autocomplete="off"></label><p role="alert"></p><button class="primary">Etkinleştir</button></form><a href="/cdn-cgi/access/logout">Çıkış</a></article></main><script src="/join.js"></script>')
  if(path==='/ef.js')return env.ASSETS.fetch(req)
  if(path!=='/')return plain('Bulunamadı.',404)
  if(!/^[a-zA-Z0-9_-]+$/.test(scope))return plain('Geçersiz hesap.',403)
  const page=markup.replace('/signout-with-chatgpt?return_to=%2F','/cdn-cgi/access/logout')
  return html(`<div id="workspace" data-scope="${scope}">${page}</div><script src="/ef.js?v=12"></script>`)
 }
}
const joinScript=`document.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 const button=document.querySelector('button'),message=document.querySelector('[role=alert]')
 button.disabled=true
 try{
 const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json','X-EF':'1'},body:JSON.stringify({code:document.querySelector('input').value})})
 if(r.status===200&&!r.redirected){location.replace('/');return}
 message.textContent=r.status===429?'15 dakika sonra yeniden dene.':r.status===403?'Davet kodunu kontrol et.':'Oturumu yenile.'
 }catch{message.textContent='Bağlantı hatası.'}finally{button.disabled=false}
}`
