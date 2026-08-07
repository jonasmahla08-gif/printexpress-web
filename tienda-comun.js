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

  // Copia de TARIFAS_ENVIO de api/_lib.js — SOLO para mostrar el costo en pago.
  // Si cambias un monto, cambialo tambien alla (ahi se cobra de verdad).
  const TARIFAS_ENVIO = {
    'Leona Vicario': 20,
    'Alfredo V. Bonfil': 30,
    'Cancún': 60,
    'Puerto Morelos': 70
  };
  const costoEnvio = localidad =>
    localidad && TARIFAS_ENVIO[localidad] != null ? TARIFAS_ENVIO[localidad] : 0;

  const UNIDADES = { pieza: 'pieza', ciento: 'ciento', servicio: 'servicio', m2: 'm²' };

  const esDigital = p => CATEGORIAS_DIGITALES.includes(p.categoria);

  // Se cotiza cuando el precio depende de las medidas (m2) o cuando el
  // producto no se vende suelto (instalacion: va junto con la lona, que
  // tambien se cotiza). La fuente de la verdad es api/_lib.js.
  const esCotizable = p => p.unidad === 'm2' || p.solo_cotizacion === true;

  /* ---------- Complementos ----------
     Hay productos que solo tienen sentido acompanando a otro: el pase suelto
     es para una invitacion. Solo se pueden agregar si el carrito ya lleva un
     producto del grupo que los habilita. Esto es comodidad visual: quien
     realmente decide es el servidor. */
  const esComplemento = p => Boolean(p.complemento_de);

  // Grupos que el carrito ya cubre (ej. {'invitaciones'}).
  function gruposEnCarrito(catalogo) {
    const c = leerCarrito();
    const grupos = new Set();
    for (const clave of Object.keys(c)) {
      // La clave puede ser compuesta ("id::papel::cara"): hay que sacar el id.
      const { id } = parseClave(clave);
      const p = catalogo.find(x => x.id === id);
      if (p && p.grupo_complemento) grupos.add(p.grupo_complemento);
    }
    return grupos;
  }

  // ¿Se puede agregar este complemento ahora mismo?
  const complementoDisponible = (p, catalogo) =>
    !esComplemento(p) || gruposEnCarrito(catalogo).has(p.complemento_de);

  // Texto para el cliente cuando todavia no puede agregarlo.
  const textoComplemento = p =>
    `Se agrega junto con una ${String(p.complemento_de || '').replace(/es$/, '')}: ` +
    `primero elige la tuya.`;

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

  /* ---------- Opciones: papel y caras ----------
     Un producto puede ofrecer papeles [{id,label,precio}] y/o caras
     [{id,label,mult}]. El papel fija el precio base; la cara lo multiplica
     (doble = ×1, una sola = ×0.55). La clave del carrito lleva ambos, para
     que combinaciones distintas sean lineas distintas:
     "<id>", "<id>::<papel>", "<id>::<papel>::<cara>" o "<id>::::<cara>". */
  const tienePapeles = p => Array.isArray(p?.papeles) && p.papeles.length > 0;
  const papelMasBarato = p =>
    tienePapeles(p) ? [...p.papeles].sort((a, b) => Number(a.precio) - Number(b.precio))[0] : null;
  const papelDe = (p, papelId) =>
    tienePapeles(p) ? (p.papeles.find(x => x.id === papelId) || papelMasBarato(p)) : null;

  const tieneCaras = p => Array.isArray(p?.caras) && p.caras.length > 0;
  // Cara por defecto: la de multiplicador 1 (doble), o la primera.
  const caraDefault = p =>
    tieneCaras(p) ? (p.caras.find(c => Number(c.mult) === 1) || p.caras[0]) : null;
  const caraDe = (p, caraId) =>
    tieneCaras(p) ? (p.caras.find(c => c.id === caraId) || caraDefault(p)) : null;

  // Precio base segun papel, y precio final aplicando la cara.
  const precioBase = (p, papelId) => tienePapeles(p) ? Number(papelDe(p, papelId).precio) : Number(p.precio);
  const precioFinal = (p, papelId, caraId) => {
    let precio = precioBase(p, papelId);
    if (tieneCaras(p)) precio = Math.round(precio * Number(caraDe(p, caraId).mult));
    return precio;
  };
  // "Desde": papel mas barato con la cara por defecto (doble).
  const precioDesde = p => precioFinal(p, papelMasBarato(p)?.id, caraDefault(p)?.id);

  const claveCarrito = (id, papelId, caraId) =>
    [id, papelId || '', caraId || ''].join('::').replace(/(::)+$/, '');
  const parseClave = clave => {
    const parts = String(clave).split('::');
    return { id: parts[0], papel: parts[1] || '', cara: parts[2] || '' };
  };

  // Cruza el carrito guardado con el catalogo real.
  function detallarCarrito(catalogo) {
    const c = leerCarrito();
    const lineas = [];
    let total = 0;
    for (const clave of Object.keys(c)) {
      const { id, papel, cara } = parseClave(clave);
      const p = catalogo.find(x => x.id === id);
      if (!p) continue;                 // producto dado de baja: se ignora

      let precio = Number(p.precio);
      let papelLabel = '', papelId = '', caraLabel = '', caraId = '';
      if (tienePapeles(p)) {
        const e = papelDe(p, papel);
        precio = Number(e.precio); papelLabel = e.label; papelId = e.id;
      }
      if (tieneCaras(p)) {
        const cc = caraDe(p, cara);
        precio = Math.round(precio * Number(cc.mult)); caraLabel = cc.label; caraId = cc.id;
      }

      const importe = precio * c[clave];
      total += importe;
      lineas.push({
        ...p, clave, papel: papelId, cara: caraId, papelLabel, caraLabel,
        precio, cantidad: c[clave], importe,
      });
    }
    return {
      lineas,
      total,
      piezas: lineas.reduce((s, l) => s + l.cantidad, 0),
      requiereEntrega: lineas.some(l => !esDigital(l))
    };
  }

  const $ = id => document.getElementById(id);

  /* ---------- Imagenes de producto ----------
     La suite NO guarda una URL: guarda la ruta dentro del bucket `productos`
     de Supabase Storage (ej. "4cc1h1a4uru/1785955721135.jpg"). Aqui se arma
     la URL publica. Se aceptan tambien URLs completas por si algun producto
     trae una foto externa. */
  const BUCKET_IMG = `${SUPABASE_URL}/storage/v1/object/public/productos/`;

  function urlImagen(ruta) {
    const r = String(ruta || '').trim();
    if (!r) return '';
    if (/^https?:\/\//i.test(r) || r.startsWith('data:')) return r;
    // Cada segmento se codifica por separado: la barra de la ruta se conserva.
    return BUCKET_IMG + r.split('/').map(encodeURIComponent).join('/');
  }

  // Primera foto utilizable de un producto, ya como URL. '' si no tiene.
  const fotoPrincipal = p =>
    Array.isArray(p?.imagenes) && p.imagenes[0] ? urlImagen(p.imagenes[0]) : '';

  /* ---------- Portadas por categoria ----------
     Mientras un producto no tenga foto propia (imagenes[]), la tarjeta y la
     ficha muestran una portada a medida segun su categoria: fondo de marca,
     acento amarillo e icono de linea. Se ve profesional sin fotos y queda
     lista para reemplazarse por la foto real cuando exista. */
  const _norm = s => String(s || '')
    .normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const _esc = s => String(s ?? '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Icono de linea por categoria (paths sobre viewBox 24x24).
  const ICONOS_CAT = {
    'impresion comercial': '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><rect x="7" y="14" width="10" height="7" rx="1"/><path d="M17 12.5h.01"/>',
    'gran formato': '<rect x="3" y="4" width="18" height="11" rx="1"/><path d="M7 19l1.4-4M17 19l-1.4-4M12 15v4"/><path d="M6.5 8.5l3 3 2-2 3 3"/>',
    'papeleria': '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M10 12h6M10 15.5h6M10 8.5h3"/>',
    'diseno grafico': '<path d="M4.5 19.5l5-1.5 8.5-8.5a2 2 0 0 0 0-3l-.5-.5a2 2 0 0 0-3 0L6 14.5z"/><path d="M13.5 6.5l4 4"/><path d="M4.5 19.5l1.5-5"/>',
    'desarrollo web': '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 9h18"/><path d="M6 7h.01M8.5 7h.01"/><path d="M10 13l-2 2 2 2M14 13l2 2-2 2"/>',
    'agendas personalizadas': '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 3v18"/><path d="M12.5 8h3.5M12.5 12h3.5M12.5 16h2.5"/>',
    'invitaciones digitales': '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M4 8l8 5.5L20 8"/><path d="M15.5 15.5h3M17 14v3"/>'
  };
  const ICONO_DEFAULT = '<path d="M4 4h8.5L21 12.5 12.5 21 4 12.5z"/><circle cx="8.3" cy="8.3" r="1.2"/>';

  // Devuelve el markup SVG de la portada (sin fotos externas: todo vectorial).
  function portadaCategoria(categoria) {
    const paths = ICONOS_CAT[_norm(categoria)] || ICONO_DEFAULT;
    const etiqueta = _esc(String(categoria || '').toUpperCase());
    return `<svg class="portada" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${_esc(categoria)}">
      <rect width="400" height="300" fill="#f4f4f5"/>
      <path d="M400 0V96L296 0Z" fill="#FFE500"/>
      <path d="M0 300V214L112 300Z" fill="#1A1A1A" opacity=".05"/>
      <g transform="translate(200 132) scale(5.4) translate(-12 -12)"
         fill="none" stroke="#1A1A1A" stroke-opacity=".22" stroke-width="1.6"
         stroke-linecap="round" stroke-linejoin="round">${paths}</g>
      <text x="200" y="252" text-anchor="middle" font-family="Montserrat, sans-serif"
            font-size="18" font-weight="700" letter-spacing="1.5"
            fill="#1A1A1A" fill-opacity=".55">${etiqueta}</text>
    </svg>`;
  }

  /* ---------- Proceso de compra por tipo de producto ----------
     Lo que sigue DESPUES de pagar, para que el cliente nunca quede sin saber
     que hacer y para dar confianza en los servicios (diseno y web). Lo usan
     la ficha del producto y el panel post-compra. */
  function tipoProceso(p) {
    if (p.categoria === 'Desarrollo web') return 'web';
    if (p.categoria === 'Diseno grafico' || p.categoria === 'Invitaciones digitales') return 'diseno';
    return 'fisico'; // impresion, papeleria, gran formato, agendas
  }

  const PROCESOS = {
    fisico: {
      titulo: 'Cómo funciona tu pedido',
      enviar: 'Tu archivo listo para imprimir: PDF en alta resolución con 3 mm de margen. También aceptamos JPG, PNG, AI o PSD.',
      pasos: [
        ['Pagas en línea', 'Tu pago queda protegido por Stripe.'],
        ['Nos envías tu archivo', 'Por WhatsApp o respondiendo al correo de tu compra.'],
        ['Revisamos antes de imprimir', 'Verificamos resolución, medidas y color, y te confirmamos.'],
        ['Producimos tu pedido', 'Entra al taller una vez que apruebas el archivo.'],
        ['Lo recibes', 'Entrega en tu zona o listo para recoger. Lo sigues en línea con tu folio.']
      ]
    },
    diseno: {
      titulo: 'Cómo trabajamos tu diseño',
      enviar: 'Tus ideas, textos, logo y referencias que te gusten. Con eso arrancamos; si no tienes algo, te guiamos.',
      pasos: [
        ['Pagas en línea', 'Tu pago queda protegido por Stripe.'],
        ['Tomamos tu brief', 'Te contactamos por WhatsApp: qué quieres, textos y referencias.'],
        ['Primera propuesta', 'Te enviamos un primer diseño para tu revisión.'],
        ['Ajustes contigo', 'Lo afinamos hasta que quede como lo imaginas.'],
        ['Archivos finales', 'Recibes tus archivos listos para imprimir o publicar.']
      ]
    },
    web: {
      titulo: 'Cómo construimos tu sitio',
      enviar: 'Tu logo, textos, fotos y ejemplos de sitios que te gusten. Si no los tienes, te ayudamos a definirlos.',
      pasos: [
        ['Pagas en línea', 'Tu pago queda protegido por Stripe. Es el inicio del proyecto.'],
        ['Platicamos tu proyecto', 'Agendamos una llamada para entender tu negocio y tus objetivos.'],
        ['Diseño y desarrollo', 'Construimos tu sitio y te mostramos avances para tu visto bueno.'],
        ['Revisiones y pruebas', 'Ajustamos detalles y probamos en celular y computadora.'],
        ['Publicamos tu sitio', 'Lo ponemos en línea y te enseñamos a administrarlo.']
      ]
    }
  };

  const procesoDe = p => PROCESOS[tipoProceso(p)];

  return {
    SUPABASE_URL, SUPABASE_KEY, ZONAS_ENTREGA, TARIFAS_ENVIO, UNIDADES,
    esDigital, esCotizable, money, costoEnvio,
    esComplemento, gruposEnCarrito, complementoDisponible, textoComplemento,
    urlImagen, fotoPrincipal, tipoProceso, procesoDe, PROCESOS,
    tienePapeles, papelMasBarato, papelDe, precioDesde, claveCarrito, parseClave,
    tieneCaras, caraDe, caraDefault, precioFinal,
    leerCarrito, guardarCarrito, vaciarCarrito, piezasEn,
    cargarCatalogo, detallarCarrito, portadaCategoria, $
  };
})();
