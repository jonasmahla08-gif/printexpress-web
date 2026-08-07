// GET /api/promo-estado
// Cuántos lugares quedan de la promo "3 primeras compras -60%". Se lee del
// servidor (pedidos pagados en la base), no del navegador. Solo informativo:
// quien decide y aplica el descuento es /api/checkout.

import { db, cors, PROMO, promoEstado, promoArranco } from './_lib.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const arranco = promoArranco();
    const { restantes } = arranco ? await promoEstado(db()) : { restantes: PROMO.cupo };
    // Cache corto para no golpear la base en cada carga, pero mantenerlo fresco.
    res.setHeader('Cache-Control', 'public, max-age=30');
    return res.status(200).json({
      restantes,
      cupo: PROMO.cupo,
      pct: PROMO.pct,
      tope: PROMO.tope,
      inicio: PROMO.inicio,
      // Solo "activa" (banner + descuento) si ya arranco y quedan lugares.
      activa: arranco && restantes > 0,
    });
  } catch (e) {
    console.error('[promo-estado]', e);
    return res.status(200).json({ restantes: 0, activa: false });
  }
}
