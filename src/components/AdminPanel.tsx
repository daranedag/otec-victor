'use client';
import { useEffect,useState } from 'react';
import { api,formatClp } from '@/lib/api';

type Row=Record<string,unknown>;
type Field={name:string;label:string;kind?:'text'|'long'|'number'|'date'|'json'|'lines'|'choice'|'datetime'|'boolean';options?:string[];nullable?:boolean;default?:unknown};
type Resource={name:string;label:string;fields:Field[];create?:boolean;key?:string;columns:string[]};
const f=(name:string,label:string,kind:Field['kind']='text',opts:Partial<Field>={}):Field=>({name,label,kind,...opts});
const publication=f('status','Estado','choice',{options:['draft','published','archived'],default:'draft'});
const sort=f('display_order','Orden','number',{default:0});
const meta=f('metadata','Metadatos (incluye moodle_course_id)','json',{default:{}});
const integration=f('status','Estado','choice',{options:['inactive','sandbox','active'],default:'inactive'});
const resources:Resource[]=[
  {name:'courses',label:'Cursos',create:true,columns:['title','id','price_clp','delivery_mode','status'],fields:[
    f('slug','Identificador URL'),f('title','Título'),f('short_description','Resumen','long'),f('description','Descripción','long'),f('objective','Objetivo','long'),f('contents','Contenidos (uno por línea)','lines',{default:[]}),f('audience','Público objetivo'),f('modality','Modalidad'),f('price_clp','Precio CLP','number',{default:0}),f('duration_hours','Horas','number',{default:0}),f('delivery_mode','Tipo de modalidad','choice',{options:['synchronous','asynchronous','mixed'],default:'synchronous'}),f('access_days','Días de acceso (opcional)','number',{nullable:true}),f('thumbnail_url','URL de imagen','text',{nullable:true}),f('moodle_course_url','URL del curso Moodle','text',{nullable:true}),publication,sort,meta]},
  {name:'course_schedules',label:'Calendario',create:true,columns:['course_title','start_date','end_date','capacity','status'],fields:[f('slug','Identificador URL'),f('course_id','ID curso (opcional)','text',{nullable:true}),f('course_title','Nombre del curso'),f('start_date','Inicio','date'),f('end_date','Término','date',{nullable:true}),f('capacity','Cantidad de cupos (vacío = sin límite)','number',{nullable:true}),f('enrollment_deadline','Cierre de matrícula (hora local)','datetime',{nullable:true}),f('time_label','Horario','text',{nullable:true}),f('modality','Modalidad','text',{default:'Online en vivo'}),f('note','Nota','long',{nullable:true}),publication,sort,meta]},
  {name:'testimonials',label:'Testimonios',create:true,columns:['author_name','author_role','quote','status'],fields:[f('slug','Identificador URL'),f('quote','Testimonio','long'),f('author_name','Autor'),f('author_role','Cargo'),f('photo_url','URL foto','text',{nullable:true}),publication,sort,meta]},
  {name:'site_settings',label:'Configuración del sitio',key:'key',create:true,columns:['key','updated_at'],fields:[f('key','Clave','choice',{options:['public_site'],default:'public_site'}),f('value','Textos y datos de contacto (JSON)','json',{default:{brandName:'VYRCAP - OTEC',contactEmail:'',contactPhone:'',moodleUrl:''}})]},
  {name:'site_blocks',label:'Bloques de contenido',create:true,columns:['slug','section','title','status'],fields:[f('slug','Identificador URL'),f('section','Sección'),f('title','Título'),f('eyebrow','Antetítulo','text',{nullable:true}),f('body','Texto','long',{nullable:true}),f('content','Contenido adicional','json',{default:{}}),publication,sort]},
  {name:'contact_messages',label:'Contactos',columns:['full_name','email','phone','message','status','created_at'],fields:[f('status','Estado','choice',{options:['new','read','resolved','archived'],default:'new'})]},
  {name:'legal_documents',label:'Documentos legales',create:true,columns:['kind','version','title','status'],fields:[f('kind','Tipo','choice',{options:['terms','privacy','purchase_terms','refund_policy','support','certification'],default:'terms'}),f('version','Versión'),f('title','Título'),f('body','Documento completo','long')]},
  {name:'coupons',label:'Cupones',create:true,columns:['code','discount_type','discount_value','max_uses','active'],fields:[f('code','Código'),f('description','Descripción','text',{nullable:true}),f('discount_type','Tipo','choice',{options:['percent','fixed'],default:'percent'}),f('discount_value','Valor','number',{default:10}),f('course_id','ID curso (opcional)','text',{nullable:true}),f('starts_at','Inicio','datetime',{nullable:true}),f('ends_at','Vencimiento','datetime',{nullable:true}),f('max_uses','Usos máximos (opcional)','number',{nullable:true}),f('active','Activo','boolean',{default:false})]},
  {name:'promotions',label:'Promociones',create:true,columns:['name','audience','minimum_quantity','discount_value','active'],fields:[f('name','Nombre'),f('audience','Segmento','choice',{options:['alumni','group'],default:'group'}),f('minimum_quantity','Mínimo de cupos','number',{default:2}),f('discount_type','Tipo','choice',{options:['percent','fixed'],default:'percent'}),f('discount_value','Valor','number',{default:10}),f('course_id','ID curso (opcional)','text',{nullable:true}),f('starts_at','Desde','datetime',{nullable:true}),f('ends_at','Hasta','datetime',{nullable:true}),f('active','Activo','boolean',{default:false})]},
  {name:'invoice_requests',label:'Solicitudes de factura',columns:['company_name','company_document','contact_email','status','payment_order_id'],fields:[f('status','Estado','choice',{options:['pending','issued','rejected','cancelled'],default:'pending'}),f('notes','Notas','long',{nullable:true})]},
  {name:'certificates',label:'Certificados',columns:['student_name','course_title','code','issued_at','revoked_at'],fields:[]},
  {name:'group_seats',label:'Cupos grupales',columns:['payment_order_id','redeemed_by','redeemed_at','revoked_at'],fields:[]},
  {name:'notification_templates',label:'Plantillas de correo',key:'key',columns:['name','subject','enabled'],fields:[f('name','Nombre'),f('subject','Asunto'),f('body','Plantilla','long'),f('enabled','Habilitada','boolean',{default:true})]},
  {name:'notification_outbox',label:'Cola de correos',columns:['template_key','recipient','status','attempts','sent_at','last_error'],fields:[]},
  {name:'profiles',label:'Usuarios',key:'user_id',columns:['full_name','email','role','document_number','phone','region','commune'],fields:[]},
  {name:'enrollments',label:'Matrículas',columns:['id','user_id','course_id','status','progress_percent','grade_display','moodle_sync_status','moodle_sync_error'],fields:[]},
  {name:'payment_orders',label:'Pagos',columns:['id','user_id','course_id','amount_clp','quantity','status','fulfillment_status','provider_payment_id'],fields:[]},
  {name:'payment_providers',label:'Medios de pago',columns:['name','status'],fields:[f('name','Nombre'),integration,f('public_config','Configuración pública (sin secretos)','json',{default:{}})]},
  {name:'integration_settings',label:'Integraciones',columns:['name','provider','status','notes'],fields:[f('name','Nombre'),f('provider','Proveedor'),integration,f('public_config','Configuración pública (sin secretos)','json',{default:{}}),f('notes','Notas','long',{nullable:true})]},
];
function display(value:unknown){
  if(value===null||value===undefined)return '—';
  if(typeof value==='object')return JSON.stringify(value);
  return String(value);
}
function fieldValue(field:Field,row:Row){
  const value=row[field.name]??field.default??'';
  if(field.kind==='json')return JSON.stringify(value||{},null,2);
  if(field.kind==='lines')return Array.isArray(value)?value.join('\n'):'';
  if(field.kind==='date')return String(value).slice(0,10);
  if(field.kind==='datetime'&&value){const date=new Date(String(value));return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  return String(value);
}
export default function AdminPanel({email}:{email:string}){
  const [section,setSection]=useState('overview');
  const [rows,setRows]=useState<Row[]>([]);
  const [metrics,setMetrics]=useState<Row>({});
  const [page,setPage]=useState(0);
  const [edit,setEdit]=useState<Row|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const resource=resources.find(r=>r.name===section);
  async function load(){
    setBusy(true);setMessage('');
    try{
      if(section==='overview')setMetrics(await api<Row>('/api/admin/dashboard'));
      else setRows(await api<Row[]>('/api/admin/'+section+'?page='+page));
    }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  useEffect(()=>{setRows([]);setEdit(null);void load();},[section,page]);
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(!resource||!edit)return;
    setBusy(true);setMessage('');
    try{
      const form=new FormData(event.currentTarget);
      const value:Row={};
      for(const field of resource.fields){
        const raw=String(form.get(field.name)??'');
        value[field.name]=field.nullable&&!raw?null:field.kind==='boolean'?raw==='true':field.kind==='datetime'?new Date(raw).toISOString():field.kind==='number'?Number(raw):field.kind==='json'?JSON.parse(raw):field.kind==='lines'?raw.split('\n').map(x=>x.trim()).filter(Boolean):raw;
      }
      const id=edit[resource.key??'id'];
      await api('/api/admin/'+resource.name+(id?'/'+encodeURIComponent(String(id)):''),{method:id?'PUT':'POST',body:JSON.stringify(value)});
      setEdit(null);await load();setMessage('Cambios guardados.');
    }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  async function action(endpoint:string,body:Row){
    setBusy(true);setMessage('');
    try {const result=await api('/api/admin/'+endpoint,{method:'POST',body:JSON.stringify(body)});await load();setMessage('Resultado: '+display(result));}
    catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  return <main className="admin-shell">
    <header className="admin-header"><div><img src="/assets/VYRCAP_logo.png" alt="VYRCAP" /><div><h1>Administración VYRCAP</h1><p>{email}</p></div></div><a className="ghost-button" href="/">Volver al sitio</a></header>
    <div className="admin-layout"><nav className="admin-nav" aria-label="Administración">
      <button className={section==='overview'?'selected':''} onClick={()=>{setSection('overview');setPage(0);}}>Resumen</button>
      {resources.map(r=><button className={section===r.name?'selected':''} key={r.name} onClick={()=>{setSection(r.name);setPage(0);}}>{r.label}</button>)}
    </nav>
    <section className="admin-content">
      <div className="admin-toolbar"><h2>{resource?.label??'Resumen de operación'}</h2><div><button className="ghost-button" disabled={busy} onClick={()=>void load()}>Actualizar</button>{resource?.create && (resource.name!=='site_settings'||!rows.length) && <button className="primary-button compact" onClick={()=>setEdit({})}>Crear registro</button>}</div></div>
      {message&&<p className="form-status" role="status">{message}</p>}
      {busy&&<p role="status">Cargando...</p>}
      {section==='overview'&&<div className="admin-metrics">{Object.entries({courses:'Cursos publicados',students:'Estudiantes',enrollments:'Matrículas activas',contacts:'Contactos pendientes',revenue_clp:'Ingresos aprobados'}).map(([k,l])=><article key={k}><span>{l}</span><strong>{k==='revenue_clp'?formatClp(Number(metrics[k]??0)):display(metrics[k])}</strong></article>)}</div>}
      {section==='payment_orders'&&<form className="admin-inline" onSubmit={e=>{e.preventDefault();void action('reconcile-payment',{paymentId:String(new FormData(e.currentTarget).get('paymentId'))});}}><label>Conciliar ID de pago Mercado Pago<input name="paymentId" pattern="[0-9]+" required /></label><button className="primary-button compact" disabled={busy}>Consultar proveedor</button></form>}
      {resource && <><div className="admin-table-scroll"><table className="admin-table"><thead><tr>{resource.columns.map(c=><th key={c}>{c}</th>)}<th>Acciones</th></tr></thead><tbody>
      {rows.map(row=><tr key={String(row[resource.key??'id'])}>{resource.columns.map(c=><td key={c}>{c==='amount_clp'||c==='price_clp'?formatClp(Number(row[c])):display(row[c])}</td>)}<td>
      {resource.fields.length>0 && !(section==='legal_documents'&&row.status!=='draft')?<button className="text-button" onClick={()=>setEdit(row)}>Editar</button>:<button className="text-button" onClick={()=>setEdit(row)}>Ver</button>}
      {section==='enrollments'&&<><button className="text-button" disabled={busy} onClick={()=>void action('retry-moodle',{enrollmentId:row.id})}>Reintentar Moodle</button>{row.status==='active'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Confirmas que el alumno completó el curso según las condiciones de VYRCAP?'))void action('complete-enrollment',{id:row.id});}}>Marcar completado</button>}{row.status==='completed'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Se verificaron los requisitos de aprobación y certificación?'))void action('issue-certificate',{id:row.id});}}>Emitir certificado</button>}</>}
      {section==='legal_documents'&&row.status==='draft'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Publicar esta versión definitiva? La anterior quedará archivada.'))void action('publish-legal',{id:row.id});}}>Publicar</button>}
      {section==='certificates'&&!row.revoked_at&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Revocar este certificado?'))void action('revoke-certificate',{id:row.id});}}>Revocar</button>}
      </td></tr>)}</tbody></table>{!rows.length&&!busy&&<p>No hay registros.</p>}</div>
      <div className="admin-toolbar"><button className="ghost-button" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page+1}</span><button className="ghost-button" disabled={rows.length<50||busy} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div></>}
      {edit&&resource&&<div className="modal-backdrop" onClick={()=>setEdit(null)}><section className="auth-modal admin-editor" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
      <div className="admin-toolbar"><h2>{resource.label}</h2><button className="ghost-button" onClick={()=>setEdit(null)}>Cerrar</button></div>
      {resource.fields.length&&!(section==='legal_documents'&&edit.status&&edit.status!=='draft')?<form key={String(edit[resource.key??'id']??'new')} onSubmit={save}>{resource.fields.map(field=><label key={field.name}>{field.label}
      {field.kind==='choice'||field.kind==='boolean'?<select name={field.name} defaultValue={fieldValue(field,edit)}>{(field.kind==='boolean'?['true','false']:field.options)?.map(o=><option key={o} value={o}>{field.kind==='boolean'?(o==='true'?'Sí':'No'):o}</option>)}</select>:
        ['long','json','lines'].includes(field.kind??'')?<textarea name={field.name} rows={field.kind==='json'?7:4} defaultValue={fieldValue(field,edit)} required={!field.nullable&&field.kind!=='lines'}/>:
        <input name={field.name} type={field.kind==='number'?'number':field.kind==='date'?'date':field.kind==='datetime'?'datetime-local':'text'} min={field.kind==='number'?0:undefined} defaultValue={fieldValue(field,edit)} required={!field.nullable}/>}
      </label>)}<button className="primary-button compact" disabled={busy} type="submit">Guardar</button>{message&&<p className="form-status">{message}</p>}</form>:<dl>{Object.entries(edit).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{display(v)}</dd></div>)}</dl>}
      </section></div>}
    </section></div>
  </main>;
}
