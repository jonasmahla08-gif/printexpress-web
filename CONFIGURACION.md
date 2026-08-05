# Configuración de la tienda y cotizaciones

El sitio público ya lee tu catálogo real de Supabase. Falta conectar el cobro.
Todo lo que sigue lo haces tú: **nunca me compartas claves secretas por chat.**

## 1. Variables de entorno en Vercel

En `vercel.com` → proyecto **printexpressweb** → Settings → Environment Variables.
Agrega estas cuatro y márcalas para *Production* y *Preview*:

| Variable | Dónde sacarla |
|---|---|
| `SUPABASE_URL` | `https://xbtrzvjmytwtrkipusxu.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → `service_role`. **Secreta.** |
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys → *Secret key* (`sk_...`) |
| `STRIPE_WEBHOOK_SECRET` | Se obtiene en el paso 2 (`whsec_...`) |

> La `service_role` puede leer y borrar toda tu base. Va **solo** en Vercel,
> jamás en el HTML ni en el repositorio.

## 1.b Correos automáticos (Gmail)

Los correos salen de **atencionalclienteprintexpress@gmail.com** por SMTP.
Google **no acepta la contraseña normal** desde un servidor: hay que generar
una *contraseña de aplicación*, que es distinta y se puede revocar sola.

**Pasos (los haces tú, no me los compartas):**

1. Entra a esa cuenta de Gmail y activa la **verificación en 2 pasos**
   (myaccount.google.com → Seguridad). Sin esto no aparece el siguiente paso.
2. Ve a **myaccount.google.com/apppasswords**, crea una para "Print Express
   web" y copia los **16 caracteres** que te da.
3. En Vercel → proyecto **printexpress-web** → Settings → Environment
   Variables, agrega estas tres para *Production* y *Preview*:

| Variable | Valor |
|---|---|
| `SMTP_USER` | `atencionalclienteprintexpress@gmail.com` |
| `SMTP_PASS` | la contraseña de aplicación de 16 caracteres. **Secreta.** |
| `CORREO_NEGOCIO` | a dónde te llegan los avisos de pedido nuevo |

4. Vuelve a desplegar para que tome las variables.

> Si falta `SMTP_USER` o `SMTP_PASS`, **no truena nada**: los pedidos se cobran
> y se guardan igual, solo que no sale el correo (queda anotado en los logs).

### Qué correos se mandan

| Cuándo | A quién | Qué lleva |
|---|---|---|
| Pago confirmado | Cliente | Nota de venta: folio, líneas, subtotal, envío, total, entrega y enlace de seguimiento con sus 4 dígitos |
| Pago confirmado | `CORREO_NEGOCIO` | Pedido nuevo: cliente, teléfono con enlace a WhatsApp, qué pidió, total y dirección |
| Publicas un estado en la suite | Cliente | El estado nuevo y tu nota tal cual, con enlace al seguimiento |

El tercero es **opcional en cada publicación**: hay una casilla en el panel de
Seguimiento, marcada por omisión cuando el pedido trae correo.

> **Un correo que falla nunca tumba una venta.** El envío ocurre después de
> guardar el pedido y sus errores se registran sin propagarse, para que Stripe
> no reintente el webhook por un problema de SMTP.

**Límite de Gmail:** unos 500 correos al día. De sobra para el volumen actual;
si algún día se queda corto, se cambia el proveedor tocando solo `_correo.js`.

## 2. Webhook de Stripe

Stripe → Developers → Webhooks → *Add endpoint*:

- **URL:** `https://printexpressweb.vercel.app/api/stripe-webhook`
- **Evento:** `checkout.session.completed`

Copia el *Signing secret* que te da y guárdalo como `STRIPE_WEBHOOK_SECRET`.

Sin este paso el cliente puede pagar pero **el pedido no aparecerá** en tu suite:
el pedido se crea solo cuando Stripe confirma el cobro.

## 3. Probar antes de vender

