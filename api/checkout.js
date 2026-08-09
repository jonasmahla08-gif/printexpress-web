// POST /api/checkout
// Crea una sesion de pago de Stripe. Los precios se toman SIEMPRE de la base,
// nunca del navegador. Devuelve la URL a la que hay que redirigir al cliente.

import Stripe from 'stripe';
import { db, preciosReales, limpiaContacto, validaEntrega, costoEnvio, zonasEnvio,
         promoEstado, descuentoPromo, promoArranco, cors } from './_lib.js';

// Serializa las lineas y las parte en trozos <=480 chars (limite Stripe: 500
// por valor). Descripcion recortada para no inflar. El webhook las reune.
function lineasMetadata(lineas) {
  const json = JSON.stringify(
    lineas.map(l => ({
      i: l.productoId,
      d: String(l.descripcion || '').slice(0, 70),
      c: l.cantidad,
      p: l.precioUnitario
    }))
  );
  const out = {};
  for (let i = 0, k = 0; i < json.length; i += 480, k++) {
    out['lineas' + k] = json.slice(i, i + 480);
  }
  return out;
}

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

    // Zonas de envio: se administran en la suite (tabla config). Con respaldo.
    const zonas = await zonasEnvio(db());

    // Bloquea el cobro si hay producto fisico fuera de la zona de cobertura.
    const entrega = validaEntrega({
      requiereEntrega,
      localidad: req.body?.localidad,
      direccion: req.body?.direccion,
      zonas
    });

    // Envio por zona (0 para pedidos digitales). El monto real lo decide el
    // servidor, nunca el navegador.
    const envio = costoEnvio(requiereEntrega, entrega.localidad, zonas);

    /* Promo "3 primeras compras -60%": solo productos, con tope, 1 por
       telefono. Se decide en el servidor con los pedidos PAGADOS de la base;
       el navegador no puede forzarla. */
    const tel = String(contacto.telefono).replace(/\D/g, '');
    const promo = await promoEstado(db());
    const aplicaPromo = promoArranco() && promo.restantes > 0 && !promo.telefonos.has(tel);
    const descuento = aplicaPromo ? descuentoPromo(totales.subtotal) : 0;
    const totalConEnvio = Math.max(0, totales.total - descuento) + envio;

    const origen = req.headers.origin || 'https://printexpressweb.com';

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

    // Cupon del descuento (monto fijo = 60% topado). Stripe lo resta del total.
    const discounts = [];
    if (descuento > 0) {
      const coupon = await stripe.coupons.create({
        amount_off: Math.round(descuento * 100),
        currency: 'mxn',
        duration: 'once',
        name: 'Promo 3 primeras -60%'
      });
      discounts.push({ coupon: coupon.id });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: contacto.email || undefined,
      line_items,
      discounts,
      success_url: `${origen}/tienda?pago=ok&sesion={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origen}/pago?pago=cancelado`,
      // El webhook usa esto para crear el pedido ya con el pago confirmado.
      metadata: {
        nombre: contacto.nombre,
        telefono: contacto.telefono,
        // Stripe limita cada valor de metadata a 500 caracteres.
        notas: String(contacto.notas || '').slice(0, 480),
        subtotal: String(totales.subtotal),
        envio: String(envio),
        descuento: String(descuento),
        promo: descuento > 0 ? 'primeras3' : '',
        total: String(totalConEnvio),
        entrega: requiereEntrega ? 'local' : 'digital',
        localidad: entrega.localidad,
        direccion: entrega.direccion,
        // Las lineas pueden pasar los 500 caracteres con un carrito grande, asi
        // que se parten en trozos (lineas0, lineas1, …) que el webhook reune.
        ...lineasMetadata(lineas)
      }
    });

    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('[checkout]', e);
    return res.status(400).json({ error: e.message || 'No se pudo iniciar el pago.' });
  }
}
