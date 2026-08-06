// POST /api/cotizacion
// Recibe una solicitud de cotizacion del sitio publico y la deja en la tabla
// `cotizaciones` con estado "borrador", con el mismo formato que genera la
// suite de gestion, para que aparezca en el panel lista para revisar.

import { db, nuevoId, hoy, redondea, limpiaContacto, cors } from './_lib.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });

  try {
    const body = req.body ?? {};
    const contacto = limpiaContacto(body);
    const supabase = db();

    // El papel debe coincidir con la lista de la suite o el selector sale vacio.
    const PAPELES_OK = ['Couche 150g','Couche 300g','Bond 90g','Opalina',
      'Cartulina sulfatada','Adhesivo / Vinil','Lona banner','Sublimacion','Otro'];
    const tipoPapel = PAPELES_OK.includes(String(body.tipoPapel)) ? body.tipoPapel : 'Otro';
    const descripcion = String(body.descripcion ?? '').trim().slice(0, 1500);

    // Las lineas son opcionales: el cliente puede pedir cotizacion desde un
    // producto concreto (con id) o escribir libremente lo que necesita.
    const pedidas = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
    let lineas = [];

    if (pedidas.length) {
      const ids = [...new Set(pedidas.map(i => String(i.id)).filter(Boolean))];
      let porId = new Map();

      if (ids.length) {
        const { data: productos, error } = await supabase
          .from('catalogo_publico')
          .select('id,nombre,precio,unidad')
          .in('id', ids);
        if (error) throw new Error('No se pudo leer el catalogo.');
        porId = new Map(productos.map(p => [p.id, p]));
      }

      lineas = pedidas.map(i => {
        const p = porId.get(String(i.id));
        const cantidad = Math.min(Math.max(Math.floor(Number(i.cantidad) || 1), 1), 9999);
        return {
          id: nuevoId(),
          descripcion: p ? p.nombre : String(i.descripcion ?? 'Solicitud personalizada').slice(0, 200),
          cantidad,
          // Precio de referencia del catalogo; queda en 0 si es a cotizar.
          precioUnitario: p ? Number(p.precio) : 0
        };
      });
    }

    if (!lineas.length) {
      lineas = [{
        id: nuevoId(),
        descripcion: String(body.asunto || 'Solicitud desde el sitio web').slice(0, 200),
        cantidad: 1,
        precioUnitario: 0
      }];
    }

    const subtotal = redondea(
      lineas.reduce((s, l) => s + l.cantidad * l.precioUnitario, 0)
    );

    const { data: folio, error: errFolio } =
      await supabase.rpc('siguiente_folio', { p_prefijo: 'COT' });
    if (errFolio) throw new Error('No se pudo generar folio: ' + errFolio.message);

    const id = nuevoId();
    const cotizacion = {
      id,
      folio,
      fecha: hoy(),
      estado: 'borrador',
      clienteId: null,
      clienteNombre: contacto.nombre,
      lineas,
      totales: {
        subtotal, descuento: 0, baseGravable: subtotal, impuesto: 0, total: subtotal
      },
      descuentoPct: 0,
      tasaImpuesto: 0,
      metodoPago: 'Por definir',
      notas: [
        'SOLICITUD DESDE EL SITIO WEB',
        `Contacto: ${contacto.email || 's/correo'} · ${contacto.telefono || 's/telefono'}`,
        descripcion ? `Descripcion: ${descripcion}` : null,
        tipoPapel !== 'Otro' ? `Papel/material: ${tipoPapel}` : null,
        contacto.notas ? `Detalles: ${contacto.notas}` : null
      ].filter(Boolean).join('\n'),
      // Presentacion del proyecto: los valores deben salir de las listas que
      // usa la suite (TIPOS_PAPEL, ACABADOS, MEDIDAS_COMUNES en
      // src/features/cotizaciones/types.ts). Un valor fuera de esas listas
      // deja el selector vacio al abrir la cotizacion en el panel.
      presentacion: {
        titulo: String(body.asunto || 'Solicitud web').slice(0, 120),
        contenido: contacto.notas || '',
        descripcion,
        // El cliente escribe la medida en texto libre; si la deja vacia se
        // marca como "Personalizado", que si existe en la lista.
        medidas: String(body.medidas ?? '').trim().slice(0, 120) || 'Personalizado',
        tipoPapel,
        acabado: 'Sin acabado',
        tiempoEntrega: '',
        vigenciaDias: 10
      },
      origen: 'sitio-web',
      contacto,
      creadaEn: new Date().toISOString()
    };

    const { error } = await supabase.from('cotizaciones').insert({ id, data: cotizacion });
    if (error) throw new Error('No se pudo guardar la cotizacion: ' + error.message);

    return res.status(200).json({ ok: true, folio });
  } catch (e) {
    console.error('[cotizacion]', e);
    return res.status(400).json({ error: e.message || 'No se pudo enviar la solicitud.' });
  }
}
