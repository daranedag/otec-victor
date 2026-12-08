export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept','application/json');
  if (options.body) headers.set('Content-Type','application/json');
  const response = await fetch(path,{...options,headers,credentials:'same-origin',cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message ?? 'No fue posible completar la solicitud.');
  return data as T;
}
export function formatClp(value: number) {
  return new Intl.NumberFormat('es-CL',{ style:'currency',currency:'CLP',maximumFractionDigits:0 }).format(value);
}
export type BackendMeProfile = Record<string, unknown>;
export type BackendMeEnrollment = {id:string;status:string;moodle_sync_status:string;progress_percent:string|null;grade_display:string|null;progress_synced_at:string|null;access_expires_at:string|null;course:{title:string;slug:string;moodleCourseUrl:string|null}};
export type BackendMePaymentOrder = {id:string;course_title:string;amount_clp:number;status:string;quantity:number;discount_clp:number;fulfillment_status:string;fulfillment_error:string|null;invoice_status:string|null;checkout_url:string|null};


