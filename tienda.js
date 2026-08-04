/* ==============================================
   PRINT EXPRESS — Catalogo y carrito
   El cobro ocurre en pago.html
   ============================================== */
(() => {
  const { money, esDigital, esCotizable, UNIDADES,
          leerCarrito, guardarCarrito, cargarCatalogo, detallarCarrito, $ } = window.PE;

  let catalogo = [];
  let categoriaActiva = 'todas';

  /* ---------- Catalogo ---------- */
  async function iniciar() {
    try {
      catalogo = await cargarCatalogo();
      $('tiendaCargando').hidden = true;
      pintarFiltros();
      pintarCatalogo();
    } catch (e) {
      console.error('[tienda]', e);
      $('tiendaCargando').hidden = true;
      $('tiendaGrid').innerHTML =
        '<p class="tienda__error">No pudimos cargar el catálogo en este momento. ' +
        'Escríbenos por WhatsApp y con gusto te atendemos.</p>';
    }
    pintarCarrito();
  }

  function pintarFiltros() {
    const cats = ['todas', ...new Set(catalogo.map(p => p.categoria))];
    const cont = $('tiendaFiltros');
    cont.innerHTML = '';
    cats.forEach(c => {
      const b = document.createElement('button');
      b.className = 'tienda__filtro' + (c === categoriaActiva ? ' is-active' : '');
      b.textContent = c === 'todas' ? 'Todos' : c;
      b.addEventListener('click', () => {
        categoriaActiva = c; pintarFiltros(); pintarCatalogo();
      });
      cont.appendChild(b);
    });
  }

  function pintarCatalogo() {
    const grid = $('tiendaGrid');
    grid.innerHTML = '';
    const visibles = catalogo.filter(
      p => categoriaActiva === 'todas' || p.categoria === categoriaActiva
    );

    visibles.forEach(p => {
      const art = document.createElement('article');
      art.className = 'prod';
      art.innerHTML = `
        <span class="prod__cat">${p.categoria}</span>
        ${esDigital(p) ? '<span class="prod__badge">Digital · todo México</span>' : ''}
        <a class="prod__nombre prod__link" href="producto.html?id=${encodeURIComponent(p.id)}">${p.nombre}</a>
        <div class="prod__pie">
          <div class="prod__precio-wrap">
            <span class="prod__precio">${money(p.precio)}</span>
            <span class="prod__unidad">/ ${UNIDADES[p.unidad] || p.unidad}</span>
          </div>
        </div>`;

      const pie = art.querySelector('.prod__pie');
      const btn = document.createElement('button');

      if (esCotizable(p)) {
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

  /* ---------- Carrito (compacto) ---------- */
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
    const { lineas, total, piezas } = detallarCarrito(catalogo);
    const lista = $('carritoLista');

    $('carritoBadge').textContent = piezas;
    $('carritoBadge').hidden = piezas === 0;
    $('carritoTotal').textContent = money(total);
    $('carritoVacio').hidden = piezas > 0;
    $('carritoPie').hidden = piezas === 0;

    lista.innerHTML = '';
    lineas.forEach(l => {
      const li = document.createElement('li');
      li.className = 'carrito__item';
      li.innerHTML = `
        <div class="carrito__info">
          <strong>${l.nombre}</strong>
          <small>${money(l.precio)} c/u</small>
        </div>
        <div class="carrito__ctrl">
          <button class="carrito__mas-menos" data-a="menos" aria-label="Quitar uno">−</button>
          <span class="carrito__cant">${l.cantidad}</span>
          <button class="carrito__mas-menos" data-a="mas" aria-label="Agregar uno">+</button>
        </div>
        <span class="carrito__importe">${money(l.importe)}</span>`;

      li.querySelectorAll('.carrito__mas-menos').forEach(b =>
        b.addEventListener('click', () => {
          const car = leerCarrito();
          if (b.dataset.a === 'mas') car[l.id] += 1;
          else if (--car[l.id] < 1) delete car[l.id];
          guardarCarrito(car);
          pintarCarrito();
        })
      );
      lista.appendChild(li);
    });
  }

  /* ---------- Cotizacion ---------- */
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
    const err = $('cotError'), ok = $('cotOk'), btn = $('cotEnviar');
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

    if (payload.telefono.replace(/\D/g, '').length < 10) {
      err.textContent = 'Escribe un teléfono de 10 dígitos para poder contactarte.';
      err.hidden = false;
      return;
    }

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

  /* ---------- Aviso al volver de Stripe ---------- */
  function avisoPago() {
    const estado = new URLSearchParams(location.search).get('pago');
    if (!estado) return;
    const aviso = $('pagoAviso');
    if (estado === 'ok') {
      aviso.className = 'pago-aviso pago-aviso--ok';
      aviso.textContent =
        '✓ ¡Pago recibido! Tu pedido ya entró a producción. Te contactamos con los detalles.';
      window.PE.vaciarCarrito();
    } else {
      aviso.className = 'pago-aviso pago-aviso--cancel';
      aviso.textContent = 'Pago cancelado. Tu carrito sigue disponible cuando quieras retomarlo.';
    }
    aviso.hidden = false;
    history.replaceState({}, '', location.pathname);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('tiendaGrid')) return;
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
    iniciar().then(() => {
      // La ficha manda aqui con ?cotizar= cuando el producto es por m2.
      const pedir = new URLSearchParams(location.search).get('cotizar');
      if (!pedir) return;
      const p = catalogo.find(x => x.id === pedir);
      if (p) abrirCotizacion(p);
      history.replaceState({}, '', location.pathname);
    });
  });
})();
