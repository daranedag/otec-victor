'use client';
import { useEffect,useState } from 'react';
import { api,formatClp } from '@/lib/api';
import type { Course,CourseSchedule } from '@/lib/content';

export type LegalDoc={id:string;kind:string;version:string;title:string;body:string};
type Quote={quantity:number;subtotalClp:number;discountClp:number;totalClp:number;discountLabel:string|null;remaining:number|null};
export default function PurchasePanel({course,schedules,demo,profile,onAuth}:{course:Course;schedules:CourseSchedule[];demo:boolean;profile:Record<string,unknown>|null;onAuth:()=>void}){
  const dates=schedules.filter(s=>s.courseId===course.id&&s.enrollmentOpen);
  const [schedule,setSchedule]=useState(dates[0]?.id??'');
  const [quantity,setQuantity]=useState(1);
  const [coupon,setCoupon]=useState('');
  const [quote,setQuote]=useState<Quote|null>(null);
  const [invoice,setInvoice]=useState(false);
  const [docs,setDocs]=useState<LegalDoc[]>([]);
  const [accepted,setAccepted]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{if(!demo)api<LegalDoc[]>('/api/legal').then(d=>setDocs(d.filter(x=>['purchase_terms','refund_policy'].includes(x.kind)))).catch(()=>{});},[demo]);
  useEffect(()=>{setQuote(null);},[schedule,quantity,coupon,profile?.user_id]);
  const needsDate=course.deliveryMode!=='asynchronous';
  const draft={courseId:course.id,scheduleId:schedule||null,quantity,coupon:coupon||undefined};
  async function price(){
    setBusy(true);setMessage('');
    try{setQuote(await api<Quote>('/api/commerce/quote',{method:'POST',body:JSON.stringify(draft)}));}
    catch(e){setQuote(null);setMessage((e as Error).message);}finally{setBusy(false);}
  }
  async function checkout(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!profile){onAuth();return;}
    if(profile.role!=='student'){setMessage('Utiliza una cuenta de alumno para realizar la compra.');return;}
    if(!profile.email_verified_at){setMessage('Confirma tu correo electrónico en Mi cuenta para realizar la compra.');return;}
    if(!quote){setMessage('Calcula el total para revisar el precio antes del pago.');return;}
    if(docs.length!==2||accepted.length!==2){setMessage('Es necesario aceptar las condiciones de compra y devoluciones vigentes.');return;}
    const form=new FormData(event.currentTarget);
    setBusy(true);setMessage('');
    try{
      const data=await api<{checkout_url:string;reused?:boolean}>('/api/payments/mercadopago/create-preference',{method:'POST',body:JSON.stringify({...draft,expectedTotal:quote.totalClp,legalAcceptanceIds:accepted,
        ...(invoice?{invoice:{companyName:form.get('companyName'),companyDocument:form.get('companyDocument'),activity:form.get('activity'),address:form.get('address'),contactEmail:form.get('contactEmail')}}:{})})});
      window.location.assign(data.checkout_url);
    }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  if(demo)return <div><span>Valor del curso</span><strong>{formatClp(course.priceClp)}</strong><p>El pago requiere una base de datos conectada.</p></div>;
  return <form className="purchase-form" onSubmit={checkout}>
    <div className="purchase-summary"><div><span>Valor por alumno</span><strong>{formatClp(course.priceClp)}</strong></div><span>{course.deliveryMode==='asynchronous'?'Asincrónico':course.deliveryMode==='mixed'?'Mixto':'Sincrónico'}</span></div>
    {needsDate && <label>Fecha de inicio<select value={schedule} onChange={e=>setSchedule(e.target.value)} required><option value="">Seleccionar fecha</option>{dates.map(d=><option key={d.id} value={d.id}>{d.startDate} {d.availableSeats!=null?'· '+d.availableSeats+' cupos disponibles':''}</option>)}</select></label>}
    {needsDate&&!dates.length&&<p className="form-status">Este curso no tiene próximas fechas habilitadas para compra.</p>}
    <div className="purchase-grid"><label>Cantidad de cupos<input type="number" min={1} max={50} value={quantity} onChange={e=>setQuantity(Number(e.target.value))} required /></label><label>Cupón (opcional)<input value={coupon} onChange={e=>setCoupon(e.target.value)} placeholder="Código" maxLength={60}/></label></div>
    {quantity>1&&<p>Tu cuenta recibe el primer cupo; los adicionales podrán canjearse con códigos únicos desde Mi cuenta.</p>}
    <button type="button" className="ghost-button" disabled={busy||needsDate&&!schedule} onClick={()=>void price()}>Calcular total</button>
    {quote&&<div className="purchase-totals"><span>Subtotal: {formatClp(quote.subtotalClp)}</span>{quote.discountClp>0&&<span>Descuento ({quote.discountLabel}): −{formatClp(quote.discountClp)}</span>}<strong>Total: {formatClp(quote.totalClp)}</strong></div>}
    <label className="check-line"><input type="checkbox" checked={invoice} onChange={e=>setInvoice(e.target.checked)}/> Solicitar factura para empresa</label>
    {invoice&&<div className="purchase-grid"><label>Razón social<input name="companyName" required/></label><label>RUT empresa<input name="companyDocument" required/></label><label>Giro<input name="activity" required/></label><label>Dirección<input name="address" required/></label><label>Correo facturación<input name="contactEmail" type="email" required/></label></div>}
    {profile&&docs.map(doc=><label className="check-line" key={doc.id}><input type="checkbox" checked={accepted.includes(doc.id)} onChange={e=>setAccepted(v=>e.target.checked?[...v,doc.id]:v.filter(id=>id!==doc.id))}/><span>Acepto <a href={'/legal/'+doc.kind} target="_blank" rel="noreferrer">{doc.title} (v{doc.version})</a></span></label>)}
    {profile&&docs.length!==2&&<p className="form-status">Las condiciones de compra y devoluciones todavía no están publicadas.</p>}
    <button className="primary-button compact" type="submit" disabled={busy||needsDate&&!schedule}>{profile?'Continuar a Mercado Pago':'Inicia sesión o crea tu cuenta para comprar'}</button>
    {message&&<p className="form-status" role="status">{message}</p>}
  </form>;
}

