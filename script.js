/* ==============================================
   PRINT EXPRESS — Scripts
   WhatsApp form + Email + Validation
   ============================================== */
document.addEventListener('DOMContentLoaded', () => {

  /* ---- Mobile menu ---- */
  const burger = document.getElementById('burger');
  const nav = document.getElementById('mainNav');

  burger.addEventListener('click', () => {
    const open = burger.classList.toggle('is-open');
    nav.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', open);
  });

  nav.querySelectorAll('.header__link').forEach(link => {
    link.addEventListener('click', () => {
      burger.classList.remove('is-open');
      nav.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
    });
  });

  /* ---- Header shadow ---- */
  const header = document.getElementById('header');
  const onScroll = () => header.classList.toggle('header--scrolled', window.scrollY > 50);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---- Scroll reveal ---- */
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('[data-reveal]').forEach(el => observer.observe(el));

  /* ---- File input label ---- */
  const fileInput = document.getElementById('archivo');
  const fileLabel = document.getElementById('fileLabel');
  if (fileInput) fileInput.addEventListener('change', () => {
    const name = fileInput.files[0]?.name;
    if (name) {
      fileLabel.querySelector('.form__file-name').textContent = name;
      fileLabel.style.borderColor = 'var(--yellow)';
      fileLabel.style.color = 'var(--yellow)';
    }
  });

  /* ---- Smooth scroll with offset ---- */
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', e => {
      e.preventDefault();
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        const offset = header.offsetHeight + 16;
        window.scrollTo({
          top: target.getBoundingClientRect().top + window.scrollY - offset,
          behavior: 'smooth'
        });
      }
    });
  });

  /* ==================================================
     FORM: Validation + WhatsApp + Email
     ================================================== */

  const form = document.getElementById('contactForm');
  const nombreInput = document.getElementById('nombre');
  const servicioSelect = document.getElementById('servicio');
  const mensajeInput = document.getElementById('mensaje');
  const errorNombre = document.getElementById('errorNombre');
  const errorMensaje = document.getElementById('errorMensaje');
  const btnWhatsApp = document.getElementById('btnWhatsApp');
  const btnEmail = document.getElementById('btnEmail');

  // --- Validation ---
  function validate() {
    let valid = true;

    // Clear previous errors
    nombreInput.classList.remove('is-error');
    mensajeInput.classList.remove('is-error');
    errorNombre.classList.remove('is-shown');
    errorMensaje.classList.remove('is-shown');

    if (!nombreInput.value.trim()) {
      nombreInput.classList.add('is-error');
      errorNombre.classList.add('is-shown');
      valid = false;
    }

    if (!mensajeInput.value.trim()) {
      mensajeInput.classList.add('is-error');
      errorMensaje.classList.add('is-shown');
      valid = false;
    }

    return valid;
  }

  // Clear error on typing
  if (nombreInput) nombreInput.addEventListener('input', () => {
    nombreInput.classList.remove('is-error');
    errorNombre.classList.remove('is-shown');
  });
  if (mensajeInput) mensajeInput.addEventListener('input', () => {
    mensajeInput.classList.remove('is-error');
    errorMensaje.classList.remove('is-shown');
  });

  // --- Get form data ---
  function getFormData() {
    return {
      nombre: nombreInput.value.trim(),
      servicio: servicioSelect.value,
      mensaje: mensajeInput.value.trim()
    };
  }

  // --- Send to WhatsApp ---
  function sendWhatsApp() {
    if (!validate()) return;

    const { nombre, servicio, mensaje } = getFormData();

    const text = `Hola Print Express, mi nombre es ${nombre}, busco cotización de ${servicio}. Mensaje: ${mensaje}`;
    const encoded = encodeURIComponent(text);
    const url = `https://wa.me/529981005174?text=${encoded}`;

    window.open(url, '_blank');
  }

  // --- Send to Email ---
  function sendEmail() {
    if (!validate()) return;

    const { nombre, servicio, mensaje } = getFormData();

    const subject = encodeURIComponent(`Cotización - ${servicio} | ${nombre}`);
    const body = encodeURIComponent(
      `Hola Print Express,\n\nMi nombre es ${nombre}.\nServicio de interés: ${servicio}\n\n${mensaje}\n\nQuedo atento a su respuesta.\nSaludos.`
    );
    const url = `mailto:jonasmahla08@gmail.com?subject=${subject}&body=${body}`;

    window.location.href = url;
  }

  /* ---- Portfolio → cotizar ---- */
  document.querySelectorAll('.masonry__item[data-servicio]').forEach(item => {
    item.querySelector('.masonry__ov').addEventListener('click', () => {
      const servicio = item.dataset.servicio;
      servicioSelect.value = servicio;
      const contacto = document.getElementById('contacto');
      const offset = header.offsetHeight + 16;
      window.scrollTo({ top: contacto.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
      setTimeout(() => nombreInput.focus(), 600);
    });
  });

  // --- Event listeners ---

  // WhatsApp button (submit)
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    sendWhatsApp();
  });

  // Email button
  if (btnEmail) btnEmail.addEventListener('click', () => {
    sendEmail();
  });

  /* ================================================================
     DISTINGUIDO — NFC Loyalty Panel
  ================================================================ */
  (function () {
    const STORE   = 'pe_distinguido';
    const PIN_KEY = 'pe_admin_pin';
    const DEFAULT_PIN = '4321';

    function db()        { return JSON.parse(localStorage.getItem(STORE) || '{"cards":{},"counter":0}'); }
    function save(data)  { localStorage.setItem(STORE, JSON.stringify(data)); }
    function adminPin()  { return localStorage.getItem(PIN_KEY) || DEFAULT_PIN; }

    // Returns the card's client number, assigning one if it doesn't have it yet
    function clientNumber(uid) {
      const data = db();
      const card = data.cards[uid];
      if (!card) return '—';
      if (!card.clientNumber) {
        data.counter = (data.counter || 0) + 1;
        card.clientNumber = 'PE-' + String(data.counter).padStart(4, '0');
        save(data);
      }
      return card.clientNumber;
    }

    let currentUID = null;

    const vScan    = document.getElementById('distScanView');
    const vDash    = document.getElementById('distDashboard');
    const vReg     = document.getElementById('distRegister');
    const vPending = document.getElementById('distPending');
    const vAdmin   = document.getElementById('distAdmin');

    function showView(v) {
      [vScan, vDash, vReg, vPending, vAdmin].forEach(el => { if (el) el.hidden = true; });
      if (v) v.hidden = false;
    }

    /* ---- NFC ---- */
    async function startScan(onRead) {
      if (!('NDEFReader' in window)) {
        alert('Tu dispositivo no soporta Web NFC.\nUsa Chrome en Android con HTTPS.');
        return;
      }
      const hint = document.getElementById('distHint');
      try {
        const ctrl   = new AbortController();
        const reader = new NDEFReader();
        await reader.scan({ signal: ctrl.signal });
        if (hint) { hint.textContent = 'Listo — acerca la tarjeta…'; hint.classList.add('dist__hint--scanning'); }
        reader.addEventListener('reading', ({ serialNumber }) => {
          ctrl.abort();
          if (hint) { hint.classList.remove('dist__hint--scanning'); hint.textContent = 'Acerca tu tarjeta al lector NFC de tu dispositivo'; }
          onRead(serialNumber.toUpperCase());
        }, { once: true });
      } catch (e) {
        if (e.name !== 'AbortError') {
          if (hint) hint.classList.remove('dist__hint--scanning');
          alert('Error NFC: ' + e.message);
        }
      }
    }

    /* ---- Client scan ---- */
    const btnScan = document.getElementById('distScanBtn');
    if (btnScan) btnScan.addEventListener('click', () => {
      startScan(uid => {
        currentUID = uid;
        const data = db();
        if (data.cards[uid]) {
          if (data.cards[uid].approved) {
            renderDashboard(data.cards[uid]);
            showView(vDash);
          } else {
            showView(vPending);
          }
        } else {
          showView(vReg);
        }
      });
    });

    /* ---- Dashboard ---- */
    function renderDashboard(card) {
      const name = card.name || 'Cliente';
      document.getElementById('distClientName').textContent = '¡Hola, ' + name + '!';
      document.getElementById('distAvatar').textContent = name.charAt(0).toUpperCase();
      document.getElementById('distClientNum').textContent = card.clientNumber ? 'N.º ' + card.clientNumber : '';

      const freeList  = document.getElementById('distFreeList');
      const noFree    = document.getElementById('distNoFree');
      freeList.innerHTML = '';
      const available = (card.freeServices || []).filter(s => !s.redeemed);
      if (available.length) {
        noFree.hidden = true;
        available.forEach(s => {
          const li = document.createElement('li');
          li.className = 'dist__free-item';
          li.innerHTML = `<span class="dist__free-badge">★</span><span>${s.service}</span><small>${s.earnedAt}</small>`;
          freeList.appendChild(li);
        });
      } else {
        noFree.hidden = false;
      }

      const pList    = document.getElementById('distPurchaseList');
      const noPurch  = document.getElementById('distNoPurchases');
      pList.innerHTML = '';
      const purchases = (card.purchases || []).slice().reverse();
      if (purchases.length) {
        noPurch.hidden = true;
        purchases.forEach(p => {
          const li = document.createElement('li');
          li.className = 'dist__purchase-item';
          li.innerHTML = `<span>${p.service}</span>${p.amount ? `<span class="dist__amount">$${p.amount}</span>` : ''}<small>${p.date}</small>`;
          pList.appendChild(li);
        });
      } else {
        noPurch.hidden = false;
      }
    }

    const btnBack = document.getElementById('distBackBtn');
    if (btnBack) btnBack.addEventListener('click', () => showView(vScan));

    /* ---- Register ---- */
    const regForm = document.getElementById('distRegForm');
    if (regForm) regForm.addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('distRegNombre').value.trim();
      if (!name || !currentUID) return;
      const data = db();
      data.counter = (data.counter || 0) + 1;
      data.cards[currentUID] = {
        name,
        clientNumber: 'PE-' + String(data.counter).padStart(4, '0'),
        email: document.getElementById('distRegEmail').value.trim(),
        phone: document.getElementById('distRegTel').value.trim(),
        registeredAt: new Date().toISOString().slice(0, 10),
        purchases: [],
        freeServices: []
      };
      save(data);
      regForm.reset();
      showView(vPending);
    });

    const btnRegBack     = document.getElementById('distRegBack');
    const btnPendingBack = document.getElementById('distPendingBack');
    if (btnRegBack)     btnRegBack.addEventListener('click', () => showView(vScan));
    if (btnPendingBack) btnPendingBack.addEventListener('click', () => showView(vScan));

    /* ---- Admin: auth ---- */
    const btnAdminLink   = document.getElementById('distAdminLink');
    const btnAdminCancel = document.getElementById('distAdminCancel');
    const btnAdminLogin  = document.getElementById('distAdminLoginBtn');
    const btnLogout      = document.getElementById('distAdminLogout');

    if (btnAdminLink)   btnAdminLink.addEventListener('click', () => showView(vAdmin));
    if (btnAdminCancel) btnAdminCancel.addEventListener('click', () => showView(vScan));

    if (btnAdminLogin) btnAdminLogin.addEventListener('click', () => {
      const err = document.getElementById('distPinError');
      if (document.getElementById('distAdminPin').value === adminPin()) {
        document.getElementById('distAdminLogin').hidden = true;
        document.getElementById('distAdminPanel').hidden = false;
        err.hidden = true;
      } else {
        err.hidden = false;
      }
    });

    if (btnLogout) btnLogout.addEventListener('click', () => {
      document.getElementById('distAdminPin').value = '';
      document.getElementById('distAdminLogin').hidden = false;
      document.getElementById('distAdminPanel').hidden = true;
      document.getElementById('distAdminClientInfo').hidden = true;
      showView(vScan);
    });

    /* ---- Admin: scan client card ---- */
    const btnAdminScan = document.getElementById('distAdminScanBtn');
    if (btnAdminScan) btnAdminScan.addEventListener('click', () => {
      startScan(uid => {
        currentUID = uid;
        const data = db();
        const card  = data.cards[uid];
        const name  = card ? card.name : '(Tarjeta no registrada)';
        document.getElementById('distAdminClientName').textContent = name;
        document.getElementById('distAdminClientNum').textContent = card ? clientNumber(uid) : '— — — —';
        document.getElementById('distAdminUID').textContent = uid;
        document.getElementById('distAdminClientInfo').hidden = false;
        renderAdminLists(uid);
      });
    });

    function updateApprovalBar(approved) {
      const status = document.getElementById('distApprovalStatus');
      const btn    = document.getElementById('distApproveBtn');
      if (status) { status.textContent = approved ? '● Aprobada' : '● Pendiente'; status.className = 'dist__approval-status' + (approved ? ' dist__approval-status--ok' : ''); }
      if (btn)    btn.textContent = approved ? 'Revocar aprobación' : 'Aprobar tarjeta';
    }

    const btnApprove = document.getElementById('distApproveBtn');
    if (btnApprove) btnApprove.addEventListener('click', () => {
      if (!currentUID) return;
      const data = db();
      if (!data.cards[currentUID]) return;
      data.cards[currentUID].approved = !data.cards[currentUID].approved;
      save(data);
      updateApprovalBar(data.cards[currentUID].approved);
    });

    function renderAdminLists(uid) {
      const data = db();
      const card = data.cards[uid];

      updateApprovalBar(card ? !!card.approved : false);

      const pl = document.getElementById('distAdminPurchaseList');
      pl.innerHTML = '';
      (card ? card.purchases : []).slice().reverse().forEach(p => {
        const li = document.createElement('li');
        li.className = 'dist__admin-list-item';
        li.innerHTML = `<span>${p.service}</span>${p.amount ? `<span class="dist__amount">$${p.amount}</span>` : ''}${p.note ? `<small>${p.note}</small>` : ''}<small style="margin-left:auto">${p.date}</small>`;
        pl.appendChild(li);
      });

      const fl = document.getElementById('distAdminFreeList');
      fl.innerHTML = '';
      (card ? card.freeServices : []).forEach(s => {
        const li = document.createElement('li');
        li.className = 'dist__admin-list-item' + (s.redeemed ? ' redeemed' : '');
        li.innerHTML = `<span>${s.service}</span><small>${s.earnedAt}</small>`;
        if (!s.redeemed) {
          const btn = document.createElement('button');
          btn.className = 'dist__redeem-btn';
          btn.textContent = 'Canjear';
          btn.addEventListener('click', () => {
            const d = db();
            const item = d.cards[uid].freeServices.find(x => x.id === s.id);
            if (item) { item.redeemed = true; save(d); renderAdminLists(uid); }
          });
          li.appendChild(btn);
        } else {
          li.insertAdjacentHTML('beforeend', '<small style="color:rgba(255,255,255,.3);margin-left:auto">Canjeado</small>');
        }
        fl.appendChild(li);
      });
    }

    /* ---- Admin: add purchase ---- */
    const addPurchaseForm = document.getElementById('distAddPurchaseForm');
    if (addPurchaseForm) addPurchaseForm.addEventListener('submit', e => {
      e.preventDefault();
      if (!currentUID) return;
      const data = db();
      if (!data.cards[currentUID]) { alert('Tarjeta no registrada aún.'); return; }
      data.cards[currentUID].purchases.push({
        id: Date.now().toString(),
        date: new Date().toISOString().slice(0, 10),
        service: document.getElementById('apService').value.trim(),
        amount: document.getElementById('apAmount').value ? parseFloat(document.getElementById('apAmount').value) : null,
        note: document.getElementById('apNote').value.trim()
      });
      save(data);
      addPurchaseForm.reset();
      renderAdminLists(currentUID);
    });

    /* ---- Admin: grant free service ---- */
    const addFreeForm = document.getElementById('distAddFreeForm');
    if (addFreeForm) addFreeForm.addEventListener('submit', e => {
      e.preventDefault();
      if (!currentUID) return;
      const data = db();
      if (!data.cards[currentUID]) { alert('Tarjeta no registrada aún.'); return; }
      data.cards[currentUID].freeServices.push({
        id: Date.now().toString(),
        service: document.getElementById('afService').value.trim(),
        earnedAt: new Date().toISOString().slice(0, 10),
        redeemed: false
      });
      save(data);
      addFreeForm.reset();
      renderAdminLists(currentUID);
    });

    /* ---- Admin: tabs ---- */
    document.querySelectorAll('.dist__tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.dist__tab').forEach(t => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        const t = tab.dataset.tab;
        document.getElementById('distTabPurchases').hidden = t !== 'purchases';
        document.getElementById('distTabFree').hidden = t !== 'free';
      });
    });

  })();

});

