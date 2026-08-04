/* ==============================================
   PRINT EXPRESS — Base compartida por tienda y pago
   Expone todo en window.PE
   ============================================== */
window.PE = (() => {
  // Clave publicable: solo permite LEER productos activos (politica RLS).
  const SUPABASE_URL = 'https://xbtrzvjmytwtrkipusxu.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_3z3yvZJHNF5hzDIcOiRijA_LQwfebSN';
  const CARRITO_KEY = 'pe_carrito';

  // Copia de la lista que vive en api/_lib.js (ahi esta la fuente de la verdad).
  // Esto solo decide que se muestra; quien autoriza el cobro es el servidor.
  const ZONAS_ENTREGA = ['Cancún', 'Puerto Morelos', 'Leona Vicario', 'Alfredo V. Bonfil'];
  const CATEGORIAS_DIGITALES = ['Diseno grafico', 'Invitaciones digitales'];

  const UNIDADES = { pieza: 'pieza', ciento: 'ciento', servicio: 'servicio', m2: 'm²' };

  const esDigital   = p => CATEGORIAS_DIGITALES.includes(p.categoria);
  const esCotizable = p => p.unidad === 'm2';   // requiere medidas

  const money = n => '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 0 });

  const leerCarrito = () => {
    try { return JSON.parse(localStorage.getItem(CARRITO_KEY)) || {}; }
    catch { return {}; }
  };
  const guardarCarrito = c => localStorage.setItem(CARRITO_KEY, JSON.stringify(c));
  const vaciarCarrito  = () => localStorage.removeItem(CARRITO_KEY);

  const piezasEn = c => Object.values(c).reduce((s, n) => s + n, 0);

  async function cargarCatalogo() {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/catalogo_publico?select=*&order=categoria,nombre`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    );
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  // Cruza el carrito guardado con el catalogo real.
  function detallarCarrito(catalogo) {
    const c = leerCarrito();
    const lineas = [];
    let total = 0;
    for (const id of Object.keys(c)) {
      const p = catalogo.find(x => x.id === id);
      if (!p) continue;                 // producto dado de baja: se ignora
      const importe = Number(p.precio) * c[id];
      total += importe;
      lineas.push({ ...p, cantidad: c[id], importe });
    }
    return {
      lineas,
      total,
      piezas: lineas.reduce((s, l) => s + l.cantidad, 0),
      requiereEntrega: lineas.some(l => !esDigital(l))
    };
  }

  const $ = id => document.getElementById(id);

  return {
    SUPABASE_URL, SUPABASE_KEY, ZONAS_ENTREGA, UNIDADES,
    esDigital, esCotizable, money,
    leerCarrito, guardarCarrito, vaciarCarrito, piezasEn,
    cargarCatalogo, detallarCarrito, $
  };
})();
