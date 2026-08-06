// Correos transaccionales de la tienda.
//
// Se mandan por SMTP. Las credenciales viven SOLO en las variables de entorno
// de Vercel; el codigo no depende del proveedor:
//   SMTP_HOST        servidor SMTP (por defecto smtp.gmail.com)
//   SMTP_PORT        puerto (por defecto 465, SSL)
//   SMTP_USER        usuario SMTP
//   SMTP_PASS        contrasena/clave de aplicacion o API key
//   SMTP_FROM        remitente visible, ej. pedidos@printexpressweb.com
//                    (si no se define, se usa SMTP_USER)
//   SMTP_REPLY_TO    a donde van las respuestas del cliente (si no, SMTP_FROM)
//   CORREO_NEGOCIO   a donde llegan los avisos de pedido nuevo
//
// Para enviar DESDE el dominio hace falta un proveedor que lo permita
// (Resend, Zoho, Workspace…): Gmail no manda como @printexpressweb.com.
// Cambiar de proveedor = cambiar estas variables, sin tocar el codigo.
//
// Si faltan las credenciales, `enviar()` no truena: registra y sigue. Un
// correo que falla nunca debe tumbar un cobro ya confirmado.

import nodemailer from 'nodemailer';
import { etiquetaPaso } from './_lib.js';

const SITIO = 'https://printexpressweb.com';
const WHATSAPP = '529981005174';

/* ---------- Transporte ---------- */
let _transporte = null;

function transporte() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;
  if (!_transporte) {
    const port = Number(process.env.SMTP_PORT) || 465;
    _transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465, // 465 = SSL; 587 = STARTTLS
      auth: { user, pass },
    });
  }
  return _transporte;
}

// Remitente visible. Preferimos el dominio (SMTP_FROM); si no, el usuario SMTP.
const remitente = () => {
  const dir = process.env.SMTP_FROM || process.env.SMTP_USER || '';
  return `"Print Express" <${dir}>`;
};

/**
 * Manda un correo. Devuelve true si salio, false si no se pudo.
 * Nunca lanza: quien la llama esta en medio de un cobro.
 */
export async function enviar({ para, asunto, html, responderA }) {
  try {
    const t = transporte();
    if (!t) {
      console.warn('[correo] sin SMTP_USER/SMTP_PASS: no se envio', asunto);
      return false;
    }
    if (!para) {
      console.warn('[correo] sin destinatario:', asunto);
      return false;
    }
    await t.sendMail({
      from: remitente(),
      to: para,
      subject: asunto,
      html,
      // A donde responde el cliente: lo explicito, o el buzon de atencion.
      replyTo: responderA || process.env.SMTP_REPLY_TO || process.env.SMTP_FROM || process.env.SMTP_USER,
    });
    console.log('[correo] enviado:', asunto, '->', para);
    return true;
  } catch (e) {
    console.error('[correo] fallo el envio:', asunto, e.message);
    return false;
  }
}

/**
 * Igual que enviar(), pero DEVUELVE el error exacto de SMTP en vez de tragarlo.
 * Solo para el endpoint de prueba: asi el error (auth invalida, host malo…)
 * se ve en pantalla y no hay que bucear en los logs.
 */
