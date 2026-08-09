/* ==============================================
   PRINT EXPRESS — Ficha de producto
   Carga el producto por id desde ?id= y arma la ficha
   ============================================== */
(() => {
  const { money, esDigital, esCotizable, UNIDADES,
          leerCarrito, guardarCarrito, cargarCatalogo, detallarCarrito,
          portadaCategoria, esComplemento, complementoDisponible,
          textoComplemento, fotoPrincipal, urlImagen, procesoDe,
          tienePapeles, papelMasBarato, papelDe, claveCarrito, precioDesde,
          tieneCaras, caraDefault, precioFinal, $ } = window.PE;

  const UNIDAD_LARGA = {
    pieza: 'pieza', ciento: 'ciento (100 piezas)',
    servicio: 'servicio', m2: 'metro cuadrado',
  };

  // El nombre va dentro de un atributo: hay que escapar comillas.
  const escAttr = s => String(s ?? '')
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  /* ---------- SEO dinámico de la ficha ----------
     Google indexa cada producto con su precio, imagen y descripción; ayuda a
     salir en búsquedas y a mostrar resultados enriquecidos. */
  const SITIO = 'https://printexpressweb.com';

  function setMeta(sel, attr, val, content) {
    let m = document.head.querySelector(sel);
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr, val); document.head.appendChild(m); }
    m.setAttribute('content', content);
  }
  function injectJsonLd(id, obj) {
    let s = document.getElementById(id);
    if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = id; document.head.appendChild(s); }
    s.textContent = JSON.stringify(obj);
  }

  function inyectarSEO(p) {
    const url = `${SITIO}/producto?id=${encodeURIComponent(p.id)}`;
    const desc = p.descripcion_corta || p.descripcion ||
      `${p.nombre} — impresión profesional en Print Express, imprenta en Cancún y Leona Vicario.`;
    const img = fotoPrincipal(p) || `${SITIO}/logo.png`;
    const precio = esCotizable(p) ? Number(p.precio) : precioDesde(p);

    let can = document.head.querySelector('link[rel="canonical"]');
    if (!can) { can = document.createElement('link'); can.rel = 'canonical'; document.head.appendChild(can); }
    can.href = url;

    setMeta('meta[name="description"]', 'name', 'description', desc);
    setMeta('meta[property="og:title"]', 'property', 'og:title', `${p.nombre} — Print Express`);
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    setMeta('meta[property="og:type"]', 'property', 'og:type', 'product');
    setMeta('meta[property="og:url"]', 'property', 'og:url', url);
    setMeta('meta[property="og:image"]', 'property', 'og:image', img);

    injectJsonLd('ld-product', {
      '@context': 'https://schema.org', '@type': 'Product',
      name: p.nombre, description: desc, image: img,
      ...(p.sku ? { sku: p.sku } : {}),
      brand: { '@type': 'Brand', name: 'Print Express' },
      category: p.categoria,
      offers: {
        '@type': 'Offer', price: String(precio), priceCurrency: 'MXN',
        availability: 'https://schema.org/InStock', url,
        seller: { '@type': 'Organization', name: 'Print Express' },
      },
    });
    injectJsonLd('ld-bc', {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${SITIO}/` },
        { '@type': 'ListItem', position: 2, name: 'Tienda', item: `${SITIO}/tienda` },
        { '@type': 'ListItem', position: 3, name: p.nombre, item: url },
      ],
    });
  }

  let producto = null;
  let papelSel = ''; // papel elegido en la ficha (id)
  let caraSel = '';  // cara elegida en la ficha (id)
  let cantidad = 1;
  // El catalogo completo hace falta para saber si el carrito ya cubre el
  // grupo que habilita un complemento.
  let catalogoGlobal = [];

  const fallar = msg => {
    $('fichaCargando').hidden = true;
    const e = $('fichaError');
    e.innerHTML = `${msg} <a href="tienda.html">Volver a la tienda</a>`;
    e.hidden = false;
  };

  async function iniciar() {
    const id = new URLSearchParams(location.search).get('id');
    if (!id) return fallar('No se indicó qué producto mostrar.');

    let catalogo;
    try {
      catalogo = await cargarCatalogo();
    } catch (e) {
      console.error('[producto]', e);
      return fallar('No pudimos cargar el producto en este momento.');
    }

    catalogoGlobal = catalogo;
    producto = catalogo.find(p => p.id === id);
    if (!producto) return fallar('Este producto ya no está disponible.');

    inyectarSEO(producto);
    pintar();
    pintarRelacionados(catalogo);
    actualizarPagar(false); // por si ya venia con productos en el carrito
  }

  function pintar() {
    const p = producto;
    const cotizable = esCotizable(p);

    document.title = `${p.nombre} — Print Express`;
    $('migaNombre').textContent = p.nombre;
    $('fichaNombre').textContent = p.nombre;
    $('fichaCategoria').textContent = p.categoria;
    $('fichaSku').textContent = p.sku || '';
    // Foto real si existe; si no, la portada por categoria (misma que la tienda).
    const img0 = fotoPrincipal(p);
    $('fichaImg').innerHTML = img0
      ? `<img src="${img0}" alt="${escAttr(p.nombre)}" loading="lazy">`
      : portadaCategoria(p.categoria);

    // Resumen corto: si el producto aún no tiene ficha, se omite el bloque.
    if (p.descripcion_corta) $('fichaCorta').textContent = p.descripcion_corta;
    else $('fichaCorta').hidden = true;

    $('fichaPrecio').textContent = cotizable ? `Desde ${money(p.precio)}` : money(p.precio);
    $('fichaUnidad').textContent = `/ ${UNIDADES[p.unidad] || p.unidad}`;
    $('fichaVendePor').textContent = UNIDAD_LARGA[p.unidad] || p.unidad;
    $('fichaDigital').hidden = !esDigital(p);

    // Selectores de papel y caras: cambian el precio; por defecto el más barato.
    papelSel = tienePapeles(p) ? papelMasBarato(p).id : '';
    caraSel = tieneCaras(p) ? caraDefault(p).id : '';
    renderOpciones(p);

    if (p.descripcion) {
      $('fichaDesc').textContent = p.descripcion;
      $('fichaDescBloque').hidden = false;
    }

    const incluye = Array.isArray(p.incluye) ? p.incluye : [];
    if (incluye.length) {
      const ul = $('fichaIncluye');
      ul.innerHTML = '';
      incluye.forEach(t => {
        const li = document.createElement('li');
        li.textContent = t;
        ul.appendChild(li);
      });
      $('fichaIncluyeBloque').hidden = false;
    }

    if (p.tiempo_entrega) {
      $('fichaEntrega').textContent = p.tiempo_entrega;
      $('fichaEntregaWrap').hidden = false;
    }
    if (p.nota) {
      $('fichaNota').textContent = p.nota;
      $('fichaNota').hidden = false;
    }

    // Sugerencia de complementos (ej. laminado para tarjetas).
    renderSugerencias(p);

    // Proceso de compra: qué sigue después de pagar (da confianza).
    const proc = procesoDe(p);
    if (proc) {
      $('fichaProcesoTitulo').textContent = proc.titulo;
      const ol = $('fichaProcesoPasos');
      ol.innerHTML = '';
      proc.pasos.forEach(([titulo, detalle]) => {
        const li = document.createElement('li');
        li.className = 'proceso__paso';
        const t = document.createElement('strong');
        t.textContent = titulo;
        const d = document.createElement('span');
        d.textContent = detalle;
        li.append(t, d);
        ol.appendChild(li);
      });
      if (proc.enviar) {
        const e = $('fichaProcesoEnviar');
        e.innerHTML = '<strong>Qué necesitamos de ti:</strong> ' +
          proc.enviar.replace(/[<>]/g, '');
        e.hidden = false;
      }
      $('fichaProceso').hidden = false;
    }

    // Minimo sugerido: se informa, no se bloquea.
    if (p.minimo_piezas > 0 && !esCotizable(p)) {
      const av = $('fichaAviso');
      av.textContent = `Pedido mínimo sugerido: ${p.minimo_piezas} piezas (${money(p.minimo_piezas * p.precio)}).`;
      av.hidden = false;
    }

    // Se cotiza cuando el precio depende de las medidas (m2) o cuando el
    // producto no se vende suelto (instalacion: va junto con la lona).
    if (cotizable) {
      $('fichaCantWrap').hidden = true;
      const btn = $('fichaAgregar');
      btn.textContent = 'Solicitar cotización';
      btn.className = 'btn btn--outline';
      btn.addEventListener('click', () => {
        location.href = `tienda.html?cotizar=${encodeURIComponent(p.id)}`;
      });
      // El aviso depende del tipo de cotización (no todo es lona).
      const av = $('fichaAviso');
      if (!p.solo_cotizacion) {
        av.textContent = 'Este trabajo se cobra por metro cuadrado, así que el precio final depende de tus medidas.';
      } else if (p.categoria === 'Desarrollo web') {
        av.textContent = 'Cada sitio web se cotiza a tu medida. Cuéntanos qué necesitas y te enviamos una propuesta.';
        btn.textContent = 'Solicitar propuesta';
      } else if (p.categoria === 'Gran formato') {
        av.textContent = 'Este servicio de instalación se cotiza junto con tu lona, según tus medidas.';
      } else {
        av.textContent = 'Este servicio se cotiza a tu medida. Cuéntanos qué necesitas.';
      }
      av.hidden = false;
    } else if (esComplemento(p) && !complementoDisponible(p, catalogoGlobal)) {
      // Complemento sin su producto principal en el carrito.
      $('fichaCantWrap').hidden = true;
      const btn = $('fichaAgregar');
      btn.textContent = 'Elige primero tu invitación';
      btn.className = 'btn btn--outline';
      btn.addEventListener('click', () => { location.href = 'tienda.html'; });
      const av = $('fichaAviso');
      av.textContent = textoComplemento(p);
      av.hidden = false;
    } else {
      $('fichaMenos').addEventListener('click', () => setCantidad(cantidad - 1));
      $('fichaMas').addEventListener('click', () => setCantidad(cantidad + 1));
      $('fichaAgregar').addEventListener('click', agregar);
    }

    $('fichaCargando').hidden = true;
    $('fichaGrid').hidden = false;
  }

  /* ---------- Sugerencia de complementos ----------
     Si este producto es "padre" de un grupo (ej. tarjetas), se recomiendan
     sus complementos (ej. laminados) con enlace a su ficha. El complemento se
     agrega desde su propia ficha una vez que la tarjeta está en el carrito. */
  function renderSugerencias(p) {
    const cont = $('fichaSugerencias');
    if (!cont) return;
    const grupo = p.grupo_complemento;
    const comps = grupo
      ? catalogoGlobal.filter(x => x.complemento_de === grupo && x.id !== p.id)
      : [];
    if (!comps.length) { cont.hidden = true; return; }

    const nombreCorto = n => String(n).split(/\s*[(—]/)[0].trim();
    cont.innerHTML = `<p class="sug__titulo">✨ Dale un plus a tu pedido</p>`;
    const ul = document.createElement('ul');
    ul.className = 'sug__lista';
    comps.forEach(c => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'sug__item';
      a.href = `producto.html?id=${encodeURIComponent(c.id)}`;
      a.innerHTML =
        `<span class="sug__nombre">${escAttr(nombreCorto(c.nombre))}</span>` +
        `<span class="sug__precio">+${money(c.precio)}</span>`;
      li.appendChild(a);
      ul.appendChild(li);
    });
    cont.appendChild(ul);
    const nota = document.createElement('p');
    nota.className = 'sug__nota';
    nota.textContent = 'Agrega primero este producto y luego el complemento desde su ficha.';
    cont.appendChild(nota);
    cont.hidden = false;
  }

  function setCantidad(n) {
    cantidad = Math.min(Math.max(1, n), 999);
    $('fichaCant').textContent = cantidad;
  }

  /* ---------- Selectores de papel y caras ---------- */
  // Recalcula el precio mostrado con la combinación elegida.
  function refrescarPrecio(p) {
    $('fichaPrecio').textContent = money(precioFinal(p, papelSel, caraSel));
  }

  // Crea un grupo de chips; al elegir, guarda la opción y refresca el precio.
  function grupoChips(p, cont, titulo, opciones, valorSel, onPick, etiqueta) {
    if (!cont) return;
    if (!opciones || !opciones.length) { cont.hidden = true; return; }
    cont.innerHTML = `<span class="ficha__papel-lbl">${titulo}</span>`;
    const wrap = document.createElement('div');
    wrap.className = 'papel-chips';
    opciones.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'papel-chip' + (o.id === valorSel() ? ' is-sel' : '');
      b.dataset.op = o.id;
      b.innerHTML = `<span>${o.label}</span>${etiqueta(o) ? `<small>${etiqueta(o)}</small>` : ''}`;
      b.addEventListener('click', () => {
        onPick(o.id);
        wrap.querySelectorAll('.papel-chip').forEach((c) =>
          c.classList.toggle('is-sel', c.dataset.op === o.id));
        refrescarPrecio(p);
      });
      wrap.appendChild(b);
    });
    cont.appendChild(wrap);
    cont.hidden = false;
  }

  function renderOpciones(p) {
    // Papel (ordenado del más barato al más caro), con su precio.
    grupoChips(
      p, $('fichaPapel'), 'Elige el papel',
      tienePapeles(p) ? [...p.papeles].sort((a, b) => Number(a.precio) - Number(b.precio)) : [],
      () => papelSel, (id) => { papelSel = id; },
      (o) => money(o.precio),
    );
    // Caras (doble / una sola). La etiqueta muestra el precio combinado.
    grupoChips(
      p, $('fichaCaras'), 'Impresión',
      tieneCaras(p) ? p.caras : [],
      () => caraSel, (id) => { caraSel = id; },
      (o) => money(precioFinal(p, papelSel, o.id)),
    );
    refrescarPrecio(p);
  }

  function agregar() {
    const c = leerCarrito();
    const clave = claveCarrito(producto.id, papelSel, caraSel);
    c[clave] = (c[clave] || 0) + cantidad;
    guardarCarrito(c);

    const btn = $('fichaAgregar');
    btn.textContent = `✓ Agregado (${c[clave]})`;
    btn.disabled = true;
    setTimeout(() => {
      btn.textContent = 'Agregar al pedido';
      btn.disabled = false;
    }, 1200);

    actualizarPagar(true); // muestra/actualiza el boton flotante y lo resalta
  }

  // Boton flotante "Ir a pagar": visible solo cuando hay algo en el carrito.
  function actualizarPagar(resaltar) {
    const f = $('fabPagar');
    if (!f) return;
    const { total, piezas } = detallarCarrito(catalogoGlobal);
    f.hidden = piezas === 0;
    if (piezas === 0) return;
    $('fabPagarBadge').textContent = piezas;
    $('fabPagarTotal').textContent = money(total);
    if (resaltar) {
      f.classList.remove('is-bump');
      void f.offsetWidth;
      f.classList.add('is-bump');
    }
  }

  /* Otros productos de la misma categoria, para no dejar la ficha sin salida. */
  function pintarRelacionados(catalogo) {
    const otros = catalogo
      .filter(p => p.categoria === producto.categoria && p.id !== producto.id)
      .slice(0, 4);
    if (!otros.length) return;

    $('relCategoria').textContent = producto.categoria;
    const grid = $('relacionados');
    grid.innerHTML = '';

    otros.forEach(p => {
      const a = document.createElement('a');
      a.className = 'prod prod--enlace';
      a.href = `producto.html?id=${encodeURIComponent(p.id)}`;
      a.innerHTML = `
        <span class="prod__cat">${p.categoria}</span>
        <h3 class="prod__nombre">${p.nombre}</h3>
        <div class="prod__pie">
          <div class="prod__precio-wrap">
            <span class="prod__precio">${esCotizable(p) ? 'Desde ' : ''}${money(p.precio)}</span>
            <span class="prod__unidad">/ ${UNIDADES[p.unidad] || p.unidad}</span>
          </div>
        </div>`;
      grid.appendChild(a);
    });
    $('relacionadosBloque').hidden = false;
  }

  document.addEventListener('DOMContentLoaded', () => {
    if ($('fichaGrid')) iniciar();
  });
})();
