import { existsSync } from 'node:fs';
import pg from 'pg';
for (const filename of ['.env.local','.env']) if (existsSync(filename)) process.loadEnvFile(filename);
export function directClient(){
  const url=process.env.DATABASE_URL_UNPOOLED;
  if(!url) throw new Error('Configura DATABASE_URL_UNPOOLED para el entorno de destino.');
  if(new URL(url).hostname.includes('-pooler')) throw new Error('Las migraciones necesitan una conexión directa, sin pooler.');
  return new pg.Client({connectionString:url,connectionTimeoutMillis:15000});
}
