import { NextRequest } from 'next/server';
import { GET as dispatch } from '@/app/api/[...path]/route';
export async function GET(request:NextRequest){return dispatch(request,{params:Promise.resolve({path:['payments','mercadopago','webhook']})});}
export const POST=GET;
