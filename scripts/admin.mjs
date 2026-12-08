import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { directClient } from './db.mjs';
const email=process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password=process.env.ADMIN_PASSWORD;
if(!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length<12 || password.length>128) throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD (12-128 caracteres).');
const salt=randomBytes(16).toString('hex');
const hash=(await promisify(scrypt)(password,salt,64)).toString('hex');
const db=directClient();
await db.connect();
try{
  await db.query('begin');
  const {rows:[account]}=await db.query("insert into accounts(email,password_hash) values($1,$2) on conflict(email) do nothing returning id",[email,'scrypt:'+salt+':'+hash]);
  if(!account) throw new Error('Ese correo ya existe. No se cambiarán contraseñas ni roles automáticamente.');
  await db.query("insert into profiles(user_id,full_name,role) values($1,$2,'admin')",[account.id,process.env.ADMIN_NAME||'Administración']);
  await db.query('commit');
  console.log('Cuenta administrativa creada. Retira ADMIN_PASSWORD del entorno.');
}catch(e){await db.query('rollback');throw e;}
finally{await db.end();}
