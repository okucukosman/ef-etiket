import {env} from 'cloudflare:workers'
export function randomCode(){
 const n=new Uint32Array(1)
 do{crypto.getRandomValues(n)}while(n[0]>=4200000000)
 return '6160'+String(n[0]%100000000).padStart(8,'0')
}
export const historySQL='SELECT i.code,i.note,i.created,p.sku,p.state,p.variant,p.product FROM issued_codes i LEFT JOIN ef_pairs p ON p.code=i.code WHERE i.owner=?'
export async function reserve(owner:string,count:number,exclude:string[],note:string,target?:{variant:string,product:string,sku:string,existing?:string}){
 const db=env.DB!,now=Date.now(),blocked=new Set(exclude),rows:any[]=[]
 if(target){
 const prior=await db.prepare(historySQL+' AND p.variant=?').bind(owner,target.variant).first<any>()
 if(prior){
 if(target.existing&&prior.code!==target.existing)throw Error('Bu ürüne önceden barkod ayrılmış.')
 return [prior]
 }
 }
 const old=target?.existing||''
 const sku=target?.sku||''
 if(old){
 const chosen=await db.prepare(historySQL+' AND i.code=?').bind(owner,old).first<any>()
 if(!chosen||chosen.variant||chosen.sku&&sku&&chosen.sku!==sku)throw Error('Barkod bu ürünle eşleştirilemiyor.')
 if(chosen.sku){
 const r=await db.prepare("UPDATE ef_pairs SET variant=?,product=?,updated=? WHERE code=? AND variant IS NULL RETURNING *").bind(target!.variant,target!.product,now,old).first()
 if(!r)throw Error('Barkod daha önce ayrılmış.')
 return [r]
 }
 }
 for(let pass=0;pass<6&&rows.length<count;pass++){
 const pool=new Set<string>()
 while(pool.size<count-rows.length){
 const code=old||randomCode()
 if(old||!blocked.has(code))pool.add(code)
 }
 let next=Number((await db.prepare('SELECT MAX(seq) AS n FROM ef_pairs').first<any>())?.n||0)
 const candidates=[]
 for(const code of pool){
 let value=sku
 if(!value){
 do{if(++next>99999999)throw Error('SKU sınırına ulaşıldı.')
 value='EF'+String(next).padStart(8,'0')}while(blocked.has(value))
 }
 candidates.push({code,sku:value,seq:/^EF[0-9]{8}$/.test(value)&&!sku?next:null})
 }
 const json=JSON.stringify(candidates)
 const batch=await db.batch([
 db.prepare(`INSERT OR IGNORE INTO ef_pairs(code,sku,seq,variant,product,state,updated)
 SELECT json_extract(value,'$.code'),json_extract(value,'$.sku'),json_extract(value,'$.seq'),?,?,'pending',? FROM json_each(?)
 WHERE (?=1 OR NOT EXISTS(SELECT 1 FROM issued_codes WHERE code=json_extract(value,'$.code'))) RETURNING *`).bind(target?.variant||null,target?.product||null,now,json,old?1:0),
 db.prepare(`INSERT OR IGNORE INTO issued_codes(code,owner,note,created)
 SELECT p.code,?,?,? FROM ef_pairs p JOIN json_each(?) j ON p.code=json_extract(j.value,'$.code')`).bind(owner,note,now,json)
 ])
 rows.push(...batch[0].results.map(p=>({...p,note,created:now})))
 if(!sku)for(const entry of candidates)blocked.add(entry.sku)
 if(target&&!rows.length){
 const prior=await db.prepare(historySQL+' AND p.variant=?').bind(owner,target.variant).first<any>()
 if(prior&&(!old||prior.code===old))return [prior]
 if(sku||old)break
 }
 }
 if(!rows.length)throw Error('SKU, barkod veya varyant daha önce ayrılmış.')
 return rows
}
