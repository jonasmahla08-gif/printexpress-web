/* ==============================================
   PRINT EXPRESS — Pagina de pago
   Resumen del pedido, datos de entrega y cobro con Stripe
   ============================================== */
(() => {
  const { money, esDigital, cargarCatalogo, detallarCarrito,
          leerCarrito, guardarCarrito, $ } = window.PE;

  // Zonas de envío: se leen del servidor (se administran en la suite). Con
  // respaldo por si el endpoint falla.
  let zonasWeb = [];
  const norm = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const enZona = loc => zonasWeb.some(z => norm(z.nombre) === norm(loc));
  const precioEnvio = loc => { const z = zonasWeb.find(x => norm(x.nombre) === norm(loc)); return z ? Number(z.precio) : 0; };
  const nombresZonas = () => zonasWeb.map(z => z.nombre).join(', ');

  async function cargarZonas() {
    try {
      const r = await fetch('/api/config-tienda');
      const d = await r.json();
      if (Array.isArray(d.zonas) && d.zonas.length) zonasWeb = d.zonas;
    } catch { /* usa respaldo */ }
    if (!zonasWeb.length) {
      zonasWeb = [
        { nombre: 'Leona Vicario', precio: 20 }, { nombre: 'Alfredo V. Bonfil', precio: 30 },
        { nombre: 'Cancún', precio: 60 }, { nombre: 'Puerto Morelos', precio: 70 },
      ];
    }
    const sel = $('checkoutLocalidad');
    if (sel) {
      const actual = sel.value;
      sel.innerHTML =
        '<option value="">Elige tu localidad…</option>' +
        zonasWeb.map(z => `<option value="${z.nombre}">${z.nombre}</option>`).join('') +
        '<option value="__fuera__">Otra localidad</option>';
      sel.value = actual;
    }
  }

  let catalogo = [];
  let pedido = null;   // resultado de detallarCarrito

  /* ---------- Arranque ---------- */
  async function iniciar() {
    // Si el carrito esta vacio no tiene caso cargar nada.
    if (!Object.keys(leerCarrito()).length) return mostrarVacio();

    try {
      catalogo = await cargarCatalogo();
    } catch (e) {
      console.error('[pago]', e);
      $('pagoCargando').textContent =
        'No pudimos cargar tu pedido. Revisa tu conexión y recarga la página.';
      return;
    }

    pedido = detallarCarrito(catalogo);
    if (!pedido.piezas) return mostrarVacio();

    $('pagoCargando').hidden = true;
    await cargarZonas();

    $('pagoGrid').hidden = false;

    // Si el pedido es solo digital, el paso de entrega no existe:
    // se renumera "Indicaciones" para que la secuencia no salte.
    $('bloqueEntrega').hidden = !pedido.requiereEntrega;
    $('numNotas').textContent = pedido.requiereEntrega ? '3' : '2';

    pintarResumen();
    revisarEntrega();
  }

  function mostrarVacio() {
    $('pagoCargando').hidden = true;
    $('pagoGrid').hidden = true;
    $('pagoVacio').hidden = false;
  }

  /* ---------- Resumen ---------- */
  function pintarResumen() {
    const lista = $('pagoLista');
    lista.innerHTML = '';

    pedido.lineas.forEach(l => {
      const li = document.createElement('li');
      li.className = 'pago-linea';
      li.innerHTML = `
        <div class="pago-linea__info">
          <strong>${l.nombre}</strong>
          <small>${money(l.precio)} × ${l.cantidad}${l.papelLabel ? ' · ' + l.papelLabel : ''}${l.caraLabel ? ' · ' + l.caraLabel : ''}${esDigital(l) ? ' · Digital' : ''}</small>
        </div>
        <div class="pago-linea__der">
          <span class="pago-linea__importe">${money(l.importe)}</span>
          <button class="pago-linea__quitar" aria-label="Quitar ${l.nombre}">Quitar</button>
        </div>`;

      li.querySelector('.pago-linea__quitar').addEventListener('click', () => {
        const c = leerCarrito();
        delete c[l.clave];
        guardarCarrito(c);
        pedido = detallarCarrito(catalogo);
        if (!pedido.piezas) return mostrarVacio();
        $('bloqueEntrega').hidden = !pedido.requiereEntrega;
        $('numNotas').textContent = pedido.requiereEntrega ? '3' : '2';
        pintarResumen();
        revisarEntrega();
      });

      lista.appendChild(li);
    });

    pintarTotales();
  }

  // Subtotal de producto + envío por zona = total. Se vuelve a calcular cada
  // vez que el cliente elige o cambia su localidad.
  function pintarTotales() {
    const loc = pedido.requiereEntrega ? $('checkoutLocalidad').value : '';
    const envio = pedido.requiereEntrega ? precioEnvio(loc) : 0;

    $('pagoSubtotal').textContent = money(pedido.total);
    if (!pedido.requiereEntrega) {
      $('pagoEnvio').textContent = 'Por correo · gratis';
    } else if (!loc) {
      $('pagoEnvio').textContent = 'Elige tu localidad';
    } else {
      $('pagoEnvio').textContent = money(envio);
    }
    $('pagoTotal').textContent = money(pedido.total + envio);
  }

  /* ---------- Zona de cobertura ---------- */
  function revisarEntrega() {
    const aviso = $('zonaAviso');
    const btn = $('btnPagar');

    // El envío depende de la localidad: recalcula el total en cada cambio.
    pintarTotales();

    if (!pedido.requiereEntrega) {
      aviso.className = 'zona-aviso zona-aviso--ok';
      aviso.textContent = '✓ Pedido digital: lo entregamos por correo a todo México.';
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

    if (!enZona(loc)) {
      aviso.className = 'zona-aviso zona-aviso--bloqueo';
      aviso.innerHTML =
        'Todavía no entregamos productos físicos fuera de ' + nombresZonas() + '.<br>' +
        '<a href="https://wa.me/529981005174?text=Hola,%20quiero%20un%20env%C3%ADo%20fuera%20de%20su%20zona" ' +
        'target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y buscamos una opción de envío, ' +
        'o deja solo los productos digitales.';
      aviso.hidden = false;
      btn.disabled = true;
      return;
    }

    aviso.className = 'zona-aviso zona-aviso--ok';
    aviso.textContent = `✓ Entregamos en ${loc}.`;
    aviso.hidden = false;
    btn.disabled = false;
  }

  /* ---------- Cobro ---------- */
  async function pagar() {
    const err = $('checkoutError');
    const btn = $('btnPagar');
    err.hidden = true;

    const nombre = $('checkoutNombre').value.trim();
    const email = $('checkoutEmail').value.trim();
    const telefono = $('checkoutTel').value.trim();

    const falla = msg => { err.textContent = msg; err.hidden = false;
                           err.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

    if (nombre.length < 2) return falla('Ingresa tu nombre.');
    if (telefono.replace(/\D/g, '').length < 10) {
      return falla('Escribe un teléfono de 10 dígitos: por ahí coordinamos tu trabajo.');
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return falla('El correo no es válido.');

    const localidad = pedido.requiereEntrega ? $('checkoutLocalidad').value : '';
    const direccion = pedido.requiereEntrega ? $('checkoutDireccion').value.trim() : '';

    if (pedido.requiereEntrega) {
      if (!enZona(localidad)) {
        return falla('Elige una localidad dentro de nuestra zona de entrega.');
      }
      if (direccion.length < 8) return falla('Escribe la dirección de entrega.');
    }

    // Papel y cara viajan como id; el servidor decide el precio (nunca el navegador).
    const items = pedido.lineas.map(l => ({ id: l.id, papel: l.papel, cara: l.cara, cantidad: l.cantidad }));

    btn.disabled = true;
    btn.textContent = 'Conectando con Stripe…';
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items, nombre, email, telefono, localidad, direccion,
          notas: $('checkoutNotas').value.trim()
        })
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'No se pudo iniciar el pago.');
      // El carrito se limpia al volver con pago=ok, no antes:
      // si el cliente cancela, no queremos que pierda su pedido.
      window.location.href = data.url;
    } catch (e) {
      falla(e.message);
      btn.disabled = false;
      btn.textContent = 'Pagar con tarjeta';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('pagoGrid')) return;
    $('btnPagar').addEventListener('click', pagar);
    $('checkoutLocalidad').addEventListener('change', revisarEntrega);
    iniciar();
  });
})();
