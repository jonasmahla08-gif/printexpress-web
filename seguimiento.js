/* ==============================================
   PRINT EXPRESS — Seguimiento de pedido
   Consulta publica contra /api/estado-pedido.

   Todo lo que llega del servidor se pinta con textContent, nunca
   con innerHTML: las notas las escribe la suite y no tienen por
   que poder inyectar HTML en la pagina del cliente.
   ============================================== */
(() => {
  const { money, $ } = window.PE;

  const WA = 'https://wa.me/529981005174';

  const fechaLarga = iso => {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  /* ---------- Mensaje segun donde va el pedido ---------- */
  const RESUMEN = {
    pago:        'Recibimos tu pago. Ya estamos preparando tu pedido.',
    recibido:    'Tu pedido está anotado y entró a la fila de producción.',
    informacion: 'Necesitamos afinar un detalle contigo para poder avanzar.',
    produccion:  'Tu trabajo se está imprimiendo.',
    enviado:     'Tu pedido ya va en camino.',
    entregado:   'Tu pedido fue entregado. ¡Gracias por tu compra!'
  };

  /* ---------- Pintado del resultado ---------- */
  function pintar(d) {
    $('resFolio').textContent = d.folio;
    $('resSaludo').textContent = d.cliente
      ? `Hola, ${d.cliente}`
      : 'Tu pedido';

    // El total puede no venir (pedidos de mostrador sin captura de importe).
    const hayTotal = typeof d.total === 'number' && d.total > 0;
    $('resTotalWrap').hidden = !hayTotal;
    if (hayTotal) $('resTotal').textContent = money(d.total);

    const actual = d.pasos[d.pasoActual];
    $('resEstado').textContent = (actual && RESUMEN[actual.id]) || '';

    /* ---- Escalera de pasos ---- */
    const ol = $('resPasos');
    ol.innerHTML = '';
    d.pasos.forEach((paso, i) => {
      // La ultima vez que se publico este paso, para poder fecharlo.
      const marca = [...d.historial].reverse().find(h => h.estado === paso.id);

      const li = document.createElement('li');
      li.className = 'paso' +
        (i < d.pasoActual ? ' paso--hecho' : '') +
        (i === d.pasoActual ? ' paso--actual' : '');

      const punto = document.createElement('span');
      punto.className = 'paso__punto';
      punto.setAttribute('aria-hidden', 'true');

      const cuerpo = document.createElement('div');
      const label = document.createElement('p');
      label.className = 'paso__label';
      label.textContent = paso.label;
      cuerpo.appendChild(label);

      if (marca && i <= d.pasoActual) {
        const f = document.createElement('p');
        f.className = 'paso__fecha';
        f.textContent = fechaLarga(marca.fecha);
        cuerpo.appendChild(f);
      }

      if (i === d.pasoActual) {
        li.setAttribute('aria-current', 'step');
      }

      li.appendChild(punto);
      li.appendChild(cuerpo);
      ol.appendChild(li);
    });

    /* ---- Constancia de entrega ---- */
    const entrega = $('resEntrega');
    if (d.entrega) {
      // Sin punto final: la fecha en es-MX ya termina en "p. m."
      $('resEntregaTxt').textContent =
        (d.entrega.recibio ? `Recibió: ${d.entrega.recibio}. ` : '') +
        `Entregado el ${fechaLarga(d.entrega.fecha)}`;
      entrega.hidden = false;
    } else {
      entrega.hidden = true;
    }

    /* ---- Bitacora: solo aporta si hay notas o mas de un aviso ---- */
    const conNota = d.historial.filter(h => h.nota);
    const vale = conNota.length > 0 || d.historial.length > 1;
    const wrap = $('resBitacoraWrap');
    wrap.hidden = !vale;

    if (vale) {
      const ul = $('resBitacora');
      ul.innerHTML = '';
      [...d.historial].reverse().forEach(h => {
        const li = document.createElement('li');
        li.className = 'bitacora__item';

        const cab = document.createElement('p');
        cab.className = 'bitacora__cab';
        const et = document.createElement('strong');
        et.textContent = h.label;
        const fe = document.createElement('span');
        fe.textContent = fechaLarga(h.fecha);
        cab.appendChild(et);
        cab.appendChild(fe);
        li.appendChild(cab);

        if (h.nota) {
          const n = document.createElement('p');
          n.className = 'bitacora__nota';
          n.textContent = h.nota;
          li.appendChild(n);
        }
        ul.appendChild(li);
      });
    }

    // El enlace de WhatsApp lleva el folio: ahorra la primera pregunta.
    $('resWa').href =
      `${WA}?text=${encodeURIComponent(`Hola, tengo una duda sobre mi pedido ${d.folio}.`)}`;

    $('seguiRes').hidden = false;
    $('seguiRes').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* ---------- Consulta ---------- */
  async function consultar(e) {
    e.preventDefault();

    const err = $('seguiError');
    const btn = $('seguiBtn');
    const folio = $('seguiFolio').value.trim().toUpperCase();
    const tel4 = $('seguiTel').value.replace(/\D/g, '');

    err.hidden = true;
    $('seguiRes').hidden = true;

    const falla = msg => {
      err.textContent = msg;
      err.hidden = false;
    };

    if (!folio) return falla('Escribe el folio de tu pedido.');
    if (tel4.length !== 4) return falla('Escribe los últimos 4 dígitos de tu teléfono.');

    btn.disabled = true;
    btn.textContent = 'Consultando…';
    try {
      const r = await fetch('/api/estado-pedido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folio, tel4 })
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'No pudimos consultar tu pedido.');
      pintar(data);
    } catch (e2) {
      falla(e2.message === 'Failed to fetch'
        ? 'No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.'
        : e2.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Consultar mi pedido';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = $('seguiForm');
    if (!form) return;
    form.addEventListener('submit', consultar);

    // El telefono es solo digitos: evita el error antes de mandarlo.
    $('seguiTel').addEventListener('input', ev => {
      ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 4);
    });

    // La suite manda el enlace con ?folio=; asi el cliente solo pone su telefono.
    const folio = new URLSearchParams(location.search).get('folio');
    if (folio) {
      $('seguiFolio').value = folio.toUpperCase();
      $('seguiTel').focus();
    }
  });
})();
