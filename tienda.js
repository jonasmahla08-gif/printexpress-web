/* ==============================================
   PRINT EXPRESS — Catalogo y carrito
   El cobro ocurre en pago.html
   ============================================== */
(() => {
  const { money, esDigital, esCotizable, UNIDADES,
          leerCarrito, guardarCarrito, vaciarCarrito, cargarCatalogo, detallarCarrito,
          portadaCategoria, esComplemento, complementoDisponible,
          textoComplemento, fotoPrincipal, tipoProceso, PROCESOS,
          tienePapeles, papelMasBarato, precioDesde, claveCarrito,
          tieneCaras, caraDefault, $ } = window.PE;

  let catalogo = [];
  let categoriaActiva = 'todas';
  let busqueda = '';
  let orden = 'rel';
  // Ids del carrito al volver de un pago exitoso (para el panel post-compra),
  // capturados ANTES de vaciar el carrito.
  let compraSnapshot = null;

  const normaliza = s =>
    String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const esc = s =>
    String(s ?? '').replace(/[&<>"]/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Catalogo ---------- */
  async function iniciar() {
    try {
      catalogo = await cargarCatalogo();
      $('tiendaCargando').hidden = true;
      $('tiendaBarra').hidden = false;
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

  // Aplica categoria + busqueda + orden. La categoria y la busqueda filtran;
  // el orden solo reordena (sin mutar el catalogo original).
  function productosVisibles() {
    let v = catalogo.filter(
      p => categoriaActiva === 'todas' || p.categoria === categoriaActiva
    );
    const q = normaliza(busqueda.trim());
    if (q) {
      v = v.filter(p =>
        normaliza(p.nombre).includes(q) ||
        normaliza(p.categoria).includes(q) ||
        normaliza(p.sku).includes(q));
    }
    if (orden === 'nombre') v = [...v].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    else if (orden === 'precio-asc') v = [...v].sort((a, b) => a.precio - b.precio);
    else if (orden === 'precio-desc') v = [...v].sort((a, b) => b.precio - a.precio);
    return v;
  }

  function actualizarConteo(n) {
    const c = $('tiendaConteo');
    if (c) c.innerHTML = `<strong>${n}</strong> producto${n === 1 ? '' : 's'}`;
  }

  function tarjeta(p) {
    const cotizable = esCotizable(p);
    const url = `producto.html?id=${encodeURIComponent(p.id)}`;
    // La foto es opcional: cuando el catalogo todavia no la tiene, se muestra
    // la inicial como marcador (mismo criterio que la ficha).
    const img = fotoPrincipal(p);

    const badges = [];
    if (esDigital(p)) badges.push('<span class="prod__badge" title="Se entrega por correo a todo México">Digital</span>');
    // "Por medida" solo para los que se cobran por m2. Los servicios que se
    // cotizan (instalacion) llevan "Cotizar", no una unidad de superficie.
    const porMedida = p.unidad === 'm2';
    if (porMedida) badges.push('<span class="prod__badge prod__badge--promo">Por medida</span>');
    else if (cotizable) badges.push('<span class="prod__badge prod__badge--promo">Cotizar</span>');
    if (esComplemento(p)) badges.push('<span class="prod__badge">Complemento</span>');

    const art = document.createElement('article');
    art.className = 'prod';
    art.innerHTML = `
      <div class="prod__media">
        ${img
          ? `<img src="${esc(img)}" alt="${esc(p.nombre)}" loading="lazy">`
          : portadaCategoria(p.categoria)}
        <div class="prod__badges">${badges.join('')}</div>
        <a class="prod__ver" href="${url}">Ver detalles</a>
      </div>
      <span class="prod__cat">${esc(p.categoria)}</span>
      <a class="prod__nombre prod__link" href="${url}">${esc(p.nombre)}</a>
      <div class="prod__pie">
        <div class="prod__precio-wrap">
          ${cotizable
            ? `<span class="prod__precio prod__precio--desde">Desde ${money(p.precio)}</span>
               <span class="prod__unidad">${porMedida ? '/ m² · según medidas' : '· se cotiza a tu medida'}</span>`
            : tienePapeles(p)
            ? `<span class="prod__precio prod__precio--desde">Desde ${money(precioDesde(p))}</span>
               <span class="prod__unidad">/ ${esc(UNIDADES[p.unidad] || p.unidad)} · elige papel</span>`
            : `<span class="prod__precio">${money(p.precio)}</span>
               <span class="prod__unidad">/ ${esc(UNIDADES[p.unidad] || p.unidad)}</span>`}
        </div>
      </div>`;

    const pie = art.querySelector('.prod__pie');

    // Minimo informativo: se avisa, no se bloquea.
    if (!cotizable && p.minimo_piezas > 0) {
      const min = document.createElement('p');
      min.className = 'prod__minimo';
      min.textContent = `Pedido mínimo sugerido: ${p.minimo_piezas} piezas`;
      pie.appendChild(min);
    }

    const btn = document.createElement('button');
    if (cotizable) {
      btn.className = 'btn btn--outline prod__btn';
      btn.textContent = 'Cotizar';
      btn.addEventListener('click', () => abrirCotizacion(p));
    } else if (esComplemento(p) && !complementoDisponible(p, catalogo)) {
      // Complemento sin su producto principal en el carrito.
      btn.className = 'btn prod__btn';
      btn.textContent = 'Agregar';
      btn.disabled = true;
      const aviso = document.createElement('p');
      aviso.className = 'prod__minimo prod__minimo--aviso';
      aviso.textContent = textoComplemento(p);
      pie.appendChild(aviso);
    } else {
      btn.className = 'btn prod__btn';
      btn.textContent = 'Agregar';
      // Opciones por defecto (papel mas barato, cara doble); se ajustan en la ficha.
      const papel = tienePapeles(p) ? papelMasBarato(p).id : '';
      const cara = tieneCaras(p) ? caraDefault(p).id : '';
      btn.addEventListener('click', () => agregar(p.id, papel, cara, btn));
    }
    pie.appendChild(btn);
    return art;
  }

  function pintarCatalogo() {
    const grid = $('tiendaGrid');
    grid.innerHTML = '';
    const visibles = productosVisibles();
    actualizarConteo(visibles.length);

    if (!visibles.length) {
      const msg = document.createElement('p');
      msg.className = 'tienda__error';
      msg.textContent = busqueda.trim()
        ? `No encontramos productos para “${busqueda.trim()}”. Prueba con otra palabra.`
        : 'Sin productos en esta categoría.';
      grid.appendChild(msg);
      return;
    }

    const frag = document.createDocumentFragment();
    visibles.forEach(p => frag.appendChild(tarjeta(p)));
    grid.appendChild(frag);
  }

  /* ---------- Carrito (compacto) ---------- */
  function agregar(id, papel, cara, btn) {
    const c = leerCarrito();
    const clave = claveCarrito(id, papel, cara);
    c[clave] = (c[clave] || 0) + 1;
    guardarCarrito(c);
    pintarCarrito();

    const p = catalogo.find(x => x.id === id);
    mostrarToast('Agregado: ' + (p ? p.nombre : 'producto'));
    bumpFab();
    // Agregar una invitacion habilita su complemento: hay que repintar.
    if (p && p.grupo_complemento) pintarCatalogo();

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

    // Contador del boton "Ver carrito" de la barra (visible en todo tamano).
    const barraNum = $('barraCarritoNum');
    if (barraNum) {
      barraNum.textContent = piezas;
      barraNum.hidden = piezas === 0;
    }

    // FAB del carrito (solo actua en movil; en escritorio lo oculta el CSS).
    const fab = $('fabCart');
    if (fab) {
      $('fabCartBadge').textContent = piezas;
      $('fabCartTotal').textContent = money(total);
      fab.hidden = piezas === 0;
      // Si el carrito quedo vacio con el drawer abierto, se cierra solo.
      if (piezas === 0 && $('carrito').classList.contains('is-open')) cerrarDrawer();
    }

    lista.innerHTML = '';
    lineas.forEach(l => {
      const li = document.createElement('li');
      li.className = 'carrito__item';
      li.innerHTML = `
        <div class="carrito__info">
          <strong>${l.nombre}</strong>
          <small>${money(l.precio)} c/u${l.papelLabel ? ' · ' + l.papelLabel : ''}${l.caraLabel ? ' · ' + l.caraLabel : ''}</small>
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
          if (b.dataset.a === 'mas') car[l.clave] += 1;
          else if (--car[l.clave] < 1) delete car[l.clave];
          guardarCarrito(car);
          pintarCarrito();
          // Quitar la invitacion deshabilita su complemento: hay que repintar.
          pintarCatalogo();
        })
      );
      lista.appendChild(li);
    });
  }

  /* ---------- Carrito flotante (drawer en movil) ---------- */
  function abrirDrawer() {
    $('carrito').classList.add('is-open');
    const ov = $('cartOverlay');
    ov.hidden = false;
    requestAnimationFrame(() => ov.classList.add('is-open'));
    document.body.style.overflow = 'hidden';
  }

  function cerrarDrawer() {
    $('carrito').classList.remove('is-open');
    const ov = $('cartOverlay');
    ov.classList.remove('is-open');
    setTimeout(() => { ov.hidden = true; }, 300);
    document.body.style.overflow = '';
  }

  // Boton "Ver carrito" de la barra. En movil abre el drawer; en escritorio,
  // donde el carrito ya es una columna fija, lo trae a la vista y lo resalta.
  function verCarrito() {
    if (window.matchMedia('(max-width:900px)').matches) {
      abrirDrawer();
    } else {
      const c = $('carrito');
      c.scrollIntoView({ behavior: 'smooth', block: 'start' });
      c.classList.remove('is-flash');
      void c.offsetWidth;
      c.classList.add('is-flash');
    }
  }

  function bumpFab() {
    const f = $('fabCart');
    if (!f || f.hidden) return;
    f.classList.remove('is-bump');
    void f.offsetWidth;          // reinicia la animacion
    f.classList.add('is-bump');
  }

  let toastT;
  function mostrarToast(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add('is-on'));
    clearTimeout(toastT);
    toastT = setTimeout(() => {
      t.classList.remove('is-on');
      setTimeout(() => { t.hidden = true; }, 350);
    }, 2200);
  }

  /* ---------- Cotizacion (preguntas segun el tipo de producto) ----------
     Cotizar una lona no es lo mismo que cotizar un sitio web: cada tipo pide
     lo que de verdad importa. Los campos se arman al abrir el modal. */
  const CAMPOS_COT = {
    web: {
      intro: 'Cuéntanos de tu sitio y te mandamos una propuesta a tu medida.',
      campos: [
        { id: 'tipo', label: 'Tipo de sitio', sel: ['Landing (1 página)', 'Corporativo (varias páginas)', 'Tienda en línea', 'No estoy seguro'], req: true },
        { id: 'secciones', label: '¿Qué secciones o páginas llevará?', ph: 'Ej. inicio, servicios, contacto' },
        { id: 'funciones', label: '¿Qué necesitas que haga? (tienda, reservas, blog, formularios…)', area: true },
        { id: 'material', label: '¿Ya tienes logo y contenido (textos/fotos)?', sel: ['Sí, todo listo', 'Parcial', 'No, necesito diseño'] },
        { id: 'referencia', label: 'Un sitio de referencia que te guste (opcional)', ph: 'https://' },
        { id: 'fecha', label: '¿Para cuándo lo necesitas?' },
      ],
    },
    lona: {
      intro: 'Las lonas y vinil se cobran por medida. Dinos las tuyas y te cotizamos.',
      campos: [
        { id: 'medidas', label: 'Medidas (ancho × alto)', ph: 'Ej. 2 × 1 m', req: true },
        { id: 'cantidad', label: 'Cantidad', num: true, val: '1', req: true },
        { id: 'uso', label: '¿Dónde se usará?', sel: ['Exterior', 'Interior'] },
        { id: 'acabados', label: 'Acabados (ojillos, dobladillo, ¿instalación?)', area: true },
        { id: 'diseno', label: '¿Tienes el diseño listo?', sel: ['Sí, listo para imprimir', 'No, necesito diseño'] },
      ],
    },
    generico: {
      intro: 'Cuéntanos qué necesitas y te preparamos una cotización.',
      campos: [
        { id: 'descripcion', label: 'Describe tu solicitud', area: true, req: true },
        { id: 'cantidad', label: 'Cantidad', num: true, val: '1' },
        { id: 'medidas', label: 'Medidas (si aplica)', ph: 'Ej. 2 × 1 m' },
      ],
    },
  };

  const tipoCotizacion = p =>
    !p ? 'generico'
    : p.categoria === 'Desarrollo web' ? 'web'
    : p.categoria === 'Gran formato' ? 'lona'
    : 'generico';

  let cotTipo = 'generico';

  function renderCamposCot(tipo) {
    const cont = $('cotDinamico');
    cont.innerHTML = '';
    CAMPOS_COT[tipo].campos.forEach(c => {
      const f = document.createElement('div');
      f.className = 'form__field';
      const cid = 'cotd_' + c.id;
      if (c.sel) {
        f.innerHTML =
          `<label class="form__label form__label--select" for="${cid}">${c.label}${c.req ? ' *' : ''}</label>` +
          `<select id="${cid}" class="form__select">${c.sel.map(o => `<option>${o}</option>`).join('')}</select>`;
      } else if (c.area) {
        f.innerHTML =
          `<textarea id="${cid}" class="form__input form__input--area" placeholder=" "></textarea>` +
          `<label class="form__label" for="${cid}">${c.label}${c.req ? ' *' : ''}</label>`;
      } else {
        f.innerHTML =
          `<input id="${cid}" type="${c.num ? 'number' : 'text'}" class="form__input" placeholder=" "${c.num ? ' min="1"' : ''}${c.val ? ` value="${c.val}"` : ''}>` +
          `<label class="form__label" for="${cid}">${c.label}${c.req ? ' *' : ''}</label>`;
      }
      cont.appendChild(f);
    });
  }

  function abrirCotizacion(p) {
    cotTipo = tipoCotizacion(p);
    $('cotProducto').value = p ? p.id : '';
    $('cotAsunto').value = p ? p.nombre : 'Cotización general';
    $('cotTitulo').textContent = p ? `Cotizar: ${p.nombre}` : 'Solicitar cotización';
    $('cotIntro').textContent = CAMPOS_COT[cotTipo].intro;
    renderCamposCot(cotTipo);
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

    // Recoge las respuestas de los campos dinámicos.
    const campos = CAMPOS_COT[cotTipo].campos;
    const respuestas = [];
    let medidas = '', cantidad = 1, faltaReq = '';
    campos.forEach(c => {
      const el = $('cotd_' + c.id);
      const v = (el?.value ?? '').trim();
      if (c.req && !v) faltaReq = faltaReq || c.label;
      if (v) respuestas.push(`${c.label}: ${v}`);
      if (c.id === 'medidas') medidas = v;
      if (c.id === 'cantidad') cantidad = Number(v) || 1;
    });

    if (faltaReq) {
      err.textContent = `Completa: ${faltaReq}.`;
      err.hidden = false;
      return;
    }

    const productoId = $('cotProducto').value;
    const payload = {
      nombre: $('cotNombre').value.trim(),
      email: $('cotEmail').value.trim(),
      telefono: $('cotTel').value.trim(),
      notas: $('cotMensaje').value.trim(),
      asunto: $('cotAsunto').value.trim(),
      tipoCotizacion: cotTipo,
      // Todas las respuestas del formulario, ya formateadas para la suite.
      descripcion: respuestas.join('\n'),
      cantidad,
      medidas,
      items: productoId ? [{ id: productoId, cantidad }] : []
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

  /* ---------- Promo "3 primeras compras -60%" ----------
     El estado (cuántos lugares quedan) lo dice el servidor; aquí solo se
     muestra. El descuento real lo aplica /api/checkout. */
  async function mostrarPromo() {
    try {
      const r = await fetch('/api/promo-estado');
      const p = await r.json();
      if (!p.activa || !p.restantes) return;
      const cont = document.querySelector('#tienda .container');
      const ref = $('tiendaFiltros');
      if (!cont || !ref) return;
      const b = document.createElement('div');
      b.className = 'promo-banner';
      const pct = Math.round((p.pct || 0.6) * 100);
      b.innerHTML =
        `<strong>🎉 ¡Lanzamiento! ${pct}% de descuento</strong>` +
        `<span>Solo para las <b>3 primeras compras en línea</b> — ` +
        `quedan <b>${p.restantes} lugar${p.restantes === 1 ? '' : 'es'}</b>. ` +
        `Se aplica solo al pagar (hasta $${p.tope}).</span>`;
      cont.insertBefore(b, ref);
    } catch { /* si falla, simplemente no se muestra el banner */ }
  }

  /* ---------- Aviso al volver de Stripe ---------- */
  function avisoPago() {
    const estado = new URLSearchParams(location.search).get('pago');
    if (!estado) return;
    if (estado === 'ok') {
      // Guardamos qué compró ANTES de vaciar; el panel completo se muestra
      // cuando el catálogo ya cargó (para saber qué proceso explicar).
      compraSnapshot = Object.keys(leerCarrito());
      return;
    }
    const aviso = $('pagoAviso');
    aviso.className = 'pago-aviso pago-aviso--cancel';
    aviso.textContent = 'Pago cancelado. Tu carrito sigue disponible cuando quieras retomarlo.';
    aviso.hidden = false;
    history.replaceState({}, '', location.pathname);
  }

  /* ---------- Panel post-compra ----------
     Que el cliente NUNCA quede sin saber qué hacer: qué enviar, revisar su
     correo, seguir su pedido; y confianza en el proceso de servicios/web. */
  const WA_COMPRA = 'https://wa.me/529981005174?text=' +
    encodeURIComponent('Hola Print Express, acabo de hacer un pedido en línea y quiero darle seguimiento / enviar mi material.');

  function bloqueProceso(tipo) {
    const proc = PROCESOS[tipo];
    if (!proc) return '';
    const pasos = proc.pasos.map(([t, d], i) => `
      <li class="cpanel__paso">
        <span class="cpanel__num">${i + 1}</span>
        <div><strong>${esc(t)}</strong><span>${esc(d)}</span></div>
      </li>`).join('');
    return `
      <div class="cpanel__proceso">
        <h4 class="cpanel__h4">${esc(proc.titulo)}</h4>
        <ol class="cpanel__pasos">${pasos}</ol>
        <p class="cpanel__enviar"><strong>Qué necesitamos de ti:</strong> ${esc(proc.enviar)}</p>
      </div>`;
  }

  function mostrarPanelCompra(ids) {
    const tipos = new Set();
    (ids || []).forEach(id => {
      const p = catalogo.find(x => x.id === id);
      if (p) tipos.add(tipoProceso(p));
    });
    if (!tipos.size) tipos.add('fisico'); // por si el carrito ya no estaba

    const procesos = [...tipos].map(bloqueProceso).join('');

    const ov = document.createElement('div');
    ov.className = 'cpanel-ov';
    ov.innerHTML = `
      <div class="cpanel" role="dialog" aria-modal="true" aria-label="Compra confirmada">
        <button class="cpanel__x" type="button" aria-label="Cerrar">×</button>
        <div class="cpanel__head">
          <div class="cpanel__check" aria-hidden="true">✓</div>
          <h3 class="cpanel__titulo">¡Gracias por tu compra!</h3>
          <p class="cpanel__sub">Tu pago se recibió y tu pedido ya está en nuestras manos.</p>
        </div>

        <div class="cpanel__mail">
          <strong>📧 Revisa tu correo</strong>
          <span>Te enviamos tu <b>nota de venta</b> con el <b>folio</b> del pedido. Si no lo ves en unos minutos, revisa la carpeta de <b>spam</b>.</span>
        </div>

        ${procesos}

        <div class="cpanel__acciones">
          <a class="btn btn--block" href="${WA_COMPRA}" target="_blank" rel="noopener">Enviar mi material por WhatsApp</a>
          <a class="btn btn--outline btn--block" href="seguimiento.html">Seguir mi pedido</a>
        </div>
        <p class="cpanel__pie">También puedes responder al correo de tu compra para mandarnos tus archivos o dudas.</p>
      </div>`;

    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';

    const cerrar = () => {
      ov.remove();
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onEsc);
    };
    const onEsc = e => { if (e.key === 'Escape') cerrar(); };
    ov.querySelector('.cpanel__x').addEventListener('click', cerrar);
    ov.addEventListener('click', e => { if (e.target === ov) cerrar(); });
    document.addEventListener('keydown', onEsc);

    // Ya se mostró: se vacía el carrito y se limpia la URL.
    vaciarCarrito();
    pintarCarrito();
    history.replaceState({}, '', location.pathname);
    compraSnapshot = null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('tiendaGrid')) return;
    $('cotForm').addEventListener('submit', enviarCotizacion);
    $('cotCerrar').addEventListener('click', cerrarCotizacion);
    $('cotModal').addEventListener('click', e => {
      if (e.target.id === 'cotModal') cerrarCotizacion();
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!$('cotModal').hidden) cerrarCotizacion();
      else if ($('carrito').classList.contains('is-open')) cerrarDrawer();
    });
    $('btnCotizarLibre').addEventListener('click', () => abrirCotizacion(null));

    // Barra de herramientas: buscador y orden.
    $('tiendaBuscar').addEventListener('input', e => {
      busqueda = e.target.value;
      pintarCatalogo();
    });
    $('tiendaOrden').addEventListener('change', e => {
      orden = e.target.value;
      pintarCatalogo();
    });

    // Carrito flotante y su drawer.
    $('fabCart').addEventListener('click', abrirDrawer);
    $('btnVerCarrito').addEventListener('click', verCarrito);
    $('carritoCerrar').addEventListener('click', cerrarDrawer);
    $('cartOverlay').addEventListener('click', cerrarDrawer);

    avisoPago();
    mostrarPromo();
    iniciar().then(() => {
      // Panel post-compra: se muestra ya con el catálogo cargado.
      if (compraSnapshot) { mostrarPanelCompra(compraSnapshot); return; }
      // La ficha manda aqui con ?cotizar= cuando el producto es por m2.
      const pedir = new URLSearchParams(location.search).get('cotizar');
      if (!pedir) return;
      const p = catalogo.find(x => x.id === pedir);
      if (p) abrirCotizacion(p);
      history.replaceState({}, '', location.pathname);
    });
  });
})();
