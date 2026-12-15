import vault from '../drizzle/0000_curved_doctor_doom.sql'
import members from '../drizzle/0001_steep_namor.sql'
import codes from '../drizzle/0002_shocking_gideon.sql'
import pairs from '../drizzle/0003_aspiring_medusa.sql'
import auth from '../drizzle/0004_local_auth.sql'

// Cache only completion, never share a D1 request between Worker invocations.
let ready=false
export async function ensureSchema(db:D1Database){
 if(ready)return
 const marker=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='ef_username'").first()
 if(!marker){
  const sql=[vault,members,codes,pairs,auth].flatMap(file=>file.split('--> statement-breakpoint'))
  await db.batch(sql.map(statement=>db.prepare(statement.trim().replace(
   /^CREATE (TABLE|UNIQUE INDEX|INDEX) /,'CREATE $1 IF NOT EXISTS '
  ))))
 }
 ready=true
}
