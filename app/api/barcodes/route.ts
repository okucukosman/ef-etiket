import {env} from 'cloudflare:workers'
import {membership} from '../../membership'
import {historySQL,reserve} from '../../pairs'
export async function POST(req:Request){
 const owner=req.headers.get('oai-authenticated-user-id')
 if(!owner||req.headers.get('x-ef')!=='1'||!await membership(owner))return new Response(null,{status:403})
 const reply=(x:unknown)=>Response.json(x,{headers:{'Cache-Control':'no-store'}})
 const {action,count,exclude,note='',offset=0,search=''}=await req.json()
 const db=env.DB!
 if(action==='history'&&Number.isSafeInteger(offset)&&offset>=0&&typeof search==='string'){
 const list=await db.prepare(historySQL+' AND (instr(i.code,?) OR instr(i.note,?) OR instr(p.sku,?)) ORDER BY i.created DESC,i.code DESC LIMIT 51 OFFSET ?').bind(owner,search,search,search,offset).all()
 return reply({rows:list.results.slice(0,50),more:list.results.length>50})
 }
 if(action!=='issue'||!Number.isInteger(count)||count<1||count>200||!Array.isArray(exclude)||exclude.length>100000||typeof note!=='string'||note.length>80)return reply({error:'Geçersiz giriş.'})
 try{return reply({rows:await reserve(owner,count,exclude,note.trim())})}
 catch{return reply({error:'Eşleşme oluşturulamadı. Önce geçmişi kontrol et.'})}
}
