// Utilidades compartidas por las funciones serverless.
// Nada de este archivo se envia al navegador: aqui viven las claves secretas.

import { createClient } from '@supabase/supabase-js';

// service_role ignora RLS a proposito: estas funciones son el unico camino
// por el que el publico puede escribir en la base.
export function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

// Ids con el mismo formato que usa la suite de gestion (base36 corto).
export const nuevoId = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);

export const redondea = n => Math.round((n + Number.EPSILON) * 100) / 100;

/* ============================================================
   ZONA DE ENTREGA
   Fuente de la verdad. `tienda.js` tiene una copia solo para
   mostrar/ocultar el boton; lo que decide es este archivo.
   Para agregar o quitar localidades, edita SOLO esta lista.
   ============================================================ */
export const ZONAS_ENTREGA = [
  'Cancún',
  'Puerto Morelos',
  'Leona Vicario',
  'Alfredo V. Bonfil'
];

// Los productos de estas categorias se entregan por correo/archivo:
// no requieren envio fisico, asi que se venden a todo Mexico.
const CATEGORIAS_DIGITALES = ['Diseno grafico', 'Invitaciones digitales'];

export const esDigital = categoria => CATEGORIAS_DIGITALES.includes(categoria);

const normaliza = s =>
  String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quita acentos
    .trim().toLowerCase();

/* ============================================================
   TARIFAS DE ENVÍO
   Ahora se administran desde la SUITE (tabla `config`, fila 'envio').
   Estos valores son solo el RESPALDO por si la base no responde:
   asi el cobro nunca se rompe. La suite es la fuente de la verdad.
   ============================================================ */
export const ZONAS_FALLBACK = [
  { nombre: 'Leona Vicario',     precio: 20 },
  { nombre: 'Alfredo V. Bonfil', precio: 30 },
  { nombre: 'Cancún',            precio: 60 },
  { nombre: 'Puerto Morelos',    precio: 70 },
];

// Lee las zonas de envío de la base; si falla, usa el respaldo (nunca rompe).
export async function zonasEnvio(supabase) {
  try {
    const { data } = await supabase.from('config').select('data').eq('id', 'envio').maybeSingle();
    const z = data?.data?.zonas;
    if (Array.isArray(z) && z.length) {
      return z.filter(x => x && x.nombre).map(x => ({ nombre: String(x.nombre), precio: Number(x.precio) || 0 }));
    }
  } catch (e) { console.error('[zonasEnvio]', e.message); }
  return ZONAS_FALLBACK;
}

// ¿La localidad está en la lista de zonas dada?
export const zonaPermitida = (localidad, zonas = ZONAS_FALLBACK) =>
  zonas.some(z => normaliza(z.nombre) === normaliza(localidad));

// Costo de envío de una localidad. 0 si no requiere entrega física.
export function costoEnvio(requiereEntrega, localidad, zonas = ZONAS_FALLBACK) {
  if (!requiereEntrega) return 0;
  const z = zonas.find(x => normaliza(x.nombre) === normaliza(localidad));
  return z ? Number(z.precio) : 0;
}

/* ============================================================
   PASOS DEL SEGUIMIENTO
   Lo que el cliente ve, en orden. Fuente de la verdad: la usan
   /api/estado-pedido (la consulta) y los correos de aviso.
   DEBE COINCIDIR con PASOS_CLIENTE en la suite de gestion
   (printexpresspe/src/features/produccion/types.ts).
   ============================================================ */
export const PASOS = [
  { id: 'pago',          label: 'Pago recibido' },
  { id: 'recibido',      label: 'Pedido recibido' },
  { id: 'informacion',   label: 'Afinando detalles contigo' },
  { id: 'produccion',    label: 'En produccion' },
  { id: 'enviado',       label: 'Enviado' },
  { id: 'entregado',     label: 'Entregado' },
];

export const etiquetaPaso = id =>
  PASOS.find(p => p.id === id)?.label ?? id;

/* ============================================================
   PROMO "3 PRIMERAS COMPRAS -60%"
   Cupo, porcentaje y tope. El conteo y el descuento se hacen en el
   servidor (nunca en el navegador): asi nadie puede forzar el 60%.
   ============================================================ */
