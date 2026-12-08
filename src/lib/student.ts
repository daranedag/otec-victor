export const regions=['Arica y Parinacota','Tarapacá','Antofagasta','Atacama','Coquimbo','Valparaíso','Metropolitana','O’Higgins','Maule','Ñuble','Biobío','La Araucanía','Los Ríos','Los Lagos','Aysén','Magallanes','Fuera de Chile'];
export function validRut(value:string){
  const rut=value.replace(/[.\-\s]/g,'').toUpperCase();
  if(!/^\d{7,8}[0-9K]$/.test(rut))return false;
  let sum=0,mult=2;
  for(const digit of rut.slice(0,-1).split('').reverse()){sum+=Number(digit)*mult;mult=mult===7?2:mult+1;}
  const result=11-sum%11;
  return rut.slice(-1)===(result===11?'0':result===10?'K':String(result));
}
export function normalizeRut(value:string){const r=value.replace(/[.\-\s]/g,'').toUpperCase();return r.slice(0,-1)+'-'+r.slice(-1);}
