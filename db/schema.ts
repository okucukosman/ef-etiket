import { sqliteTable,text } from 'drizzle-orm/sqlite-core'
export const vault=sqliteTable('ikas_vault',{owner:text('owner').primaryKey(),sealed:text('sealed').notNull()})
import { integer } from 'drizzle-orm/sqlite-core'
export const members=sqliteTable('ef_members',{
 owner:text('owner').primaryKey(),scope:text('scope'),attempts:integer('attempts').notNull(),windowStart:integer('window_start').notNull()
})
import {index} from 'drizzle-orm/sqlite-core'
export const issued=sqliteTable('issued_codes',{
 code:text('code').primaryKey(),owner:text('owner').notNull(),note:text('note').notNull(),created:integer('created').notNull()
},t=>[index('issued_history').on(t.owner,t.created,t.code)])
import {uniqueIndex} from 'drizzle-orm/sqlite-core'
export const pairs=sqliteTable('ef_pairs',{
 code:text('code').primaryKey(), sku:text('sku').notNull(), seq:integer('seq'), variant:text('variant'), product:text('product'), state:text('state').notNull(), updated:integer('updated').notNull()
},t=>[uniqueIndex('pairs_sku').on(t.sku),uniqueIndex('pairs_seq').on(t.seq),uniqueIndex('pairs_variant').on(t.variant)])
export const users=sqliteTable('ef_users',{
 owner:text('owner').primaryKey().references(()=>members.owner),
 username:text('username').notNull(),
 password:text('password_hash'),
 recovery:text('recovery_hash').notNull(),
 claimExpiry:integer('claim_expiry'),
 version:integer('version').notNull().default(1)
},t=>[uniqueIndex('ef_username').on(t.username)])

export const sessions=sqliteTable('ef_sessions',{
 digest:text('digest').primaryKey(),
 owner:text('owner').notNull().references(()=>users.owner),
 version:integer('version').notNull(),
 expires:integer('expires').notNull()
},t=>[index('ef_session_expiry').on(t.expires),index('ef_session_owner').on(t.owner)])

export const attempts=sqliteTable('ef_auth_limits',{
 bucket:text('bucket').primaryKey(),
 expires:integer('expires').notNull(),
 hits:integer('hits').notNull()
},t=>[index('ef_limit_expiry').on(t.expires)])
