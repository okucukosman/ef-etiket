import {activate} from '../../membership'
export async function POST(req:Request){
 const owner=req.headers.get('oai-authenticated-user-id')
 if(!owner)return new Response(null,{status:401})
 if(req.headers.get('x-ef')!=='1')return new Response(null,{status:403})
 const {code}=await req.json()
 const status=await activate(owner,typeof code==='string'?code.trim():'')
 return new Response(null,{status,headers:{'Cache-Control':'no-store'}})
}
