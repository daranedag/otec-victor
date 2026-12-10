1. Estado de la migración
Componente	Estado
Migración del frontend React/Vite a Next.js	✅ Completado
Migración del backend Express a Next.js	✅ Completado
Migración de InsForge a Neon PostgreSQL	✅ Completado
Aplicación de las 5 migraciones SQL	✅ Completado
Repositorio en GitHub	✅ Completado
Despliegue en Vercel	✅ Completado
Conexión a base de datos de producción	✅ Completado
Panel administrativo	✅ Implementado
Portal del alumno	✅ Implementado
Ambiente Preview en Vercel	🟡 Pendiente de configurar


2. Pendientes prioritarios
2.1. Administración
- [x] Crear la primera cuenta de administrador.
- [x] Validar el acceso al panel /admin.
- [ ] Comprobar la gestión de cursos, fechas, usuarios y configuración del sitio.
La primera cuenta administrativa se creó en producción y el usuario confirmó el acceso.
2.2. Integración con Moodle (VPS propia)
- [x] Moodle disponible en https://aula.vyrcap.cl (confirmado por el usuario).
- [x] Actualizar la URL pública y configurar MOODLE_BASE_URL en Vercel Production.
- [x] Comprobar Moodle: dominio, rol Estudiante (5) y las 9 funciones REST disponibles; configurar MOODLE_ROLE_ID en Vercel.
- [x] Ejecutar el script de configuración REST de la VPS (`docs/moodle-vps.md`).
- [x] Habilitar los Web Services REST y verificar por HTTPS las 9 funciones autorizadas.
- [x] Generar el token de integración, vigente hasta el 10 de diciembre de 2027; verificar conexión y consultas de cursos/usuario técnico.
- [x] Configurar el token y el secreto de los jobs como variables sensibles en Vercel Production y redesplegar.
- [ ] Verificar la conexión a Moodle desde el panel de Next.js en producción.
- [ ] Disponer de un curso de prueba con material PDF o PPT.
- [ ] Obtener los IDs de los cursos reales.
- [ ] Validar la creación automática de alumnos y matrículas.
- [ ] Validar la sincronización de progreso, calificaciones y finalización de cursos.
- [ ] Comprobar la expiración y revocación de accesos.
- [ ] Configurar SMTP en Moodle y activar el timer de sincronización desde la VPS.
El servicio REST está operativo y las credenciales están configuradas en Vercel Production. Falta verificar la conexión desde Next.js, crear el primer curso real y probar la matrícula y el progreso de un alumno.
2.3. Integración con Mercado Pago
- [ ] Obtener acceso a la cuenta del cliente.
- [ ] Configurar credenciales de prueba.
- [ ] Configurar y validar el webhook.
- [ ] Realizar compras de prueba en Sandbox.
- [ ] Verificar la matrícula automática en Moodle después del pago.
- [ ] Probar reembolsos.
- [ ] Configurar las credenciales de producción.
2.4. Documentación legal
El sistema permite administrar y publicar los siguientes seis documentos, pero actualmente ninguno está publicado en producción:
- [ ] Términos y condiciones de uso.
- [ ] Política de privacidad y tratamiento de datos personales.
- [ ] Términos y condiciones de compra.
- [ ] Política de cancelaciones y devoluciones.
- [ ] Política de soporte y atención al alumno.
- [ ] Condiciones de aprobación y certificación.
Este punto es bloqueante, ya que el registro y la compra requieren la aceptación de documentos vigentes.
2.5. Correo electrónico
Ya existen 12 plantillas de notificaciones implementadas.
- [ ] Definir proveedor de correo transaccional (Resend, SendGrid u otro).
- [ ] Configurar correo y dominio corporativo.
- [ ] Obtener credenciales del proveedor.
- [ ] Revisar y aprobar las plantillas.
- [ ] Probar la verificación del correo electrónico.
- [ ] Probar la recuperación de contraseña.
- [ ] Habilitar las notificaciones automáticas.
2.6. Contenido comercial
- [ ] Cargar los cursos definitivos.
- [ ] Actualizar precios y descripciones.
- [ ] Definir fechas, horarios y cupos.
- [ ] Sustituir los testimonios de ejemplo.
- [ ] Confirmar las reglas de descuentos para grupos y exalumnos.
- [ ] Definir las condiciones de facturación.
- [ ] Establecer los requisitos de aprobación de cada curso.
- [ ] Definir el diseño oficial de los certificados.
3. Pendientes técnicos
Pendiente	Descripción
Vercel Preview	Conectar el ambiente de pruebas a la rama development de Neon.
Tareas programadas	Automatizar sincronizaciones Moodle, reintentos y notificaciones.
Dominio definitivo	Completado: vyrcap.cl y PUBLIC_SITE_URL en Vercel Production.
Documentación técnica	Actualizar el README con el despliegue realizado y la versión actual de pnpm.
Pruebas de aceptación	Validar el flujo completo con las integraciones reales.


