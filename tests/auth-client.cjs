const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {randomBytes,webcrypto,pbkdf2Sync}=require('node:crypto')
const script=fs.readFileSync('public/ef.js','utf8')
const rand=()=>randomBytes(32).toString('hex')
async function loginForm(){
 const fields={saved:{hidden:true},auth:{reset(){}}}
 const get=id=>id==='logout'?null:(fields[id]||={})
 const password=rand()
 let payload
 vm.runInNewContext(fs.readFileSync('public/auth.js','utf8'),{
  window:{addEventListener(){}},document:{getElementById:get,querySelectorAll:()=>[]},
  crypto:webcrypto,TextEncoder,BroadcastChannel:class{},location:{hash:'#register'},
  fetch:async(path,req)=>{
   assert.equal(path,'/api/auth')
   assert.ok(!req.body.includes(password))
   payload=JSON.parse(req.body)
   return {ok:true,json:async()=>({recovery:rand()})}
  }
 })
 get('username').value='TestUser'
 get('password').value=get('again').value=password
 await get('auth').onsubmit({preventDefault(){}})
 assert.equal(payload.username,'testuser')
 assert.equal(payload.proof,pbkdf2Sync(password,'ef-etiket:v1:testuser',600000,32,'sha256').toString('hex'))
 assert.equal(get('saved').hidden,false)
}
async function cache(){
 const key=rand()
 let catalog={data:[{name:'Ürün'}],c:{edge:5,client:'old',key:'old'},source:'CSV'}
 const context=async material=>{
  const request={}
  const workspace={dataset:{scope:'oldScope',cache:material}}
  const ctx=vm.createContext({
   crypto:webcrypto,TextEncoder,TextDecoder,document:{getElementById:()=>workspace},
   indexedDB:{open:()=>request},window:{addEventListener(){}},data:[],refresh(){},info(){},
   db:async(mode,fn)=>fn({get:()=>catalog,put:v=>{catalog=v}})
  })
  vm.runInContext(script.slice(script.indexOf('let saving='),script.indexOf('function possible('))+
    script.slice(script.indexOf('const scope=document.'),script.lastIndexOf('})();')),ctx)
  await request.onsuccess()
  return ctx
 }
 await context(key)
 assert.ok(catalog.sealed&&!catalog.data&&!catalog.c)
 const saved=catalog
 const other=await context(rand())
 assert.equal(other.data.length,0)
 await other.save()
 assert.equal(saved,catalog)
 const first=await context(key)
 assert.equal(first.c.edge,5)
 assert.equal(first.data[0].name,'Ürün')
 assert.ok(!('client' in first.c)&&!('key' in first.c))
}
Promise.all([loginForm(),cache()]).then(()=>console.log('PASS form and encrypted cache')).catch(e=>{console.error(e);process.exitCode=1})
