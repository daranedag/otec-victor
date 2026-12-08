import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { directClient } from './db.mjs';
const db=directClient();
await db.connect();
try{
  await db.query("select pg_advisory_lock(hashtext('otec-victor-migrations'))");
  await db.query('create table if not exists schema_migrations(filename text primary key,checksum text not null,applied_at timestamptz not null default now())');
  const files=(await readdir('migrations')).filter(n=>n.endsWith('.sql')).sort();
  for(const filename of files){
    const sql=(await readFile('migrations/'+filename,'utf8')).replace(/\r\n/g,'\n');
    const checksum=createHash('sha256').update(sql).digest('hex');
    const {rows:[existing]}=await db.query('select checksum from schema_migrations where filename=$1',[filename]);
    if(existing){if(existing.checksum!==checksum) throw new Error('Migración modificada después de aplicarse: '+filename); continue;}
    await db.query('begin');
    try{
      await db.query(sql);
      await db.query('insert into schema_migrations(filename,checksum) values($1,$2)',[filename,checksum]);
      await db.query('commit');
      console.log('Aplicada:',filename);
    }catch(err){await db.query('rollback');throw err;}
  }
  if(process.argv.includes('--seed')){
    if(process.env.ALLOW_DEMO_SEED!=='true') throw new Error('Los datos de ejemplo requieren ALLOW_DEMO_SEED=true. Nunca ejecutarlos sobre contenido real.');
    const {rows:[{count}]}=await db.query('select count(*)::int as count from courses');
    if(count) throw new Error('La base ya tiene cursos; no se sobrescribirá contenido.');
    await db.query('begin');
    try{await db.query(await readFile('seeds/demo.sql','utf8'));await db.query('commit');console.log('Datos de demostración cargados.');}
    catch(err){await db.query('rollback');throw err;}
  }
}finally{
  await db.query("select pg_advisory_unlock(hashtext('otec-victor-migrations'))").catch(()=>{});
  await db.end();
}

