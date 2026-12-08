import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
export class ApiError extends Error {
  constructor(public status: number, message: string, public code = 'request_error') { super(message); }
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function errorResponse(error: unknown) {
  if (error instanceof ApiError) return json({ error: { message: error.message, code: error.code } }, error.status);
  if (error instanceof ZodError) return json({ error: { message: 'Revisa los datos ingresados.', code: 'validation_error', details: error.flatten() } }, 400);
  if (error instanceof SyntaxError) return json({ error: { message: 'JSON inválido.' } }, 400);
  console.error('BFF request error', error instanceof Error ? error.name : 'Unknown error', (error as { code?: string })?.code);
  return json({ error: { message: 'No fue posible completar la operación.' } }, 500);
}
export async function body(request: Request): Promise<unknown> {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new ApiError(415, 'Se requiere JSON.');
  const data = await request.text();
  if (Buffer.byteLength(data) > 128_000) throw new ApiError(413, 'Solicitud demasiado grande.');
  return JSON.parse(data);
}
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const site = new URL(request.url).origin;
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && origin !== site && origin !== process.env.PUBLIC_SITE_URL?.replace(/\/$/, ''))) {
    throw new ApiError(403, 'Origen no autorizado.');
  }
}