El flujo principal que debemos probar de principio a fin es:
#chatgpt-mermaid-_r_245_{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:14px;fill:rgb(255, 255, 255);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_245_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_245_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_245_ .error-icon{fill:rgba(255, 255, 255, 0.03137254901960784);}#chatgpt-mermaid-_r_245_ .error-text{fill:rgb(255, 255, 255);stroke:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_245_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_245_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_245_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_245_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_245_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_245_ .marker{fill:rgba(255, 255, 249, 0.4980392156862745);stroke:rgba(255, 255, 249, 0.4980392156862745);}#chatgpt-mermaid-_r_245_ .marker.cross{stroke:rgba(255, 255, 249, 0.4980392156862745);}#chatgpt-mermaid-_r_245_ svg{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:14px;}#chatgpt-mermaid-_r_245_ p{margin:0;}#chatgpt-mermaid-_r_245_ .label{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .cluster-label text{fill:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .cluster-label span{color:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_245_ .label text,#chatgpt-mermaid-_r_245_ span{fill:rgb(255, 255, 255);color:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .node rect,#chatgpt-mermaid-_r_245_ .node circle,#chatgpt-mermaid-_r_245_ .node ellipse,#chatgpt-mermaid-_r_245_ .node polygon,#chatgpt-mermaid-_r_245_ .node path{fill:rgb(27, 40, 61);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-_r_245_ .rough-node .label text,#chatgpt-mermaid-_r_245_ .node .label text,#chatgpt-mermaid-_r_245_ .image-shape .label,#chatgpt-mermaid-_r_245_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_245_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_245_ .rough-node .label,#chatgpt-mermaid-_r_245_ .node .label,#chatgpt-mermaid-_r_245_ .image-shape .label,#chatgpt-mermaid-_r_245_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_245_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_245_ .root .anchor path{fill:rgba(255, 255, 249, 0.4980392156862745)!important;stroke-width:0;stroke:rgba(255, 255, 249, 0.4980392156862745);}#chatgpt-mermaid-_r_245_ .arrowheadPath{fill:rgba(255, 255, 249, 0.4980392156862745);}#chatgpt-mermaid-_r_245_ .edgePath .path{stroke:rgba(255, 255, 249, 0.4980392156862745);stroke-width:1px;}#chatgpt-mermaid-_r_245_ .flowchart-link{stroke:rgba(255, 255, 249, 0.4980392156862745);fill:none;}#chatgpt-mermaid-_r_245_ .edgeLabel{background-color:rgba(25, 24, 23, 1);text-align:center;}#chatgpt-mermaid-_r_245_ .edgeLabel p{background-color:rgba(25, 24, 23, 1);}#chatgpt-mermaid-_r_245_ .edgeLabel rect{opacity:0.5;background-color:rgba(25, 24, 23, 1);fill:rgba(25, 24, 23, 1);}#chatgpt-mermaid-_r_245_ .labelBkg{background-color:rgba(25, 24, 23, 0.5);}#chatgpt-mermaid-_r_245_ .cluster rect{fill:rgba(255, 255, 255, 0.03137254901960784);stroke:rgba(255, 255, 255, 0.082);stroke-width:1px;}#chatgpt-mermaid-_r_245_ .cluster text{fill:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ .cluster span{color:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:12px;background:rgba(255, 255, 255, 0.03137254901960784);border:1px solid rgba(255, 255, 255, 0.082);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_245_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(255, 255, 255);}#chatgpt-mermaid-_r_245_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_245_ .icon-shape,#chatgpt-mermaid-_r_245_ .image-shape{background-color:rgba(25, 24, 23, 1);text-align:center;}#chatgpt-mermaid-_r_245_ .icon-shape p,#chatgpt-mermaid-_r_245_ .image-shape p{background-color:rgba(25, 24, 23, 1);padding:2px;}#chatgpt-mermaid-_r_245_ .icon-shape .label rect,#chatgpt-mermaid-_r_245_ .image-shape .label rect{opacity:0.5;background-color:rgba(25, 24, 23, 1);fill:rgba(25, 24, 23, 1);}#chatgpt-mermaid-_r_245_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_245_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_245_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-_r_245_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_245_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_245_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_245_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_245_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_245_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_245_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_245_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_245_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-_r_245_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_245_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_245_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_245_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_245_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_245_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_245_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_245_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_245_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-_r_245_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_245_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_245_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-_r_245_ .node rect,#chatgpt-mermaid-_r_245_ .node circle,#chatgpt-mermaid-_r_245_ .node ellipse,#chatgpt-mermaid-_r_245_ .node polygon,#chatgpt-mermaid-_r_245_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_245_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_245_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_245_ .edgePaths .flowchart-link{stroke:rgba(255, 255, 249, 0.498);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_245_ .marker{fill:rgba(255, 255, 249, 0.498);stroke:rgba(255, 255, 249, 0.498);}#chatgpt-mermaid-_r_245_ :root{--mermaid-font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}Registro del alumnoVerificación de correoSelección del cursoPago en Mercado PagoMatrícula en MoodleRealización del cursoValidación de aprobaciónEmisión del certificado




4. Funcionalidades opcionales o de una segunda etapa
Estas no son necesarias para completar la migración inicial.
Funcionalidad	Estado
PayPal	Pendiente de implementación
Webpay Plus	Pendiente de implementación
Transferencia bancaria	Pendiente de implementación
Emisión automática de DTE mediante SII	Pendiente de implementación
Certificados descargables en PDF con QR	Pendiente de diseño e implementación
SSO entre la plataforma y Moodle	Pendiente de implementación
Google Analytics u otro proveedor de analítica	Pendiente de configuración
Integración externa con Retool	Opcional


5. Información que debemos solicitar al cliente
Para avanzar, resumiría la solicitud al cliente en estos puntos:
1. Cuenta de administrador de la plataforma.
2. Configuración del servicio REST de Moodle en la VPS propia.
3. Curso de prueba en Moodle.
4. Acceso a Mercado Pago.
5. Correo y dominio corporativo.
6. Documentos legales definitivos.
7. Información comercial definitiva de los cursos.
8. Requisitos de aprobación y modelo de certificado.
Mi recomendación: comenzar por crear la cuenta de administrador y configurar el ambiente Preview. Así podremos realizar las pruebas de Moodle, Mercado Pago y correo sin afectar la aplicación que ya está desplegada en producción.
