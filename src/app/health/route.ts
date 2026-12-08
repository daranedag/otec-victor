import { json,errorResponse } from '@/server/http';
import { query } from '@/server/db';
export const dynamic='force-dynamic';
export async function GET(){
  try{
    if(process.env.DATABASE_URL) await query('select 1');
    return json({ok:true,service:'vyrcap-next',database:process.env.DATABASE_URL?'connected':'not_configured'});
  }catch(error){return errorResponse(error);}
}
