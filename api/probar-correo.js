// GET/POST /api/probar-correo?token=XXX&to=tucorreo@dominio.com
//
// Diagnostico: manda un correo de prueba y devuelve si salio o el error EXACTO
// de SMTP (auth invalida, host equivocado, etc.). Sirve para confirmar la
// configuracion del proveedor sin tener que hacer una compra real.
//
// Protegido por un token secreto (PRUEBA_TOKEN en Vercel). Si esa variable no
// existe, el endpoint queda DESACTIVADO. Borra la variable cuando termines de
// probar para cerrarlo del todo.

import { cors } from './_lib.js';
import { enviarDiagnostico } from './_correo.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;

  const esperado = process.env.PRUEBA_TOKEN;
  if (!esperado) {
    return res.status(404).json({ error: 'Prueba desactivada (sin PRUEBA_TOKEN).' });
  }

  const q = req.method === 'POST' ? (req.body ?? {}) : (req.query ?? {});
  const token = String(q.token ?? '');
  const to = String(q.to ?? '').trim();

  if (token !== esperado) return res.status(401).json({ error: 'Token invalido.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    return res.status(400).json({ error: 'Pon un correo valido en ?to=' });
  }

  const r = await enviarDiagnostico({
    para: to,
    asunto: 'Prueba de correo — Print Express',
    html: `<div style="font-family:Arial,sans-serif;padding:20px">
      <h2 style="color:#1A1A1A">✓ Tu correo funciona</h2>
      <p>Si ves este mensaje, Print Express ya puede enviar correos desde tu proveedor.</p>
      <p style="color:#737373;font-size:13px">Remitente: ${process.env.SMTP_FROM || process.env.SMTP_USER || '(sin definir)'}</p>
    </div>`,
  });

  return res.status(r.ok ? 200 : 502).json({
    enviado: r.ok,
    remitente: process.env.SMTP_FROM || process.env.SMTP_USER || null,
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    error: r.error, // el error exacto de SMTP si algo fallo
    nota: r.ok ? 'Revisa la bandeja (y spam) de ' + to
               : 'No salio. El campo "error" dice por que.',
  });
}
