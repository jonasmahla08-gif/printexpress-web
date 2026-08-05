// POST /api/aviso-seguimiento
// Avisa por correo al cliente que su pedido cambio de estado. Lo llama la
// suite de gestion cuando alguien publica un aviso desde Produccion.
//
// SOLO PARA PERSONAL AUTENTICADO. Sin esa comprobacion, cualquiera podria
// disparar correos a los clientes mandando folios al azar. La sesion se
// valida contra Supabase Auth: es la misma con la que el equipo entra a la
// suite, asi que no hay una segunda contrasena que administrar.
//
// El cuerpo NO lleva el texto del correo: solo el pedido y el estado. El
// contenido se arma aqui con los datos reales de la base, para que nadie
// pueda usar este endpoint para mandar mensajes arbitrarios.

import { db, cors, PASOS } from './_lib.js';
import { enviar, plantillaCambioEstado } from './_correo.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });

  try {
    // 1) Sesion del personal
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Falta la sesion.' });

    const supabase = db();
    const { data: auth, error: errAuth } = await supabase.auth.getUser(token);
    if (errAuth || !auth?.user) {
      return res.status(401).json({ error: 'Sesion invalida o vencida.' });
    }

    // 2) Datos minimos
    const pedidoId = String(req.body?.pedidoId ?? '').trim();
    const estado = String(req.body?.estado ?? '').trim();
    const nota = String(req.body?.nota ?? '').trim().slice(0, 500);

    if (!pedidoId) return res.status(400).json({ error: 'Falta el pedido.' });
    if (!PASOS.some(p => p.id === estado)) {
      return res.status(400).json({ error: 'Estado desconocido: ' + estado });
    }

    // 3) El pedido se lee de la base, no del cuerpo del POST
    const { data, error } = await supabase
      .from('pedidos')
      .select('data')
      .eq('id', pedidoId)
      .maybeSingle();

    if (error || !data) return res.status(404).json({ error: 'No encontramos ese pedido.' });

    const pedido = data.data;
    const correo = pedido.contacto?.email;
    if (!correo) {
      // No es un error: los pedidos de mostrador no traen correo.
      return res.status(200).json({ enviado: false, motivo: 'sin-correo' });
    }

    const { asunto, html } = plantillaCambioEstado(pedido, estado, nota);
    const ok = await enviar({ para: correo, asunto, html });

    return res.status(200).json({
      enviado: ok,
      correo: ok ? correo : undefined,
      motivo: ok ? undefined : 'smtp',
    });
  } catch (e) {
    console.error('[aviso-seguimiento]', e);
    return res.status(500).json({ error: 'No pudimos mandar el aviso.' });
  }
}
