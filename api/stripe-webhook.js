// POST /api/stripe-webhook
// Stripe avisa aqui cuando un pago se completa. Solo entonces se crea el
// pedido en Supabase, para que la suite de gestion nunca vea pedidos sin pagar.
//
// Se verifica la firma de Stripe: sin eso, cualquiera podria inventar pedidos
// pagados con un simple POST.

import Stripe from 'stripe';
import { db, nuevoId, hoy, sumaFecha } from './_lib.js';
import { enviar, plantillaNotaVenta, plantillaAvisoNegocio } from './_correo.js';

// Stripe firma el cuerpo crudo; si Vercel lo parsea, la firma no coincide.
export const config = { api: { bodyParser: false } };

async function cuerpoCrudo(req) {
  const partes = [];
  for await (const parte of req) partes.push(parte);
  return Buffer.concat(partes);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let evento;

  // STRIPE_WEBHOOK_SECRET admite VARIOS secretos separados por coma: asi, si
  // hay endpoint viejo y nuevo (o test y live) durante una transicion, se
  // acepta el que corresponda sin romper. Se prueba cada uno.
  const secretos = (process.env.STRIPE_WEBHOOK_SECRET || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  const firma = req.headers['stripe-signature'];
  const crudo = await cuerpoCrudo(req);

  if (!secretos.length) {
    console.error('[webhook] falta STRIPE_WEBHOOK_SECRET');
    return res.status(500).send('Falta STRIPE_WEBHOOK_SECRET');
  }

  let ultimoError = '';
  for (const secreto of secretos) {
    try {
      evento = stripe.webhooks.constructEvent(crudo, firma, secreto);
      break;
    } catch (e) { ultimoError = e.message; }
  }
  if (!evento) {
    // Diagnostico: prefijo y longitud del secreto configurado (para comparar
    // con el que muestra Stripe, sin exponerlo entero) y si llego la firma.
    const pistas = secretos.map(s => `${s.slice(0, 11)}…(${s.length})`).join(' | ');
    console.error('[webhook] firma invalida.',
      'secreto(s) en Vercel:', pistas,
      '| header stripe-signature presente:', Boolean(firma),
      '| bytes cuerpo:', crudo?.length,
      '|', ultimoError);
    return res.status(400).send(`Firma invalida: ${ultimoError}`);
  }

  if (evento.type !== 'checkout.session.completed') {
    return res.status(200).json({ recibido: true, ignorado: evento.type });
  }

  const sesion = evento.data.object;

  try {
    const supabase = db();

    // Idempotencia: Stripe reintenta los webhooks. Si el pedido de esta
    // sesion ya existe, no se duplica.
    const { data: previo } = await supabase
      .from('pedidos')
      .select('id')
      .eq('data->>stripeSessionId', sesion.id)
      .maybeSingle();

    if (previo) return res.status(200).json({ recibido: true, duplicado: true });

    const meta = sesion.metadata ?? {};
    let lineas = [];
    try {
      // Las lineas llegan partidas en trozos (lineas0, lineas1, …): se reunen.
      // Compatibilidad: si viniera el campo viejo `lineas`, tambien se usa.
      let json = '';
      for (let k = 0; meta['lineas' + k] != null; k++) json += meta['lineas' + k];
      if (!json) json = meta.lineas || '[]';
      lineas = JSON.parse(json).map(l => ({
        id: nuevoId(),
        descripcion: l.d,
        cantidad: l.c,
        precioUnitario: l.p
      }));
    } catch { /* si falla, el pedido se crea igual con el total de Stripe */ }

    // El total real es el que Stripe efectivamente cobro (ya con descuento y envio).
    const total = (sesion.amount_total ?? 0) / 100;
    const envio = Number(meta.envio) || 0;
    const descuento = Number(meta.descuento) || 0;
    const esPromo = meta.promo === 'primeras3' && descuento > 0;
    // Subtotal de producto SIN descuento (viene en metadata desde el checkout).
    const subtotal = Number(meta.subtotal) || Math.max(0, total - envio + descuento);

    const { data: folio, error: errFolio } =
      await supabase.rpc('siguiente_folio', { p_prefijo: 'PED' });
    if (errFolio) throw new Error('No se pudo generar folio: ' + errFolio.message);

    const nombre = meta.nombre || sesion.customer_details?.name || 'Cliente web';
    const email = sesion.customer_details?.email || '';

    const pedido = {
      id: nuevoId(),
      folio,
      titulo: `Pedido web ${folio}`,
      clienteId: null,
      clienteNombre: nombre,
      fase: 'preimpresion',
      prioridad: 'normal',
      fechaEntrega: sumaFecha(5),
      notas: [
        'PAGADO EN LINEA (Stripe)',
        `Contacto: ${email || 's/correo'} · ${meta.telefono || 's/telefono'}`,
        meta.entrega === 'digital'
          ? 'ENTREGA: digital (por correo, sin envio fisico)'
          : `ENTREGA A DOMICILIO — ${meta.localidad || 's/localidad'}\n${meta.direccion || 's/direccion'}`,
        envio > 0 ? `Envio cobrado: $${envio}` : null,
        esPromo ? `PROMO 3 PRIMERAS -60%: -$${descuento}` : null,
        meta.notas ? `Nota del cliente: ${meta.notas}` : null
      ].filter(Boolean).join('\n'),
      creadoEn: new Date().toISOString(),
      // Detalle extra: la suite lo ignora, pero queda el respaldo del cobro.
      origen: 'tienda-web',
      pagado: true,
      // Marca de la promo (para contar el cupo de 3 en la base).
      promoPrimeras3: esPromo,
      stripeSessionId: sesion.id,
      stripePaymentIntent: sesion.payment_intent ?? null,
      contacto: { nombre, email, telefono: meta.telefono || '' },
      entrega: {
        tipo: meta.entrega === 'digital' ? 'digital' : 'local',
        localidad: meta.localidad || '',
        direccion: meta.direccion || ''
      },
      lineas,
      totales: {
        subtotal, descuento, baseGravable: Math.max(0, subtotal - descuento),
        impuesto: 0, envio, total
      },
      fecha: hoy()
    };

    const { error } = await supabase.from('pedidos').insert({ id: pedido.id, data: pedido });
    if (error) throw new Error('No se pudo guardar el pedido: ' + error.message);

    console.log('[webhook] pedido creado', folio);

    /* Correos. Van DESPUES de guardar y en su propio try: si el correo falla,
       el pedido ya esta cobrado y guardado, y no queremos que Stripe reintente
       (crearia ruido) por un problema de SMTP. `enviar()` ya traga sus errores;
       este try es la red por si falla armar la plantilla. */
    try {
      const paraPlantilla = { ...pedido, notasCliente: meta.notas || '' };

      if (email) {
        const { asunto, html } = plantillaNotaVenta(paraPlantilla);
        await enviar({ para: email, asunto, html });
      } else {
        console.warn('[webhook] pedido sin correo, no se envio nota:', folio);
      }

      // CORREO_NEGOCIO admite VARIOS destinatarios separados por coma
      // (ej. "ventas@printexpressweb.com, atencion...@gmail.com"): el aviso
      // de venta nueva llega a todos. Se limpian espacios y vacios.
      const correoNegocio = (process.env.CORREO_NEGOCIO || '')
        .split(',').map(s => s.trim()).filter(Boolean).join(', ');
      if (correoNegocio) {
        const { asunto, html } = plantillaAvisoNegocio(paraPlantilla);
        // responderA: contestar el aviso escribe directo al cliente.
        await enviar({ para: correoNegocio, asunto, html, responderA: email || undefined });
      }
    } catch (e) {
      console.error('[webhook] error al preparar los correos:', e.message);
    }

    return res.status(200).json({ recibido: true, folio });
  } catch (e) {
    console.error('[webhook]', e);
    // 500 hace que Stripe reintente, para no perder un pedido ya pagado.
    return res.status(500).json({ error: e.message });
  }
}