export const PROMO = {
  cupo: 3,
  pct: 0.6,
  tope: 500,
  // La promo arranca sola en esta fecha (lunes 10 ago 2026, 3:50 PM Cancún).
  // Antes de esta hora no se aplica el descuento ni se muestra el banner.
  // Para lanzarla ya, pon una fecha pasada; para pausarla, una futura.
  inicio: '2026-08-10T20:50:00.000Z',
};

// ¿La promo ya arranco (por fecha)?
export const promoArranco = () => Date.now() >= Date.parse(PROMO.inicio);

// Telefonos que YA usaron la promo (pedidos pagados) y lugares restantes.
export async function promoEstado(supabase) {
  const { data, error } = await supabase
    .from('pedidos')
    .select('data')
    .eq('data->>promoPrimeras3', 'true')
    .eq('data->>pagado', 'true');
  if (error) return { telefonos: new Set(), restantes: PROMO.cupo };
  const telefonos = new Set(
    (data || [])
      .map(r => String(r.data?.contacto?.telefono || '').replace(/\D/g, ''))
      .filter(Boolean),
  );
  return { telefonos, restantes: Math.max(0, PROMO.cupo - telefonos.size) };
}

// Descuento de la promo para un subtotal de PRODUCTOS (con tope). No incluye envio.
export const descuentoPromo = subtotal => Math.min(Math.round(Number(subtotal) * PROMO.pct), PROMO.tope);

export const hoy = () => new Date().toISOString().slice(0, 10);

export function sumaFecha(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Toma el carrito que manda el navegador ([{id, cantidad}]) y lo reconstruye
 * con los precios REALES de la base. Nunca se confia en el precio del cliente:
 * de lo contrario cualquiera podria editarlo y pagar $1 por un pedido de $10,000.
 */
export async function preciosReales(supabase, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('El carrito esta vacio.');
  }
  if (items.length > 50) throw new Error('Demasiadas lineas en el carrito.');

  const ids = [...new Set(items.map(i => String(i.id)))];
  const { data: productos, error } = await supabase
    .from('catalogo_publico')
    .select('id,nombre,categoria,unidad,precio,solo_cotizacion,complemento_de,grupo_complemento,papeles,caras')
    .in('id', ids);

  if (error) throw new Error('No se pudo leer el catalogo: ' + error.message);

  const porId = new Map(productos.map(p => [p.id, p]));
  const lineas = [];

  for (const item of items) {
    const p = porId.get(String(item.id));
    // Producto inexistente, inactivo o de precio variable (m2): se rechaza.
    if (!p) throw new Error('Producto no disponible: ' + item.id);
    if (p.unidad === 'm2') {
      throw new Error(`"${p.nombre}" se vende por metro cuadrado y requiere cotizacion.`);
    }
    // No se vende suelto (ej. instalacion de lona: va junto con la lona, que
    // tambien se cotiza).
    if (p.solo_cotizacion) {
      throw new Error(`"${p.nombre}" solo se contrata por cotizacion.`);
    }

    const cantidad = Math.floor(Number(item.cantidad));
    if (!Number.isFinite(cantidad) || cantidad < 1 || cantidad > 999) {
      throw new Error('Cantidad invalida para ' + p.nombre);
    }

    /* Papel: si el producto ofrece papeles, el precio lo decide el papel
       elegido (el mas barato por defecto). El precio SIEMPRE sale de la base;
       el navegador solo manda el id del papel, nunca su precio. */
    const papeles = Array.isArray(p.papeles) ? p.papeles : [];
    let precioUnitario = Number(p.precio);
    let sufijoPapel = '';
    if (papeles.length) {
      const pedido = String(item.papel ?? '');
      const elegido = papeles.find(x => x.id === pedido)
        // sin eleccion valida: el mas barato
        ?? [...papeles].sort((a, b) => Number(a.precio) - Number(b.precio))[0];
      precioUnitario = Number(elegido.precio);
      sufijoPapel = ` — ${elegido.label}`;
    }

    // Caras: una sola cara cuesta menos (multiplicador). Por defecto, doble.
    const caras = Array.isArray(p.caras) ? p.caras : [];
    if (caras.length) {
      const pedido = String(item.cara ?? '');
      const cara = caras.find(x => x.id === pedido)
        ?? caras.find(x => Number(x.mult) === 1) ?? caras[0];
      precioUnitario = redondea(precioUnitario * Number(cara.mult));
      sufijoPapel += ` · ${cara.label}`;
    }

    lineas.push({
      id: nuevoId(),
      productoId: p.id,
      descripcion: p.nombre + sufijoPapel,
      categoria: p.categoria,
      unidad: p.unidad,
      esFisico: !esDigital(p.categoria),
      cantidad,
      precioUnitario,
      importe: redondea(cantidad * precioUnitario)
    });
  }

  /* Complementos: hay productos que solo tienen sentido acompanando a otro
     (el pase suelto es para una invitacion). Se exige que el mismo pedido
     lleve al menos un producto del grupo que lo habilita. La comprobacion
     vive aqui y no solo en el navegador: el boton deshabilitado es comodidad,
     cualquiera puede mandar un POST directo. */
  const gruposEnPedido = new Set(
    items.map(i => porId.get(String(i.id))?.grupo_complemento).filter(Boolean)
  );
  for (const item of items) {
    const p = porId.get(String(item.id));
    const necesita = p?.complemento_de;
    if (necesita && !gruposEnPedido.has(necesita)) {
      throw new Error(
        `"${p.nombre}" es un complemento: agregalo junto con una ${necesita.replace(/es$/, '')}.`
      );
    }
  }

  const subtotal = redondea(lineas.reduce((s, l) => s + l.importe, 0));
  return {
    lineas,
    // Si hay al menos un producto fisico, el pedido requiere entrega local.
    requiereEntrega: lineas.some(l => l.esFisico),
    totales: {
      subtotal,
      descuento: 0,
      baseGravable: subtotal,
      impuesto: 0,
      total: subtotal
    }
  };
}