/* ==============================================
   BARRA DE ANUNCIOS (rotativa)
   Solo actua si la pagina incluye #anuncio. Rota los mensajes,
   se pausa al pasar el mouse y permite avanzar con las flechas.
   ============================================== */
(() => {
  function initAnuncio() {
    const track = document.getElementById('anuncioTrack');
    if (!track) return;
    const items = Array.from(track.children);
    if (items.length === 0) return;

    let i = 0;
    let timer = null;
    const INTERVALO = 4500;

    const mostrar = n => {
      i = (n + items.length) % items.length;
      items.forEach((li, k) => li.classList.toggle('is-on', k === i));
    };
    const arrancar = () => { timer = setInterval(() => mostrar(i + 1), INTERVALO); };
    const parar = () => { clearInterval(timer); timer = null; };
    const reiniciar = () => { parar(); arrancar(); };

    mostrar(0);
    if (items.length > 1) arrancar();

    document.querySelectorAll('.anuncio__flecha').forEach(b =>
      b.addEventListener('click', () => {
        mostrar(i + Number(b.dataset.dir || 1));
        reiniciar();
      })
    );

    const barra = document.getElementById('anuncio');
    if (barra && items.length > 1) {
      barra.addEventListener('mouseenter', parar);
      barra.addEventListener('mouseleave', arrancar);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAnuncio);
  } else {
    initAnuncio();
  }
})();
