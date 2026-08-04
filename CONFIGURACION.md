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
Cliente en printexpressweb.vercel.app
  │
  ├─ Ve el catálogo ──────► Supabase (solo lectura de productos activos)
  │
  ├─ Compra ──► /api/checkout ──► Stripe ──► /api/stripe-webhook ──► tabla `pedidos`
  │                                                                  fase: preimpresion
  │
  └─ Cotiza ──► /api/cotizacion ─────────────────────────────────► tabla `cotizaciones`
                                                                    estado: borrador
```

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

### Qué se vende y qué se cotiza

Se decide por la unidad del producto, no por una lista fija:

- **`m2`** (5 productos: lonas, vinil) → botón **Cotizar**, porque el precio depende
  de las medidas.
- **`pieza`, `ciento`, `servicio`** (40 productos) → botón **Agregar** y pago directo.

Si cambias la unidad de un producto en tu suite, el sitio se ajusta solo.

---

## Pendientes recomendados

1. **Protección de contraseñas filtradas** (Supabase → Auth → Passwords). Está apagada.
2. **Revisa quién puede registrarse** en tu Supabase. Hoy cualquier usuario autenticado
   tiene acceso total a todas las tablas (política `staff_all`). Si el registro público
   está abierto, alguien podría crear una cuenta y leer todos tus clientes y pedidos.
   Conviene cerrar el registro y crear los usuarios del equipo a mano.