export async function enviarDiagnostico({ para, asunto, html }) {
  const t = transporte();
  if (!t) return { ok: false, error: 'Faltan SMTP_USER o SMTP_PASS en Vercel.' };
  try {
    await t.sendMail({
      from: remitente(),
      to: para,
      subject: asunto,
      html,
      replyTo: process.env.SMTP_REPLY_TO || process.env.SMTP_FROM || process.env.SMTP_USER,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/* ---------- Utilidades de plantilla ---------- */
const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const money = n =>
  '$' + Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Los clientes de correo ignoran <style>: todo va en atributos style.
// El charset se declara ademas del encabezado MIME: hay clientes que se
// guian por el meta y sin el se rompen los acentos.
const marco = (titulo, cuerpo) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;">
<div style="margin:0;padding:24px 12px;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:#FFE500;padding:20px 26px;">
        <img src="${SITIO}/logo.png" alt="Print Express" width="150"
             style="display:block;border:0;height:auto;max-width:150px;">
        <div style="color:#1A1A1A;font-size:13px;margin-top:7px;font-weight:600;">${esc(titulo)}</div>
      </td>
    </tr>
    <tr><td style="padding:26px;color:#1A1A1A;font-size:14px;line-height:1.6;">${cuerpo}</td></tr>
    <tr>
      <td style="background:#fafafa;padding:18px 26px;color:#737373;font-size:12px;line-height:1.6;border-top:1px solid #eeeeee;">
        ¿Dudas? Escríbenos por
        <a href="https://wa.me/${WHATSAPP}" style="color:#1A1A1A;font-weight:bold;">WhatsApp</a>
        o responde a este correo.<br>
        Print Express · Cancún, Q. Roo
      </td>
    </tr>
  </table>
</div>
</body></html>`;

const boton = (url, texto) => `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;">
  <tr><td style="background:#FFE500;border-radius:6px;">
    <a href="${esc(url)}" style="display:inline-block;padding:12px 22px;color:#1A1A1A;font-weight:bold;font-size:14px;text-decoration:none;">${esc(texto)}</a>
  </td></tr>
</table>`;

// Tabla de lo comprado, con subtotal, envio y total.
function tablaLineas(lineas, totales) {
  const filas = (lineas || []).map(l => `
    <tr>
      <td style="padding:9px 0;border-bottom:1px solid #eeeeee;">
        ${esc(l.descripcion)}<br>
        <span style="color:#737373;font-size:12px;">${l.cantidad} × ${money(l.precioUnitario)}</span>
      </td>
      <td style="padding:9px 0;border-bottom:1px solid #eeeeee;text-align:right;white-space:nowrap;">
        ${money(l.cantidad * l.precioUnitario)}
      </td>
    </tr>`).join('');

  const envio = Number(totales?.envio || 0);
  const sumaLinea = (et, val, fuerte) => `
    <tr>
      <td style="padding:${fuerte ? '10' : '4'}px 0;${fuerte ? 'font-weight:bold;font-size:16px;border-top:2px solid #1A1A1A;' : 'color:#737373;'}">${et}</td>
      <td style="padding:${fuerte ? '10' : '4'}px 0;text-align:right;${fuerte ? 'font-weight:bold;font-size:16px;border-top:2px solid #1A1A1A;' : 'color:#737373;'}">${val}</td>
    </tr>`;

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:6px 0 4px;">
    ${filas}
    ${sumaLinea('Subtotal', money(totales?.subtotal ?? 0), false)}
    ${sumaLinea(envio > 0 ? 'Envío' : 'Entrega', envio > 0 ? money(envio) : 'Sin costo de envío', false)}
    ${sumaLinea('Total', money(totales?.total ?? 0), true)}
  </table>`;
}

const bloqueEntrega = pedido => {
  if (pedido.entrega?.tipo === 'digital') {
    return `<p style="margin:0 0 6px;"><strong>Entrega:</strong> digital, te la enviamos por correo. No requiere envío físico.</p>`;
  }
  return `<p style="margin:0 0 6px;"><strong>Entrega a domicilio</strong><br>
    ${esc(pedido.entrega?.localidad || '')}<br>
    <span style="color:#737373;">${esc(pedido.entrega?.direccion || '')}</span></p>`;
};

/* ============================================================
   1) NOTA DE VENTA AL CLIENTE
   ============================================================ */
export function plantillaNotaVenta(pedido) {
  const tel = (pedido.contacto?.telefono || '').replace(/\D/g, '');
  const ultimos4 = tel.slice(-4);
  const enlace = `${SITIO}/seguimiento?folio=${encodeURIComponent(pedido.folio)}`;
  const nombre = (pedido.clienteNombre || '').split(' ')[0];

  const cuerpo = `
    <p style="margin:0 0 12px;font-size:16px;">Gracias por tu compra${nombre ? ', ' + esc(nombre) : ''}.</p>
    <p style="margin:0 0 16px;">Recibimos tu pago y tu pedido ya entró a producción. Este correo es tu nota de venta.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafa;border-radius:8px;margin-bottom:18px;">
      <tr><td style="padding:14px 16px;">
        <span style="color:#737373;font-size:12px;">FOLIO</span><br>
        <strong style="font-size:18px;letter-spacing:1px;">${esc(pedido.folio)}</strong>
      </td></tr>
    </table>

    <h3 style="margin:0 0 4px;font-size:15px;">Tu pedido</h3>
    ${tablaLineas(pedido.lineas, pedido.totales)}

    <h3 style="margin:20px 0 4px;font-size:15px;">Entrega</h3>
    ${bloqueEntrega(pedido)}

    <h3 style="margin:20px 0 4px;font-size:15px;">Sigue tu pedido</h3>
    <p style="margin:0;">Puedes consultar en qué va cuando quieras, con tu folio y los
      <strong>últimos 4 dígitos de tu teléfono${ultimos4 ? ` (${esc(ultimos4)})` : ''}</strong>.</p>
    ${boton(enlace, 'Ver mi pedido')}

    <p style="margin:14px 0 0;color:#737373;font-size:13px;">
      Te contactamos por WhatsApp para afinar los detalles y el archivo de impresión.</p>`;

  return {
    asunto: `Tu pedido ${pedido.folio} — Print Express`,
    html: marco('Nota de venta', cuerpo),
  };
}

/* ============================================================
   2) AVISO DE PEDIDO NUEVO PARA EL NEGOCIO
   ============================================================ */
export function plantillaAvisoNegocio(pedido) {
  const tel = pedido.contacto?.telefono || '';
  const telLimpio = tel.replace(/\D/g, '');

  const cuerpo = `
    <p style="margin:0 0 14px;font-size:16px;"><strong>Entró un pedido pagado.</strong></p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafa;border-radius:8px;margin-bottom:16px;">
      <tr><td style="padding:14px 16px;font-size:14px;line-height:1.7;">
        <strong style="font-size:17px;">${esc(pedido.folio)}</strong><br>
        ${esc(pedido.clienteNombre)}<br>
        ${tel ? `<a href="https://wa.me/52${esc(telLimpio)}" style="color:#1A1A1A;font-weight:bold;">${esc(tel)}</a>` : '<span style="color:#737373;">sin teléfono</span>'}
        ${pedido.contacto?.email ? `<br><a href="mailto:${esc(pedido.contacto.email)}" style="color:#737373;">${esc(pedido.contacto.email)}</a>` : ''}
      </td></tr>
    </table>

    ${tablaLineas(pedido.lineas, pedido.totales)}

    <h3 style="margin:20px 0 4px;font-size:15px;">Entrega</h3>
    ${bloqueEntrega(pedido)}

    ${pedido.notasCliente ? `
      <h3 style="margin:20px 0 4px;font-size:15px;">Nota del cliente</h3>
      <p style="margin:0;background:#fafafa;padding:12px 14px;border-radius:6px;white-space:pre-line;">${esc(pedido.notasCliente)}</p>` : ''}

    ${boton('https://printexpresspe.vercel.app', 'Abrir la suite')}`;

  return {
    asunto: `Nuevo pedido ${pedido.folio} — ${money(pedido.totales?.total)}`,
    html: marco('Pedido nuevo desde la tienda', cuerpo),
  };
}

/* ============================================================
   3) AVISO AL CLIENTE DE CAMBIO DE ESTADO
   ============================================================ */
export function plantillaCambioEstado(pedido, estado, nota) {
  const enlace = `${SITIO}/seguimiento?folio=${encodeURIComponent(pedido.folio)}`;
  const nombre = (pedido.clienteNombre || '').split(' ')[0];
  const label = etiquetaPaso(estado);

  // Frase acorde al paso; es lo primero que lee el cliente.
  const RESUMEN = {
    pago:        'Recibimos tu pago y ya estamos preparando tu pedido.',
    recibido:    'Tu pedido está anotado y entró a la fila de producción.',
    informacion: 'Necesitamos afinar un detalle contigo para poder avanzar.',
    produccion:  'Tu trabajo ya se está imprimiendo.',
    enviado:     'Tu pedido va en camino.',
    entregado:   '¡Tu pedido fue entregado! Gracias por tu compra.',
  };

  const cuerpo = `
    <p style="margin:0 0 12px;font-size:16px;">Hola${nombre ? ' ' + esc(nombre) : ''},</p>
    <p style="margin:0 0 16px;">Tu pedido <strong>${esc(pedido.folio)}</strong> cambió de estado:</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFE500;border-radius:8px;margin-bottom:16px;">
      <tr><td style="padding:16px 18px;">
        <span style="font-size:12px;color:#5c5400;">ESTADO ACTUAL</span><br>
        <strong style="font-size:19px;">${esc(label)}</strong>
      </td></tr>
    </table>

    <p style="margin:0 0 4px;">${esc(RESUMEN[estado] || '')}</p>

    ${nota ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafa;border-left:3px solid #1A1A1A;border-radius:4px;margin:16px 0;">
        <tr><td style="padding:12px 14px;white-space:pre-line;">${esc(nota)}</td></tr>
      </table>` : ''}

    ${boton(enlace, 'Ver el seguimiento')}`;

  return {
    asunto: `Tu pedido ${pedido.folio}: ${label}`,
    html: marco('Actualización de tu pedido', cuerpo),
  };
}