/**
 * Los productos fisicos solo se entregan en la zona de cobertura.
 * Esta validacion vive en el servidor a proposito: el bloqueo del boton en
 * el navegador es solo comodidad, cualquiera puede saltarselo con un POST.
 */
export function validaEntrega({ requiereEntrega, localidad, direccion, zonas = ZONAS_FALLBACK }) {
  if (!requiereEntrega) return { localidad: '', direccion: '' };

  if (!zonaPermitida(localidad, zonas)) {
    throw new Error(
      'Por ahora solo entregamos productos físicos en ' +
      zonas.map(z => z.nombre).join(', ') + '. ' +
      'Los productos digitales sí los enviamos a todo México.'
    );
  }
  const dir = String(direccion ?? '').trim().slice(0, 300);
  if (dir.length < 8) throw new Error('Escribe la dirección de entrega.');

  return { localidad: String(localidad).trim(), direccion: dir };
}

// Validacion minima de los datos de contacto que captura el formulario.
export function limpiaContacto(body) {
  const txt = (v, max) => String(v ?? '').trim().slice(0, max);
  const nombre = txt(body.nombre, 120);
  const email = txt(body.email, 160);
  const telefono = txt(body.telefono, 40);
  const notas = txt(body.notas, 1500);

  if (nombre.length < 2) throw new Error('Ingresa tu nombre.');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('El correo no es valido.');
  }
  // El telefono es obligatorio: la produccion se coordina por WhatsApp.
  const digitos = telefono.replace(/\D/g, '');
  if (digitos.length < 10) {
    throw new Error('Escribe un telefono de 10 digitos para contactarte.');
  }
  return { nombre, email, telefono, notas };
}

export function cors(req, res) {
  const permitidos = [
    // Dominio propio (principal) y su www.
    'https://printexpressweb.com',
    'https://www.printexpressweb.com',
    // Se mantiene el .vercel.app: sigue sirviendo durante la transicion.
    'https://printexpressweb.vercel.app',
    'https://jonasmahla08-gif.github.io',
    // La suite de gestion llama a /api/aviso-seguimiento desde su dominio.
    'https://printexpresspe.vercel.app',
    'http://localhost:8000',
    'http://localhost:5173'
  ];
  const origin = req.headers.origin;
  if (permitidos.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  // Authorization: la suite manda la sesion del personal en esa cabecera.
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  return false;
}
