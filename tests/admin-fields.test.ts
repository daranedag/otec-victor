import test from 'node:test';
import assert from 'node:assert/strict';
import { resources, fieldInfo, optionLabel, formatAdminValue, readSiteSettings, siteSettingFields } from '../src/lib/admin-fields';
import { adminSchemas } from '../src/server/admin-schemas';
import { placeholderContent } from '../src/data/placeholders';

test('all admin columns and form fields have explicit Spanish labels and help text', () => {
  assert.equal(resources.length,19);
  for(const resource of resources){
    for(const key of new Set([...resource.columns,...resource.fields.map(f=>f.name),'actions'])){
      const metadata=fieldInfo(resource.name,key);
      assert.ok(metadata.label.length>0,`${resource.name}.${key}: missing label`);
      assert.notEqual(metadata.description,'Dato adicional de este registro.',`${resource.name}.${key}: missing help`);
      assert.ok(!metadata.label.includes('_'),`${resource.name}.${key}: raw column name`);
    }
    for(const field of resource.fields){
      for(const option of field.options??[]){
        assert.notEqual(optionLabel(resource.name,field.name,option),option,`${resource.name}.${field.name}: untranslated option ${option}`);
      }
    }
  }
});

test('read-only detail fields have help, including fields not shown in the tables', () => {
  const details: Record<string,string[]>={
    profiles:['user_id','full_name','rut','phone','role','metadata','created_at','updated_at','first_names','last_names','document_type','document_number','occupation','region','commune','email'],
    enrollments:['id','user_id','course_id','status','moodle_user_id','moodle_enrollment_id','enrolled_at','created_at','updated_at','moodle_sync_status','moodle_sync_error','moodle_sync_at','moodle_sync_attempts','schedule_id','payment_order_id','progress_percent','grade_display','progress_synced_at','completed_at','access_expires_at'],
    payment_orders:['id','provider_id','provider_order_id','provider_payment_id','user_id','course_id','schedule_id','amount_clp','status','quantity','discount_clp','fulfillment_status','fulfillment_error','checkout_url','created_at','updated_at'],
    notification_outbox:['id','template_key','recipient','status','attempts','available_at','sent_at','last_error','created_at'],
    legal_documents:['id','kind','version','title','body','status','published_at','created_at','updated_at'],
    certificates:['id','enrollment_id','code','student_name','course_title','issued_at','revoked_at','created_at'],
    group_seats:['id','payment_order_id','code','redeemed_by','redeemed_at','revoked_at','created_at'],
  };
  for(const [resource,keys] of Object.entries(details))for(const key of keys)assert.notEqual(fieldInfo(resource,key).description,'Dato adicional de este registro.',`${resource}.${key}`);
});

test('status, amount, percentage, dates and booleans display friendly values without altering data', () => {
  assert.equal(optionLabel('courses','status','published'),'Publicado');
  assert.equal(optionLabel('profiles','role','admin'),'Administrador');
  assert.equal(optionLabel('enrollments','status','active'),'Activa');
  assert.equal(optionLabel('payment_orders','status','approved'),'Aprobado');
  assert.equal(optionLabel('courses','delivery_mode','asynchronous'),'A ritmo propio (asincrónico)');
  assert.equal(formatAdminValue('course_schedules','capacity',null),'Sin límite');
  assert.equal(formatAdminValue('coupons','active',false),'No');
  assert.equal(formatAdminValue('course_schedules','start_date','2026-12-10T00:00:00.000Z'),'10/12/2026');
  assert.equal(formatAdminValue('course_schedules','start_date','2026-12-10'),'10/12/2026');
  assert.equal(formatAdminValue('enrollments','progress_percent','25.00'),'25%');
  assert.equal(formatAdminValue('coupons','discount_value',10,{discount_type:'percent'}),'10%');
  assert.match(formatAdminValue('payment_orders','amount_clp',180000),/\$\s*180[.\s]000/);
  assert.equal(formatAdminValue('site_settings','key','public_site'),'Configuración general');
  assert.equal(formatAdminValue('courses','title','published'),'published');
  assert.equal(formatAdminValue('courses','audience','group'),'group');
});

test('individual site settings inputs preserve internal keys, unrelated values, and public defaults', () => {
  assert.deepEqual(siteSettingFields.map(f=>f.name).sort(),Object.keys(placeholderContent).sort());
  const original={brandName:'VYRCAP',contactPhone:'123',contactEmail:'old@example.com',extraSetting:'keep'};
  const form=new FormData();
  form.set('site-setting:brandName','VYRCAP');
  form.set('site-setting:contactPhone','');
  form.set('site-setting:contactEmail','new@example.com');
  form.set('site-setting:heroTitle','');
  const value=readSiteSettings(form,original);
  assert.deepEqual(value,{brandName:'VYRCAP',contactPhone:'',contactEmail:'new@example.com',extraSetting:'keep'});
  assert.equal(original.contactPhone,'123');
  assert.equal(adminSchemas.site_settings.safeParse({key:'public_site',value}).success,true);
});
