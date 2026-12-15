import markup from '../app/markup'
import css from '../app/globals.css'
import {POST as ikas} from '../app/api/ikas/route'
import {POST as barcodes} from '../app/api/barcodes/route'
import {account,auth,cacheKey} from './auth'
import {ensureSchema} from './bootstrap'

const routes=new Map([['/api/ikas',ikas],['/api/barcodes',barcodes]])
const base={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}
const plain=(text:string,status:number)=>new Response(text,{status,headers:base})
const html=(body:string)=>new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EF Raf Etiketleri</title><style>${css}</style></head><body>${body}<script src="/auth.js?v=1"></script></body></html>`,{headers:{...base,'Content-Type':'text/html;charset=utf-8'}})
type Config={DB:D1Database,EF_AUTH_KEY?:string,EF_VAULT_KEY?:string,ASSETS:Fetcher}

const entry=`<main class="entry"><article class="auth">
<strong>EF</strong><h1>Raf etiketleri</h1>
<form id="auth" method="post">
<h2 id="title">Giriş yap</h2>
<label>Kullanıcı adı<input id="username" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32"></label>
<small id="hint" hidden>3–32 karakter. İngilizce harf, rakam, nokta, alt çizgi veya tire kullanın.</small>
<label id="recover" hidden>Kurtarma veya geçiş kodu<input id="code" autocomplete="off" spellcheck="false" maxlength="80"></label>
<label><span id="caption">Şifre</span><input type="password" id="password" required maxlength="256" autocomplete="current-password"></label>
<label id="repeat" hidden>Şifreyi tekrar girin<input type="password" id="again" maxlength="256" autocomplete="new-password"></label>
<label id="keep"><input type="checkbox" id="remember"> Beni hatırla (30 gün)</label>
<p role="alert" id="error"></p>
<button class="primary" id="submit">Giriş yap</button>
<div class="links"><a href="#register">Kayıt ol</a><a href="#reset">Şifremi unuttum</a><a href="#login" hidden>Girişe dön</a></div>
</form>
<div id="saved" hidden><h2>Kurtarma kodunu saklayın</h2>
<p>Bu kod yalnızca bir kez gösterilir. Şifrenizi yenilemek için gerekecek. Bir parola yöneticisine kaydedin.</p>
<code id="recovery"></code><button type="button" id="copy">Kodu kopyala</button>
<a class="primary" href="/">Kaydettim, giriş yap</a></div>
</article></main>`

async function handle(req:Request,env:Config){
 const {pathname:path,origin}=new URL(req.url)
 if(!env.DB||!env.EF_VAULT_KEY||!/^[a-f0-9]{64}$/.test(env.EF_VAULT_KEY)||
    (env.EF_AUTH_KEY!==undefined&&(env.EF_AUTH_KEY===env.EF_VAULT_KEY||!/^[a-f0-9]{64}$/.test(env.EF_AUTH_KEY))))
  return plain('Sunucu yapılandırması eksik.',503)
 if(req.method==='GET'&&(path==='/auth.js'||path==='/ef.js'))return env.ASSETS.fetch(req)
 const route=routes.get(path)
 if(route||path==='/api/auth'){
  if(req.method!=='POST'||req.headers.get('x-ef')!=='1'||req.headers.get('origin')!==origin||
     req.headers.get('content-type')?.split(';')[0]!=='application/json')return plain('Geçersiz istek.',403)
 }else if(path!=='/'||req.method!=='GET')return plain('Bulunamadı.',404)
 await ensureSchema(env.DB)
 const authKey=()=>env.EF_AUTH_KEY||cacheKey('ef-auth-root-v1',env.EF_VAULT_KEY!)
 if(path==='/api/auth')return auth(req,env.DB,await authKey())
 const current=await account(req,env.DB)
 if(!current)return route?plain('Giriş yapın.',401):html(entry)
 const {owner,scope}=current
 if(!/^[a-zA-Z0-9_-]+$/.test(scope))return plain('Geçersiz hesap.',403)
 if(route){
  // Reject stale tabs after another account signs in on the same browser.
  if(req.headers.get('x-ef-scope')!==scope)return plain('Oturum değişti.',403)
  return route(new Request(req.url,{method:'POST',headers:{'oai-authenticated-user-id':owner,'x-ef':'1','content-type':'application/json'},body:req.body}))
 }
 const page=markup.replace(/<a href=\/signout-with-chatgpt[^>]*>Çıkış<\/a>/,'<button id="logout" class="exit">Çıkış yap</button>')
 const cache=await cacheKey(owner,await authKey())
 return html(`<div id="workspace" data-scope="${scope}" data-cache="${cache}">${page}</div><script src="/ef.js?v=15"></script>`)
}
export default {
 async fetch(req:Request,env:Config){
  try{return await handle(req,env)}
  catch{return plain('İşlem tamamlanamadı. Sunucu ayarlarını kontrol edin.',503)}
 }
}
