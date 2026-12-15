import {historySQL,reserve} from '../../pairs'
import {membership} from "../../membership"
import { env } from "cloudflare:workers"
export async function POST(req: Request){
 const respond=(data:unknown)=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
 if(req.headers.get('x-ef')!=='1')return new Response(null,{status:403})
 let stage='İkas girişi'
 try{
 const owner=req.headers.get('oai-authenticated-user-id')
 if(!owner)return new Response(null,{status:401})
 if(!await membership(owner))return new Response(null,{status:403})
 const {action,product,variant,existing,exclude=[],label,confirmedCode,confirmedSku,page=1,selection,variantMode,titleKeys=[],client,key}=await req.json()
 const db=env.DB!
 if(action==='forget'){
 await db.prepare('DELETE FROM ikas_vault WHERE owner=?').bind(owner).run()
 return respond({saved:false})
 }
 const row=await db.prepare('SELECT sealed FROM ikas_vault WHERE owner=?').bind(owner).first<{sealed:string}>()
 if(action==='status')return respond({saved:!!row})
 if(action!=='store'&&!row)return respond({missing:true})
 const hex=(env as unknown as {EF_VAULT_KEY:string}).EF_VAULT_KEY
 if(!/^[a-f0-9]{64}$/.test(hex))throw Error(stage+' • Sunucu anahtarı eksik.')
 const aes=await crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g)!,x=>parseInt(x,16)),'AES-GCM',false,['encrypt','decrypt'])
 const enc=new TextEncoder(),additionalData=enc.encode(owner)
 async function write(value:object){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},aes,enc.encode(JSON.stringify(value)))
 const sealed=btoa(String.fromCharCode(...iv,...new Uint8Array(cipher)))
 await db.prepare('INSERT OR REPLACE INTO ikas_vault(owner,sealed) VALUES(?,?)').bind(owner,sealed).run()
 }
 async function read(){
 const bytes=Uint8Array.from(atob(row!.sealed),x=>x.charCodeAt(0))
 return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData},aes,bytes.slice(12))))
 }

 async function post(path:string,body:string,auth?:string){
 const r=await fetch('https://api.myikas.com/api/'+path,{method:'POST',redirect:'manual',headers:auth?{'Content-Type':'application/json',Authorization:'Bearer '+auth}:{'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(35000)})
 if(r.status>=300&&r.status<400)throw Error(stage+' • İkas yönlendirme döndürdü (HTTP '+r.status+'). Bilgiler başka adrese gönderilmedi.')
 if(!r.ok)throw Error(stage+' • HTTP '+r.status+' • '+(auth?'İkas özel uygulamasının ürün okuma iznini kontrol et.':'Client ID ve Client Secret çiftini kontrol et.')+(r.headers.get('cf-ray')?' • Referans '+r.headers.get('cf-ray'):''))
 try{return await r.json() as any}catch{throw Error(stage+' • İkas geçerli JSON göndermedi (HTTP '+r.status+').')}
 }
 const login=action==='store'?{client,key}:await read()
 if(!login.client||!login.key)throw Error(stage+' • İki alanı da doldur.')
 if(!login.token||login.until<Date.now()||action==='start'){
 const data=await post('admin/oauth/token',new URLSearchParams({grant_type:'client_credentials',client_id:login.client,client_secret:login.key}).toString())
 if(!data.access_token)throw Error(stage+' • Erişim anahtarı alınamadı.')
 login.token=data.access_token
 login.until=Date.now()+Math.max(30,Number(data.expires_in)||900)*900
 await write(login)
 }
 if(action==='store'||action==='start')return respond({saved:true})
 const token=login.token
 async function gql(query:string,variables?:object){
 const data=await post('v2/admin/graphql',JSON.stringify({query,variables}),token)
 if(data.errors?.length)throw Error(stage+' • '+String(data.errors[0].message).slice(0,250))
 return data.data
 }
 if(action==='plan'||action==='apply'){
 stage='İkas aktarımı'
 if(typeof product!=='string'||typeof variant!=='string'||!product||!variant||!Array.isArray(exclude)||exclude.length>100000)return respond({error:'Önce İkas ile eşitle.'})
 const fail=(error:string)=>respond({error})
 const id=JSON.stringify(product)
 const live=await gql('{listProduct(id:{eq:'+id+'}){data{id name variants{id sku barcodeList}}}}')
 const item=live.listProduct.data.find((p:any)=>p.id===product)
 const v=item?.variants?.find((x:any)=>x.id===variant)
 if(!v)return fail('Varyant bulunamadı. Yeniden eşitle.')
 const codes=(v.barcodeList||[]).filter((code:unknown)=>String(code??'').trim())
 const current=await db.prepare(historySQL+' AND p.variant=?').bind(owner,variant).first<any>()
 if(codes.length&&(!current||!codes.includes(current.code)))return fail('İkas’ta barkod var. Değiştirilmedi.')
 if(current&&(current.product!==product||v.sku&&v.sku!==current.sku))return fail('Ürün veya SKU değişmiş. İşlem durdu.')
 if(action==='plan'){
 if(existing&&codes.length)return fail('Ürünün zaten barkodu var.')
 try{
 const [pair]=await reserve(owner,1,exclude,String(label||item.name).slice(0,180),{variant,product,sku:v.sku||'',existing})
 return respond({code:pair.code,sku:pair.sku,kept:!!v.sku})
 }catch(e){return fail(e instanceof Error&&e.message.length<80?e.message:'Eşleşme kaydedilemedi.')}
 }
 if(!current||current.code!==confirmedCode||current.sku!==confirmedSku)return fail('Onaylanan eşleşme bulunamadı.')
 const {code,sku}=current
 if(current.state==='done'&&(!codes.includes(code)||v.sku!==sku))return fail('Daha önce aktarılmış kayıt değişmiş. Yeniden eşitle.')
 if(!codes.includes(code)||!v.sku){
 const check=await gql('{byCode:listProduct(barcodeList:{in:['+JSON.stringify(code)+']}){count data{variants{id barcodeList}}} bySku:listProduct(sku:{eq:'+JSON.stringify(sku)+'}){count data{variants{id sku}}}}')
 for(const [result,isCode] of [[check.byCode,true],[check.bySku,false]] as const){
 if(result.count>result.data.length||result.data.some((p:any)=>p.variants.some((x:any)=>x.id!==variant&&(isCode?x.barcodeList?.includes(code):x.sku===sku))))return fail('İkas’ta aynı barkod veya SKU var. İşlem durdu.')
 }
 const patch={id:variant,...(!v.sku?{sku}:{}),...(!codes.length?{barcodeList:[code]}:{})}
 const updated=await gql('mutation EFUpdate($input:UpdateProductInput!){updateProduct(input:$input){id variants{id sku barcodeList}}}',{input:{id:product,variants:[patch]}})
 const u=updated.updateProduct?.variants?.find((x:any)=>x.id===variant)
 if(u?.sku!==sku||!u?.barcodeList?.includes(code))return fail('Aktarım doğrulanamadı. Aynı eşleşmeyle tekrar dene.')
 }
 await db.prepare("UPDATE ef_pairs SET state='done',updated=? WHERE code=?").bind(Date.now(),code).run()
 return respond({code,sku,done:true})
 }
 if(!Number.isInteger(page)||page<1)throw Error('Sayfa hatası')
 const labels=['variantName','name','title','variantTitle']
 let titles=Array.isArray(titleKeys)?labels.filter(k=>titleKeys.includes(k)):[]
 let unit=selection
 if(!unit){
 stage='Birim alanlarını okuma'
 unit='unit'
 try{
 const result=await gql('{listProduct(pagination:{page:1,limit:10}){data{variants{__typename}}}}')
 const type=result.listProduct.data.flatMap((p:any)=>p.variants)[0]?.__typename
 async function fields(n:string){
 if(!/^\w+$/.test(n))throw Error('Tür bulunamadı')
 return (await gql('{__type(name:"'+n+'"){fields{name type{kind name ofType{kind name}}}}}')).__type.fields.map((f:any)=>({name:f.name,t:f.type.ofType||f.type}))
 }
 const vf=await fields(type)
 titles=labels.filter(k=>vf.some((f:any)=>f.name===k&&f.t.name==='String'))
 const u=vf.find((f:any)=>f.name==='unit')
 if(u?.t.kind==='OBJECT'){
 const fs=await fields(u.t.name)
 const scalars=(a:any[])=>a.filter(f=>['SCALAR','ENUM'].includes(f.t.kind)).map(f=>f.name).join(' ')
 let sub=scalars(fs)
 for(const f of fs.filter((f:any)=>f.t.kind==='OBJECT').slice(0,4)){
 const names=scalars(await fields(f.t.name))
 if(names)sub+=' '+f.name+'{'+names+'}'
 }
 if(sub)unit='unit{'+sub+'}'
 }
 }catch{unit='unit'}
 }
 if(typeof unit!=='string'||!/^unit[\w {}]{0,3000}$/.test(unit))throw Error('Birim seçimi geçersiz')
 stage='Ürünleri okuma'
 const variants=['variantValues{variantValueId variantValueName}','variantValues{variantValueId}','variantValues{variantValueName}','variantValues{name}','variantValues{id name}']
 let mode=Number.isInteger(variantMode)&&variants[variantMode]?variantMode:0
 let r:any
 for(;mode<variants.length;mode++){
 try{
 r=await gql('{listProduct(pagination:{page:'+page+',limit:50},sort:"-createdAt"){hasNext data{id name categories{name} variants{id sku isActive barcodeList '+titles.join(' ')+' '+variants[mode]+' prices{priceListId sellPrice discountPrice} '+unit+'}}}}')
 break
 }catch(err){
 if(mode===variants.length-1||!(/variantValue|Cannot query field "name"/i.test(String(err))))throw err
 }
 }
 let types:any[]=[]
 if(page===1&&mode<=1){
 try{types=(await gql('{listVariantType{values{id name}}}')).listVariantType||[]}
 catch(err){if(mode===1)throw err}
 }
 return respond({selection:unit,titleKeys:titles,variantMode:mode,types,...r.listProduct})
 }catch(e){return respond({error:e instanceof Error&&e.message.startsWith(stage)?e.message:stage+(e instanceof Error&&['TimeoutError','AbortError'].includes(e.name)?' • 35 saniyede yanıt gelmedi.':' • İkas bağlantısı kurulamadı ('+(e instanceof Error?e.name:'ağ hatası')+').')})}
}