Usa las claves de **prueba** de Stripe (`sk_test_...`) y la tarjeta `4242 4242 4242 4242`
con cualquier fecha futura y CVC. Haz una compra completa y verifica que el pedido
aparezca en tu panel en la fase *Preimpresión*. Cuando funcione, cambia a las claves
`sk_live_...`.

---

## Cómo funciona

```
/tienda   catálogo + carrito ◄──── Supabase (lectura de productos activos)
   │
   └─ "Continuar al pago"
        │
/pago    datos, entrega y cobro
   │
   ├─ /api/checkout ──► Stripe ──► /api/stripe-webhook ──► tabla `pedidos`
   │                                                       fase: preimpresion
   └─ vuelve a /tienda?pago=ok   (o /pago?pago=cancelado)

Cotizar ──► /api/cotizacion ───────────────────────────► tabla `cotizaciones`
                                                          estado: borrador
```

### Páginas

| URL | Qué hace |
|---|---|
| `/` | Portada, con banner que lleva a la tienda |
| `/tienda` | Catálogo y carrito. El carrito solo resume: no cobra |
| `/pago` | Datos del cliente, entrega y botón de pago |
| `/seguimiento` | El cliente consulta en qué va su pedido |

El carrito se guarda en el navegador (`localStorage`), así que sobrevive
al cambio de página. **Se vacía únicamente al volver con `pago=ok`**: si el
cliente cancela en Stripe, encuentra su pedido intacto.

### Decisiones de seguridad

- **Los precios nunca vienen del navegador.** El carrito solo manda `{id, cantidad}`;
  el servidor lee el precio real de Supabase y con ese arma el cobro. Así nadie puede
  editar el precio en el navegador y pagar $1 por un pedido de $10,000.
- **El público no puede escribir en la base.** No existe ninguna política que permita
  a un visitante insertar. Pedidos y cotizaciones entran únicamente por las funciones
  serverless, que validan todo.
- **El pedido se crea solo con el pago confirmado**, y verificando la firma de Stripe.
  Sin esa firma cualquiera podría inventar pedidos pagados con un POST.
- **El webhook es idempotente:** si Stripe reintenta, no duplica el pedido.

### Qué queda público

Tu **lista de precios** de los 45 productos activos es visible para cualquiera
(es el precio de tener tienda en línea). Lo que NO es visible: clientes, pedidos,
cotizaciones, insumos y notas.

Si agregas un campo interno a un producto (por ejemplo `costo`), **no** se expondrá:
la vista `catalogo_publico` solo publica nombre, categoría, unidad y precio.

### Costo de envío

Los productos **físicos** pagan una **tarifa fija según la localidad**. Los
**digitales no pagan envío**.

| Localidad | Envío |
|---|---|
| Leona Vicario | $20 |
| Alfredo V. Bonfil | $30 |
| Cancún | $60 |
| Puerto Morelos | $70 |

> **Estos montos son estimados** por cercanía al taller, puestos para que la
> tienda no cobrara $0 de envío. **Ajústalos a tus costos reales.**

Se cambian en **un solo lugar**: `TARIFAS_ENVIO` en [`api/_lib.js`](api/_lib.js).
Ahí es donde se cobra. `tienda-comun.js` tiene una copia **solo para mostrar**
el costo en la página de pago: si cambias un monto, cámbialo también ahí.

