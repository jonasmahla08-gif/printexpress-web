// POST /api/checkout
// Crea una sesion de pago de Stripe. Los precios se toman SIEMPRE de la base,
// nunca del navegador. Devuelve la URL a la que hay que redirigir al cliente.

import Stripe from 'stripe';
import { db, preciosReales, limpiaContacto, validaEntrega, costoEnvio, cors } from './_lib.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });

  try {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new Error('Falta STRIPE_SECRET_KEY');
    const stripe = new Stripe(secret);

    const contacto = limpiaContacto(req.body ?? {});
    const { lineas, totales, requiereEntrega } =
      await preciosReales(db(), req.body?.items);

    // Bloquea el cobro si hay producto fisico fuera de la zona de cobertura.
    const entrega = validaEntrega({
      requiereEntrega,
      localidad: req.body?.localidad,
      direccion: req.body?.direccion
    });

    // Envio por zona (0 para pedidos digitales). El monto real lo decide el
    // servidor, nunca el navegador.
    const envio = costoEnvio(requiereEntrega, entrega.localidad);
    const totalConEnvio = totales.total + envio;

    const origen = req.headers.origin || 'https://printexpressweb.vercel.app';

    // Lineas de producto + una linea de envio cuando aplica.
    const line_items = lineas.map(l => ({
      quantity: l.cantidad,
      price_data: {
        currency: 'mxn',
        // Stripe cobra en centavos.
        unit_amount: Math.round(l.precioUnitario * 100),
        product_data: {
          name: l.descripcion.slice(0, 250),
          metadata: { productoId: l.productoId }
        }
      }
    }));
    if (envio > 0) {
      line_items.push({
        quantity: 1,
        price_data: {
          currency: 'mxn',
          unit_amount: Math.round(envio * 100),
          product_data: { name: `Envío a domicilio — ${entrega.localidad}` }
        }
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: contacto.email || undefined,
      line_items,
      success_url: `${origen}/tienda?pago=ok&sesion={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origen}/pago?pago=cancelado`,
      // El webhook usa esto para crear el pedido ya con el pago confirmado.
      metadata: {
        nombre: contacto.nombre,
        telefono: contacto.telefono,
        notas: contacto.notas,
        subtotal: String(totales.subtotal),
        envio: String(envio),
        total: String(totalConEnvio),
        entrega: requiereEntrega ? 'local' : 'digital',
        localidad: entrega.localidad,
        direccion: entrega.direccion,
        lineas: JSON.stringify(
          lineas.map(l => ({
            i: l.productoId, d: l.descripcion, c: l.cantidad, p: l.precioUnitario
          }))
        ).slice(0, 4900) // limite de Stripe por valor de metadata
      }
    });

    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('[checkout]', e);
    return res.status(400).json({ error: e.message || 'No se pudo iniciar el pago.' });
  }
}
