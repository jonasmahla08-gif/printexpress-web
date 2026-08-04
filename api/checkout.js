// POST /api/checkout
// Crea una sesion de pago de Stripe. Los precios se toman SIEMPRE de la base,
// nunca del navegador. Devuelve la URL a la que hay que redirigir al cliente.

import Stripe from 'stripe';
import { db, preciosReales, limpiaContacto, cors } from './_lib.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });

  try {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new Error('Falta STRIPE_SECRET_KEY');
    const stripe = new Stripe(secret);

    const contacto = limpiaContacto(req.body ?? {});
    const { lineas, totales } = await preciosReales(db(), req.body?.items);

    const origen = req.headers.origin || 'https://printexpressweb.vercel.app';

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: contacto.email || undefined,
      line_items: lineas.map(l => ({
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
      })),
      success_url: `${origen}/?pago=ok&sesion={CHECKOUT_SESSION_ID}#tienda`,
      cancel_url: `${origen}/?pago=cancelado#tienda`,
      // El webhook usa esto para crear el pedido ya con el pago confirmado.
      metadata: {
        nombre: contacto.nombre,
        telefono: contacto.telefono,
        notas: contacto.notas,
        total: String(totales.total),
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
