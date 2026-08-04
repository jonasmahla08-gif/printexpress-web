/* ==============================================
   PRINT EXPRESS — Tienda en linea
   Catalogo desde Supabase + carrito + pago (Stripe)
   ============================================== */
(() => {
  // Clave publicable: solo permite LEER productos activos (politica RLS).
  // No sirve para escribir ni para ver clientes, pedidos ni cotizaciones.
  const SUPABASE_URL = 'https://xbtrzvjmytwtrkipusxu.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_3z3yvZJHNF5hzDIcOiRijA_LQwfebSN';
  const CARRITO_KEY = 'pe_carrito';

  // Los productos por m2 necesitan medidas: no se pueden comprar sueltos.
  const esCotizable = p => p.unidad === 'm2';

  // Copia de la lista que vive en api/_lib.js (ahi esta la fuente de la verdad).
  // Esto solo sirve para habilitar o no el boton; quien decide es el servidor.
  const ZONAS_ENTREGA = ['Cancún', 'Puerto Morelos', 'Leona Vicario', 'Alfredo V. Bonfil'];
  const CATEGORIAS_DIGITALES = ['Diseno grafico', 'Invitaciones digitales'];
  const esDigital = p => CATEGORIAS_DIGITALES.includes(p.categoria);

  const money = n =>
    '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 0 });

  const UNIDADES = { pieza: 'pieza', ciento: 'ciento', servicio: 'servicio', m2: 'm²' };

  let catalogo = [];
  let categoriaActiva = 'todas';

  const $ = id => document.getElementById(id);
  const leerCarrito = () => { try { return JSON.parse(localStorage.getItem(CARRITO_KEY)) || {}; } catch { return {}; } };
  const guardarCarrito = c => localStorage.setItem(CARRITO_KEY, JSON.stringify(c));

  /* ---------- Carga del catalogo ---------- */
  async function cargarCatalogo() {
    const grid = $('tiendaGrid');
    try {
      const r = await fetch(
        `${SUPABASE_URL}/rest/v1/catalogo_publico?select=*&order=categoria,nombre`,
        { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
      );
      if (!r.ok) throw new Error('HTTP ' + r.status);
      catalogo = await r.json();
      $('tiendaCargando').hidden = true;
      pintarFiltros();
      pintarCatalogo();
    } catch (e) {
      console.error('[tienda]', e);
      $('tiendaCargando').hidden = true;
      grid.innerHTML =
        '<p class="tienda__error">No pudimos cargar el catálogo en este momento. ' +
        'Escríbenos por WhatsApp y con gusto te atendemos.</p>';
    }
  }

  /* ---------- Filtros por categoria ---------- */
  function pintarFiltros() {
    const cats = ['todas', ...new Set(catalogo.map(p => p.categoria))];
    const cont = $('tiendaFiltros');
    cont.innerHTML = '';
    cats.forEach(c => {
      const b = document.createElement('button');
      b.className = 'tienda__filtro' + (c === categoriaActiva ? ' is-active' : '');
      b.textContent = c === 'todas' ? 'Todos' : c;
      b.addEventListener('click', () => {
        categoriaActiva = c;
        pintarFiltros();
        pintarCatalogo();
      });
      cont.appendChild(b);
    });
  }

  /* ---------- Grid de productos ---------- */
  function pintarCatalogo() {
    const grid = $('tiendaGrid');
    grid.innerHTML = '';
    const visibles = catalogo.filter(
      p => categoriaActiva === 'todas' || p.categoria === categoriaActiva
    );

    visibles.forEach(p => {
      const cotizable = esCotizable(p);
      const art = document.createElement('article');
      art.className = 'prod';
      art.innerHTML = `
        <span class="prod__cat">${p.categoria}</span>
        ${esDigital(p) ? '<span class="prod__badge">Digital · todo México</span>' : ''}
        <h3 class="prod__nombre">${p.nombre}</h3>
        <div class="prod__pie">
          <div class="prod__precio-wrap">
            <span class="prod__precio">${money(p.precio)}</span>
            <span class="prod__unidad">/ ${UNIDADES[p.unidad] || p.unidad}</span>
          </div>
        </div>`;

      const pie = art.querySelector('.prod__pie');
      const btn = document.createElement('button');

      if (cotizable) {
        art.querySelector('.prod__precio-wrap').innerHTML =
          `<span class="prod__precio prod__precio--desde">Desde ${money(p.precio)}</span>
           <span class="prod__unidad">/ m² · según medidas</span>`;
        btn.className = 'btn btn--outline prod__btn';
        btn.textContent = 'Cotizar';
        btn.addEventListener('click', () => abrirCotizacion(p));
      } else {
        btn.className = 'btn prod__btn';
        btn.textContent = 'Agregar';
        btn.addEventListener('click', () => agregar(p.id, btn));
      }
      pie.appendChild(btn);
      grid.appendChild(art);
    });

    if (!visibles.length) {
      grid.innerHTML = '<p class="tienda__error">Sin productos en esta categoría.</p>';
    }
  }

  /* ---------- Carrito ---------- */
  function agregar(id, btn) {
    const c = leerCarrito();
    c[id] = (c[id] || 0) + 1;
    guardarCarrito(c);
    pintarCarrito();
    if (btn) {
      const txt = btn.textContent;
      btn.textContent = '✓ Agregado';
      btn.disabled = true;
      setTimeout(() => { btn.textContent = txt; btn.disabled = false; }, 900);
    }
  }

  function pintarCarrito() {
    const c = leerCarrito();
    const ids = Object.keys(c);
    const lista = $('carritoLista');
    const vacio = $('carritoVacio');
    const total = ids.reduce((s, id) => {
      const p = catalogo.find(x => x.id === id);
      return s + (p ? Number(p.precio) * c[id] : 0);
    }, 0);
    const piezas = ids.reduce((s, id) => s + c[id], 0);

    $('carritoBadge').textContent = piezas;
    $('carritoBadge').hidden = piezas === 0;
    $('carritoTotal').textContent = money(total);
    vacio.hidden = piezas > 0;

    lista.innerHTML = '';
    ids.forEach(id => {
      const p = catalogo.find(x => x.id === id);
      if (!p) return;
      const li = document.createElement('li');
      li.className = 'carrito__item';
      li.innerHTML = `
        <div class="carrito__info">
          <strong>${p.nombre}</strong>
          <small>${money(p.precio)} c/u</small>
        </div>
        <div class="carrito__ctrl">
          <button class="carrito__mas-menos" data-a="menos" aria-label="Quitar uno">−</button>
          <span class="carrito__cant">${c[id]}</span>
          <button class="carrito__mas-menos" data-a="mas" aria-label="Agregar uno">+</button>
        </div>
        <span class="carrito__importe">${money(p.precio * c[id])}</span>`;

      li.querySelectorAll('.carrito__mas-menos').forEach(b =>
        b.addEventListener('click', () => {
          const car = leerCarrito();
          if (b.dataset.a === 'mas') car[id] += 1;
          else if (--car[id] < 1) delete car[id];
          guardarCarrito(car);
          pintarCarrito();
        })
      );
      lista.appendChild(li);
    });

    revisarEntrega();
  }

  /* ---------- Zona de cobertura ----------
     Los productos fisicos solo se entregan en la zona; los digitales
     (diseno e invitaciones) se envian por correo a todo Mexico. */
  function requiereEntrega() {
    const c = leerCarrito();
    return Object.keys(c).some(id => {
      const p = catalogo.find(x => x.id === id);
      return p && !esDigital(p);
    });
  }

  function revisarEntrega() {
    const hayAlgo = Object.keys(leerCarrito()).length > 0;
    const fisico = requiereEntrega();
    const aviso = $('zonaAviso');
    const btn = $('btnPagar');

    $('bloqueEntrega').hidden = !fisico;

    if (!hayAlgo) { btn.disabled = true; aviso.hidden = true; return; }

    if (!fisico) {
      aviso.className = 'zona-aviso zona-aviso--ok';
      aviso.textContent = '✓ Tu pedido es digital: lo entregamos por correo a todo México.';
      aviso.hidden = false;
      btn.disabled = false;
      return;
    }

    const loc = $('checkoutLocalidad').value;
    if (!loc) {
      aviso.className = 'zona-aviso';
      aviso.textContent = 'Elige tu localidad de entrega para continuar.';
      aviso.hidden = false;
      btn.disabled = true;
      return;
    }

    if (!ZONAS_ENTREGA.includes(loc)) {
      aviso.className = 'zona-aviso zona-aviso--bloqueo';
      aviso.innerHTML =
        'Todavía no entregamos productos físicos fuera de ' +
        ZONAS_ENTREGA.join(', ') + '.<br>' +
        'Escríbenos por WhatsApp y buscamos una opción de envío, ' +
        'o quita los productos físicos para dejar solo los digitales.';
      aviso.hidden = false;
      btn.disabled = true;
      return;
    }

    aviso.className = 'zona-aviso zona-aviso--ok';
    aviso.textContent = `✓ Entregamos en ${loc}.`;
    aviso.hidden = false;
    btn.disabled = false;
  }

  /* ---------- Pago con Stripe ---------- */
  async function pagar() {
    const c = leerCarrito();
    const items = Object.keys(c).map(id => ({ id, cantidad: c[id] }));
    if (!items.length) return;

    const nombre = $('checkoutNombre').value.trim();
    const email = $('checkoutEmail').value.trim();
    const telefono = $('checkoutTel').value.trim();
    const err = $('checkoutError');

    err.hidden = true;
    if (nombre.length < 2) { err.textContent = 'Ingresa tu nombre.'; err.hidden = false; return; }
    if (!email && !telefono) {
      err.textContent = 'Deja un correo o teléfono para contactarte.';
      err.hidden = false; return;
    }

    const fisico = requiereEntrega();
    const localidad = fisico ? $('checkoutLocalidad').value : '';
    const direccion = fisico ? $('checkoutDireccion').value.trim() : '';

    if (fisico) {
      if (!ZONAS_ENTREGA.includes(localidad)) {
        err.textContent = 'Elige una localidad dentro de nuestra zona de entrega.';
        err.hidden = false; return;
      }
      if (direccion.length < 8) {
        err.textContent = 'Escribe la dirección de entrega.';
        err.hidden = false; return;
      }
    }

    const btn = $('btnPagar');
    btn.disabled = true;
    btn.textContent = 'Conectando…';

    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items, nombre, email, telefono,
          localidad, direccion,
          notas: $('checkoutNotas').value
        })
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'No se pudo iniciar el pago.');
      localStorage.removeItem(CARRITO_KEY);
      window.location.href = data.url;
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Pagar con tarjeta';
    }
  }

  /* ---------- Cotizacion de productos variables ---------- */
  function abrirCotizacion(p) {
    $('cotProducto').value = p ? p.id : '';
    $('cotAsunto').value = p ? p.nombre : '';
    $('cotTitulo').textContent = p ? `Cotizar: ${p.nombre}` : 'Solicitar cotización';
    $('cotModal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('cotNombre').focus(), 50);
  }

  function cerrarCotizacion() {
    $('cotModal').hidden = true;
    document.body.style.overflow = '';
  }

  async function enviarCotizacion(e) {
    e.preventDefault();
    const err = $('cotError');
    const ok = $('cotOk');
    const btn = $('cotEnviar');
    err.hidden = true; ok.hidden = true;

    const productoId = $('cotProducto').value;
    const payload = {
      nombre: $('cotNombre').value.trim(),
      email: $('cotEmail').value.trim(),
      telefono: $('cotTel').value.trim(),
      notas: $('cotMensaje').value.trim(),
      asunto: $('cotAsunto').value.trim(),
      medidas: $('cotMedidas').value.trim(),
      items: productoId
        ? [{ id: productoId, cantidad: Number($('cotCantidad').value) || 1 }]
        : []
    };

    btn.disabled = true;
    btn.textContent = 'Enviando…';
    try {
      const r = await fetch('/api/cotizacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'No se pudo enviar.');
      ok.textContent = `¡Listo! Tu solicitud ${data.folio} fue enviada. Te contactamos pronto.`;
      ok.hidden = false;
      $('cotForm').reset();
      setTimeout(cerrarCotizacion, 2600);
    } catch (e2) {
      err.textContent = e2.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Enviar solicitud';
    }
  }

  /* ---------- Aviso de regreso de Stripe ---------- */
  function avisoPago() {
    const params = new URLSearchParams(location.search);
    const estado = params.get('pago');
    if (!estado) return;
    const aviso = $('pagoAviso');
    if (estado === 'ok') {
      aviso.className = 'pago-aviso pago-aviso--ok';
      aviso.textContent = '✓ ¡Pago recibido! Tu pedido ya entró a producción. Te contactamos con los detalles.';
      localStorage.removeItem(CARRITO_KEY);
    } else {
      aviso.className = 'pago-aviso pago-aviso--cancel';
      aviso.textContent = 'Pago cancelado. Tu carrito sigue disponible cuando quieras retomarlo.';
    }
    aviso.hidden = false;
    history.replaceState({}, '', location.pathname);
  }

  /* ---------- Arranque ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('tiendaGrid')) return;

    $('btnPagar').addEventListener('click', pagar);
    $('checkoutLocalidad').addEventListener('change', revisarEntrega);
    $('cotForm').addEventListener('submit', enviarCotizacion);
    $('cotCerrar').addEventListener('click', cerrarCotizacion);
    $('cotModal').addEventListener('click', e => {
      if (e.target.id === 'cotModal') cerrarCotizacion();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('cotModal').hidden) cerrarCotizacion();
    });
    $('btnCotizarLibre').addEventListener('click', () => abrirCotizacion(null));

    avisoPago();
    cargarCatalogo().then(pintarCarrito);
  });
})();
