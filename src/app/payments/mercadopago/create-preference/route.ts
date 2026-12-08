import { NextRequest } from 'next/server';
import { POST as dispatch } from '@/app/api/[...path]/route';
export async function POST(request:NextRequest){return dispatch(request,{params:Promise.resolve({path:['payments','mercadopago','create-preference']})});}
