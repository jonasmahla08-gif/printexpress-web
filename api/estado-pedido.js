// POST /api/estado-pedido
// Consulta publica del seguimiento de un pedido. Identifica al cliente con
// folio + los ultimos 4 digitos de su telefono, para que nadie vea pedidos
// ajenos recorriendo folios (que son secuenciales y adivinables).
//
// Devuelve SOLO lo necesario para el seguimiento. Nunca la direccion
// completa, el correo ni el telefono: esos datos no salen de la suite.

import { db, cors } from './_lib.js';

// Etiquetas visibles de cada estado del cliente, en orden.
const PASOS = [
  { id: 'pago',          label: 'Pago recibido' },
  { id: 'recibido',      label: 'Pedido recibido' },
  { id: 'informacion',   label: 'Afinando detalles contigo' },
  { id: 'produccion',    label: 'En produccion' },
  { id: 'enviado',       label: 'Enviado' },
  { id: 'entregado',     label: 'Entregado' },
];

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });

  try {
    const folio = String(req.body?.folio ?? '').trim().toUpperCase();
    const tel4 = String(req.body?.tel4 ?? '').replace(/\D/g, '');

    if (!folio) return res.status(400).json({ error: 'Escribe el folio de tu pedido.' });
    if (tel4.length !== 4) {
      return res.status(400).json({ error: 'Escribe los ultimos 4 digitos de tu telefono.' });
    }

    const { data, error } = await db()
      .from('pedidos')
      .select('data')
      .eq('data->>folio', folio)
      .maybeSingle();

    // Misma respuesta para "no existe" y "telefono no coincide": asi no se
    // puede averiguar si un folio existe probando telefonos.
    const noEncontrado = () =>
      res.status(404).json({ error: 'No encontramos un pedido con esos datos. Revisa el folio y el telefono.' });

    if (error || !data) return noEncontrado();

    const p = data.data;
    const telReal = (p.contacto?.telefono ?? '').replace(/\D/g, '');
    if (telReal.slice(-4) !== tel4) return noEncontrado();

    // Historial de seguimiento (lo escribe la suite). Si aun no hay, se
    // arranca con el pago para que el cliente vea algo desde el minuto uno.
    const historial = Array.isArray(p.seguimiento) && p.seguimiento.length
      ? p.seguimiento
      : [{ estado: 'pago', fecha: p.creadoEn, nota: '' }];

    const actual = historial[historial.length - 1];
    const indice = PASOS.findIndex((x) => x.id === actual.estado);

    return res.status(200).json({
      folio: p.folio,
      cliente: (p.clienteNombre || '').split(' ')[0], // solo el nombre de pila
      total: p.totales?.total ?? null,
      pasos: PASOS,
      pasoActual: indice,
      historial: historial.map((h) => ({
        estado: h.estado,
        label: PASOS.find((x) => x.id === h.estado)?.label ?? h.estado,
        fecha: h.fecha,
        nota: h.nota || '',
      })),
      // El comprobante de entrega solo se manda cuando ya se entrego.
      entrega: actual.estado === 'entregado'
        ? { recibio: p.entregaComprobante?.recibio ?? '', fecha: actual.fecha }
        : null,
    });
  } catch (e) {
    console.error('[estado-pedido]', e);
    return res.status(500).json({ error: 'No pudimos consultar tu pedido ahora mismo.' });
  }
}
