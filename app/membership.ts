import { env } from 'cloudflare:workers'
export async function membership(owner:string){
 const row=await env.DB!.prepare("SELECT scope FROM ef_members WHERE owner=?").bind(owner).first<{scope:string|null}>()
 return row?.scope||null
}
export async function activate(owner:string,code:string){
 if(await membership(owner))return 200
 const now=Date.now()
 const row=await env.DB!.prepare(`INSERT INTO ef_members(owner,attempts,window_start) VALUES (?,1,?)
 ON CONFLICT(owner) DO UPDATE SET
 attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END,
 window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END
 RETURNING attempts`).bind(owner,now,now-900000,now-900000).first<{attempts:number}>()
 if(!row||row.attempts>5)return 429
 const expected=(env as unknown as {EF_INVITE:string}).EF_INVITE
 if(!expected||!code||code.length>128)return 403
 const sign=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))
 const [a,b]=await Promise.all([sign(expected),sign(code)])
 if(a.reduce((d,v,i)=>d|(v^b[i]),0)!==0)return 403
 await env.DB!.prepare("UPDATE ef_members SET scope=COALESCE(scope,?),attempts=0 WHERE owner=?").bind(crypto.randomUUID(),owner).run()
 return 200
}
