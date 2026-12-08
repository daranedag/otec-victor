import 'server-only';
import type { PoolClient } from 'pg';
import { query,transaction } from './db';
import { ApiError } from './http';

export const requiredRegistration=['terms','privacy'];
export const requiredPurchase=['purchase_terms','refund_policy'];
export async function publicLegal() {
  return query<{id:string;kind:string;version:string;title:string;body:string}>("select id,kind,version,title,body from legal_documents where status='published' order by kind");
}
export async function acceptLegal(client:PoolClient,userId:string,ids:string[],kinds:string[]){
  const {rows}=await client.query<{id:string;kind:string}>("select id,kind from legal_documents where status='published' and kind=any($1::text[]) for share",[kinds]);
  if(rows.length!==kinds.length)throw new ApiError(503,'Los documentos legales aún no están disponibles.');
  if(rows.some(row=>!ids.includes(row.id))) throw new ApiError(400,'Debes aceptar las versiones vigentes de los documentos legales.');
  for(const row of rows)await client.query('insert into legal_acceptances(user_id,document_id) values($1,$2) on conflict do nothing',[userId,row.id]);
}
export async function publishLegal(id:string){
  return transaction(async client=>{
    const {rows:[doc]}=await client.query<{kind:string;status:string;body:string}>('select kind,status,body from legal_documents where id=$1 for update',[id]);
    if(!doc||doc.status!=='draft') throw new ApiError(409,'Solo se publica un borrador nuevo.');
    if(doc.body.trim().length<30)throw new ApiError(400,'Incorpora el documento completo preparado por el cliente.');
    await client.query("update legal_documents set status='archived' where kind=$1 and status='published'",[doc.kind]);
    await client.query("update legal_documents set status='published',published_at=now() where id=$1",[id]);
    return {ok:true};
  });
}
