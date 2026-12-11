'use client';
import { useEffect,useId,useRef,useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { api } from '@/lib/api';
import { dashboardFields,fieldInfo,formatAdminValue,optionLabel,readSiteSettings,resources,siteSettingFields,type Field,type FieldInfo,type Row } from '@/lib/admin-fields';
import type { MoodleConnectionStatus } from '@/lib/moodle-config';

// Render help above both the horizontally scrolling table and the scrollable editor.
function InfoHint({label,description}:FieldInfo){
  const id=useId();
  const button=useRef<HTMLButtonElement>(null);
  const pinned=useRef(false);
  const [placement,setPlacement]=useState<{left:number;top?:number;bottom?:number;width:number}|null>(null);
  function show(){
    const rect=button.current?.getBoundingClientRect();if(!rect)return;
    const width=Math.min(300,window.innerWidth-24);
    const left=Math.max(12,Math.min(rect.left+rect.width/2-width/2,window.innerWidth-width-12));
    setPlacement({left,width,...(window.innerHeight-rect.bottom<160?{bottom:window.innerHeight-rect.top+8}:{top:rect.bottom+8})});
  }
  function hide(){pinned.current=false;setPlacement(null);}
  useEffect(()=>{
    if(!placement)return;
    function outside(event:PointerEvent){if(!button.current?.contains(event.target as Node))hide();}
    function escape(event:KeyboardEvent){if(event.key==='Escape')hide();}
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    window.addEventListener('scroll',hide,true);
    window.addEventListener('resize',hide);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);window.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);};
  },[placement]);
  return <>
    <button ref={button} type="button" className="admin-info-button" aria-label={'Información: '+label} aria-describedby={id} aria-expanded={!!placement}
      onPointerEnter={event=>{if(event.pointerType==='mouse')show();}}
      onPointerLeave={()=>{if(!pinned.current&&document.activeElement!==button.current)hide();}}
      onFocus={show} onBlur={hide} onClick={()=>{if(pinned.current)hide();else{pinned.current=true;show();}}}>
      <Info size={15} strokeWidth={2} aria-hidden="true"/>
    </button>
    <span id={id} className="admin-visually-hidden">{description}</span>
    {placement&&createPortal(<span className="admin-info-tooltip" style={placement} aria-hidden="true">{description}</span>,document.body)}
  </>;
}
function HelpLabel({info,htmlFor}:{info:FieldInfo;htmlFor?:string}){
  return <span className="admin-help-label">{htmlFor?<label htmlFor={htmlFor}>{info.label}</label>:<span>{info.label}</span>}<InfoHint {...info}/></span>;
}
function SiteSettingsFields({row,field}:{row:Row;field:Field}){
  const source=row.value??field.default;
  const value=source&&typeof source==='object'&&!Array.isArray(source)?source as Row:{};
  return <fieldset className="admin-settings-group">
    <legend><HelpLabel info={fieldInfo('site_settings','value')}/></legend>
    <p className="admin-field-note">Los bloques de contenido publicados pueden tener prioridad sobre los textos de inicio y de Nosotros.</p>
    {siteSettingFields.map(setting=>{
      const id='admin-site-setting-'+setting.name;
      const props={id,name:'site-setting:'+setting.name,defaultValue:typeof value[setting.name]==='string'?String(value[setting.name]):'',maxLength:10000};
      return <div className="admin-field" key={setting.name}><HelpLabel info={setting} htmlFor={id}/>{setting.long?<textarea {...props} rows={4}/>:<input {...props} type="text"/>}</div>;
    })}
  </fieldset>;
}
function EditField({resource,field,row}:{resource:string;field:Field;row:Row}){
  const id='admin-field-'+field.name;
  const info=fieldInfo(resource,field.name);
  if(resource==='site_settings'&&field.name==='value')return <SiteSettingsFields row={row} field={field}/>;
  const props={id,name:field.name,defaultValue:fieldValue(field,row)};
  return <div className="admin-field">
    <HelpLabel info={info} htmlFor={id}/>
    {field.kind==='choice'||field.kind==='boolean'?<select {...props}>{(field.kind==='boolean'?['true','false']:field.options)?.map(o=><option key={o} value={o}>{optionLabel(resource,field.name,o)}</option>)}</select>:
      ['long','json','lines'].includes(field.kind)?<textarea {...props} rows={field.kind==='json'?7:4} required={!field.nullable&&field.kind!=='lines'}/>:
      <input {...props} type={field.kind==='number'?'number':field.kind==='date'?'date':field.kind==='datetime'?'datetime-local':'text'} min={field.kind==='number'?0:undefined} required={!field.nullable}/>}
  </div>;
}
function MoodleStatusPanel(){
  const [result,setResult]=useState<MoodleConnectionStatus|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function check(){
    setBusy(true);setError('');setResult(null);
    try{setResult(await api<MoodleConnectionStatus>('/api/admin/moodle-status'));}
    catch(e){setError(e instanceof Error?e.message:'No se pudo consultar Moodle.');}
    finally{setBusy(false);}
  }
  return <section className="admin-moodle-status" aria-label="Conexión del aula virtual">
    <div className="admin-toolbar"><h3>Aula virtual Moodle</h3><button className="ghost-button" disabled={busy} onClick={()=>void check()}>{busy?'Verificando...':'Verificar conexión'}</button></div>
    <p>Comprueba el servicio REST y consulta los cursos disponibles para asociarlos al catálogo. El token nunca se muestra en el panel.</p>
    {error&&<p role="alert" className="form-status">{error}</p>}
    {result&&<div aria-live="polite">
      <p><strong>{result.status==='connected'?'Conexión REST verificada':result.status==='error'?'Error de conexión':'Configuración pendiente'}</strong> — {result.message}</p>
      <dl className="admin-moodle-details"><div><dt>Dirección del aula</dt><dd>{result.baseUrl?<a href={result.baseUrl} target="_blank" rel="noreferrer">{result.baseUrl}</a>:'Sin configurar'}</dd></div><div><dt>Token técnico</dt><dd>{result.tokenConfigured?'Configurado':'Pendiente'}</dd></div><div><dt>Rol de estudiante</dt><dd>{result.roleId??'Pendiente'}</dd></div></dl>
      {result.missingFunctions.length>0&&<details><summary>Funciones de Moodle pendientes ({result.missingFunctions.length})</summary><ul>{result.missingFunctions.map(name=><li key={name}><code>{name}</code></li>)}</ul></details>}
      {result.courses.length>0?<><h4>Cursos encontrados</h4><p>Copia el enlace del curso correspondiente en el campo «Enlace al curso en Moodle» de la sección Cursos.</p><div className="admin-table-scroll"><table className="admin-table"><thead><tr><th scope="col"><HelpLabel info={{label:'Código Moodle',description:'Identificador real del curso en el aula virtual.'}}/></th><th scope="col"><HelpLabel info={{label:'Nombre del curso',description:'Nombre que tiene el curso en Moodle.'}}/></th><th scope="col"><HelpLabel info={{label:'Enlace del curso',description:'Enlace que debes asociar al curso del catálogo de VYRCAP.'}}/></th><th scope="col"><HelpLabel info={{label:'Visibilidad',description:'Indica si el curso está configurado como visible u oculto en Moodle.'}}/></th></tr></thead><tbody>{result.courses.map(course=><tr key={course.id}><td>{course.id}</td><td>{course.name}</td><td><a href={course.url} target="_blank" rel="noreferrer">{course.url}</a></td><td>{course.visible?'Visible':'Oculto'}</td></tr>)}</tbody></table></div></>:result.status==='connected'&&<p>No se encontraron cursos accesibles para la cuenta técnica.</p>}
    </div>}
  </section>;
}
function EmailStatusPanel({email}:{email:string}){
  const [status,setStatus]=useState<{configured:boolean;enabled:boolean;sender:string|null}|null>(null);
  const [result,setResult]=useState<{recipient:string;messageId:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;api<{configured:boolean;enabled:boolean;sender:string|null}>('/api/admin/email-status').then(value=>{if(active)setStatus(value);}).catch(e=>{if(active)setError((e as Error).message);});return()=>{active=false;};},[]);
  async function testEmail(){
    if(!confirm(`¿Enviar un único correo de prueba a ${email}? No se procesará la cola de notificaciones.`))return;
    setBusy(true);setError('');setResult(null);
    try{setResult(await api<{recipient:string;messageId:string}>('/api/admin/test-email',{method:'POST'}));}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="admin-moodle-status" aria-label="Correo transaccional Resend">
    <div className="admin-toolbar"><h3>Correo transaccional Resend</h3><button className="ghost-button" disabled={busy||!status?.configured} onClick={()=>void testEmail()}>{busy?'Enviando...':'Enviar correo de prueba'}</button></div>
    <p>La prueba se envía únicamente a tu correo administrativo ({email}), sin activar los envíos generales ni procesar la cola. La clave no se muestra.</p>
    {status&&<dl className="admin-moodle-details"><div><dt>Conexión configurada</dt><dd>{status.configured?'Sí':'Pendiente'}</dd></div><div><dt>Envíos generales</dt><dd>{status.enabled?'Habilitados':'Desactivados'}</dd></div><div><dt>Remitente</dt><dd>{status.sender??'Sin configurar'}</dd></div></dl>}
    {error&&<p className="form-status" role="alert">{error}</p>}
    {result&&<p role="status"><strong>Correo aceptado por Resend.</strong> Destinatario: {result.recipient}. ID de envío: {result.messageId}. Verifica su recepción.</p>}
  </section>;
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
        if(resource.name==='site_settings'&&field.name==='value'){
          value[field.name]=readSiteSettings(form,edit[field.name]??field.default);
          continue;
        }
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
    try {const result=await api('/api/admin/'+endpoint,{method:'POST',body:JSON.stringify(body)});await load();setMessage('Resultado: '+formatAdminValue(section,'result',result));}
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
      {section==='overview'&&<div className="admin-metrics">{Object.entries(dashboardFields).map(([k,info])=><article key={k}><HelpLabel info={info}/><strong>{formatAdminValue('overview',k,metrics[k])}</strong></article>)}</div>}
      {section==='integration_settings'&&<><MoodleStatusPanel/><EmailStatusPanel email={email}/></>}
      {section==='payment_orders'&&<form className="admin-inline" onSubmit={e=>{e.preventDefault();void action('reconcile-payment',{paymentId:String(new FormData(e.currentTarget).get('paymentId'))});}}><div className="admin-field"><HelpLabel info={{label:'Código del pago en Mercado Pago',description:'Ingresa el número de pago de Mercado Pago para consultar su estado y conciliarlo con la orden del sitio.'}} htmlFor="admin-payment-id"/><input id="admin-payment-id" name="paymentId" pattern="[0-9]+" required /></div><button className="primary-button compact" disabled={busy}>Consultar proveedor</button></form>}
      {resource && <><div className="admin-table-scroll"><table className="admin-table"><thead><tr>{resource.columns.map(c=><th scope="col" key={c}><HelpLabel info={fieldInfo(resource.name,c)}/></th>)}<th scope="col"><HelpLabel info={fieldInfo(resource.name,'actions')}/></th></tr></thead><tbody>
      {rows.map(row=><tr key={String(row[resource.key??'id'])}>{resource.columns.map(c=><td key={c}>{formatAdminValue(resource.name,c,row[c],row)}</td>)}<td>
      {resource.fields.length>0 && !(section==='legal_documents'&&row.status!=='draft')?<button className="text-button" onClick={()=>setEdit(row)}>Editar</button>:<button className="text-button" onClick={()=>setEdit(row)}>Ver</button>}
      {section==='enrollments'&&<><button className="text-button" disabled={busy} onClick={()=>void action('retry-moodle',{enrollmentId:row.id})}>Reintentar Moodle</button>{row.status==='active'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Confirmas que el alumno completó el curso según las condiciones de VYRCAP?'))void action('complete-enrollment',{id:row.id});}}>Marcar completado</button>}{row.status==='completed'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Se verificaron los requisitos de aprobación y certificación?'))void action('issue-certificate',{id:row.id});}}>Emitir certificado</button>}</>}
      {section==='legal_documents'&&row.status==='draft'&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Publicar esta versión definitiva? La anterior quedará archivada.'))void action('publish-legal',{id:row.id});}}>Publicar</button>}
      {section==='certificates'&&!row.revoked_at&&<button className="text-button" disabled={busy} onClick={()=>{if(confirm('¿Revocar este certificado?'))void action('revoke-certificate',{id:row.id});}}>Revocar</button>}
      </td></tr>)}</tbody></table>{!rows.length&&!busy&&<p>No hay registros.</p>}</div>
      <div className="admin-toolbar"><button className="ghost-button" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page+1}</span><button className="ghost-button" disabled={rows.length<50||busy} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div></>}
      {edit&&resource&&<div className="modal-backdrop" onClick={()=>setEdit(null)}><section className="auth-modal admin-editor" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
      <div className="admin-toolbar"><h2>{resource.label}</h2><button className="ghost-button" onClick={()=>setEdit(null)}>Cerrar</button></div>
      {resource.fields.length>0&&!(section==='legal_documents'&&edit.status&&edit.status!=='draft')?<form key={String(edit[resource.key??'id']??'new')} onSubmit={save}>{resource.fields.map(field=><EditField key={field.name} resource={resource.name} field={field} row={edit}/>)}<button className="primary-button compact" disabled={busy} type="submit">Guardar</button>{message&&<p className="form-status">{message}</p>}</form>:<dl>{Object.entries(edit).map(([k,v])=><div key={k}><dt><HelpLabel info={fieldInfo(resource.name,k)}/></dt><dd className="admin-readable-value">{formatAdminValue(resource.name,k,v,edit)}</dd></div>)}</dl>}
      </section></div>}
    </section></div>
  </main>;
}
