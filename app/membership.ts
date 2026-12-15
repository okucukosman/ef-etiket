import { env } from 'cloudflare:workers'
export async function membership(owner:string){
 const row=await env.DB!.prepare("SELECT scope FROM ef_members WHERE owner=?").bind(owner).first<{scope:string|null}>()
 return row?.scope||null
}