Cómo se cobra: el envío entra a Stripe **como una línea aparte** ("Envío a
domicilio — Cancún"), así el cliente lo ve desglosado en su recibo. El webhook
guarda `totales.envio` en el pedido, para que en tu suite quede claro cuánto
fue producto y cuánto fue envío.

### Zona de entrega

Los productos **físicos** solo se pueden pagar si la entrega es en:

> Cancún · Puerto Morelos · Leona Vicario · Alfredo V. Bonfil

Los **digitales** (categorías `Diseno grafico` e `Invitaciones digitales`, 6 productos)
se venden a todo México porque se entregan por correo.

Para cambiar la lista de localidades edita **una sola línea**:
`ZONAS_ENTREGA` en [`api/_lib.js`](api/_lib.js). Es la fuente de la verdad.
`tienda.js` tiene una copia solo para habilitar el botón, y el `<select>` de
[`tienda.html`](tienda.html) tiene las opciones visibles: si agregas una localidad,
actualiza también esos dos.

> El bloqueo real está en el servidor. Ocultar el botón no basta: cualquiera
> puede mandar un POST directo a `/api/checkout`. Por eso `validaEntrega()`
> rechaza el cobro antes de crear la sesión de Stripe.

**Ojo con la clasificación:** no se puede usar la unidad `servicio` para saber si algo
es digital. Hay servicios que son físicos (instalación de lonas, laminado de tarjetas).
La regla va por **categoría**, definida en `CATEGORIAS_DIGITALES`.

### Reglas de venta (complementos, mínimos y solo-cotización)

Se controlan **por producto**, con campos en su `data` (los pone tu suite o
un UPDATE en Supabase). La vista `catalogo_publico` los publica y
`api/_lib.js` los **hace cumplir en el servidor**.

| Campo | Qué hace | Hoy lo usan |
|---|---|---|
| `soloCotizacion` | No se vende suelto: muestra **Cotizar** en vez de Agregar | GFM-002, GFM-006 (instalación de lona) |
| `complementoDe` | Solo se agrega si el carrito lleva un producto del grupo | IMP-011 (pase) → `invitaciones` |
| `grupoComplemento` | Marca al producto **padre** que habilita el complemento | IMP-003 a IMP-010 (invitaciones) |
| `minimoPiezas` | **Aviso** de pedido mínimo (no bloquea) | IMP-001 (100 piezas) |

**Por qué la instalación se cotiza y no se vende.** Todas las lonas son por
m², así que nunca entran al carrito. Si la instalación exigiera "una lona en
el carrito", su botón quedaría muerto: nadie podría agregarla jamás. Se cotiza
junto con la lona, que es como se contrata en la realidad.

**El complemento se valida en el servidor.** El botón deshabilitado es
comodidad; `preciosReales()` rechaza un pase sin invitación aunque llegue por
POST directo, igual que rechaza los productos por m².

Para cambiar qué es complemento de qué, edita esos campos en el producto — no
hay lista fija en el código.

### Qué se vende y qué se cotiza

Se decide por la unidad del producto, no por una lista fija:

- **`m2`** (5 productos: lonas, vinil) → botón **Cotizar**, porque el precio depende
  de las medidas.
- **`pieza`, `ciento`, `servicio`** (40 productos) → botón **Agregar** y pago directo.

Si cambias la unidad de un producto en tu suite, el sitio se ajusta solo.

---

## Seguimiento de pedidos

El cliente entra a `/seguimiento`, escribe su **folio** y los **últimos 4 dígitos
del teléfono** que dejó al comprar, y ve en qué va su pedido.

```
/seguimiento  ──► /api/estado-pedido ──► tabla `pedidos` (campo seguimiento)
                                            ▲
                                            └── lo publicas TÚ desde la suite
                                                (Producción → botón "Cliente")
```

**Nada se publica solo.** El tablero de producción es interno; lo que el cliente
lee lo decides tú, aviso por aviso, y cada uno admite una nota que él lee tal cual
("Nos falta tu logotipo en alta resolución"). Los detalles del control están en el
README de la suite.

### Por qué se piden dos datos y no solo el folio

Los folios son secuenciales (`PED-2026-00001`, `00002`…). Con solo el folio,
cualquiera podría ir subiendo el número y leer los pedidos de tus otros clientes.
Por eso hace falta también el teléfono.

Además, **un folio inexistente y un teléfono equivocado responden exactamente lo
mismo**: así nadie puede averiguar qué folios existen probando.

### Qué ve y qué no ve el cliente

| Sale en la consulta | Nunca sale |
|---|---|
| Folio, nombre **de pila**, total | Apellidos |
| Los pasos y en cuál va | Dirección de entrega |
| Tus notas y sus fechas | Correo y teléfono |
| Quién recibió (ya entregado) | Lo que compró, línea por línea |

### Ojo con los pedidos de mostrador

Un pedido capturado a mano **no trae teléfono**, y sin teléfono el cliente no
puede consultarlo: la búsqueda no lo va a encontrar nunca. El panel de la suite
te lo avisa y te deja capturarlo ahí mismo.

Y si ese pedido no se cobró en línea, mientras no publiques nada la consulta dirá
*"Pago recibido"*, que puede ser falso. La suite te lo marca en rojo hasta que
publiques el primer aviso.

---

## Páginas legales

Se agregaron cuatro: `quienes-somos`, `aviso-de-privacidad`, `terminos` y
`envios-y-devoluciones`, enlazadas desde el pie de todas las páginas.

> **No soy abogado y esto no es asesoría legal.** Están redactadas con tus datos
> reales y siguiendo lo que pide la LFPDPPP, pero **revísalas con un abogado**
> antes de darlas por definitivas, sobre todo el Aviso de Privacidad.

Antes de publicarlas conviene que completes:

1. **Razón social y RFC** si facturas. Hoy solo aparece el nombre comercial
   "Print Express".
2. **Confirma la zona de entrega.** Puse las tres localidades que mencionaste más
   Alfredo V. Bonfil (está sobre la misma carretera, entre Cancún y Leona Vicario).
   Si "alrededores" incluye Playa del Carmen u otra, dime y la agrego.
3. **Verifica los tiempos de producción** que puse en Envíos (2–5 días hábiles
   para papelería, 3–7 para diseño). Son estimados razonables, pero son tu operación.

## Estado verificado en producción

Probado el 3 de agosto de 2026 contra `printexpressweb.vercel.app`:

| Comprobación | Resultado |
|---|---|
| `/tienda` carga los 45 productos desde Supabase | ✅ |
| 5 productos por m² muestran "Cotizar", 6 digitales llevan distintivo | ✅ |
| `/pago` responde y muestra estado vacío sin carrito | ✅ |
| `/api/cotizacion` crea la cotización con folio real | ✅ (fila de prueba borrada) |
| `/api/stripe-webhook` existe y rechaza firmas inválidas | ✅ |
| `robots.txt` y `sitemap.xml` | ✅ |

**Bloqueo de zona probado saltándose el navegador**, con POST directo a la API:

| Intento | Respuesta |
|---|---|
| Producto físico a Mérida | 400 rechazado |
| Producto físico sin localidad | 400 rechazado |
| Producto físico sin dirección | 400 rechazado |
| Producto por m² (requiere cotización) | 400 rechazado |
| Producto inexistente | 400 rechazado |
| Cantidad de 99 999 | 400 rechazado |
| Solo digital, sin dirección | 200 permitido |
| Físico en zona, datos completos | 200 permitido |

### Lo único que falta probar

**Una compra real en modo prueba.** No puedo hacerla yo porque implica capturar
datos de tarjeta. Hazla tú con la tarjeta `4242 4242 4242 4242`, cualquier fecha
futura y cualquier CVC.

Lo que confirma esa prueba y ninguna otra puede: que el webhook **valide la firma
de un evento real de Stripe** y cree el pedido. Verifiqué que el endpoint responde
y que recibe el cuerpo sin alterar, pero la firma solo se puede comprobar con un
evento auténtico.

> Si tras pagar el pedido **no aparece** en tu suite, revisa
> Stripe → Developers → Webhooks → tu endpoint → pestaña de intentos.
> Ahí verás el error exacto. Lo más común es que `STRIPE_WEBHOOK_SECRET`
> no corresponda al endpoint.

## Pendientes recomendados

1. **Protección de contraseñas filtradas** (Supabase → Auth → Passwords). Está apagada.
2. **Revisa quién puede registrarse** en tu Supabase. Hoy cualquier usuario autenticado
   tiene acceso total a todas las tablas (política `staff_all`). Si el registro público
   está abierto, alguien podría crear una cuenta y leer todos tus clientes y pedidos.
   Conviene cerrar el registro y crear los usuarios del equipo a mano.
