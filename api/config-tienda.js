// GET /api/config-tienda
// Config pública que la tienda necesita para mostrar (zonas de envío y sus
// precios). Se administra desde la suite; aquí solo se lee. El cobro real lo
// hace /api/checkout con estos mismos datos, así que siempre coinciden.

import { db, cors, zonasEnvio } from './_lib.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const zonas = await zonasEnvio(db());
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(200).json({ zonas });
  } catch (e) {
    console.error('[config-tienda]', e);
    return res.status(200).json({ zonas: [] });
  }
}
