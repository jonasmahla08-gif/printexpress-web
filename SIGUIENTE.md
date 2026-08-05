# Dónde va el trabajo

Estado al 4 de agosto de 2026. Este archivo existe para retomar sin perder contexto.

## Hecho y en producción

**Web pública** (`printexpressweb.vercel.app`, auto-deploy activo)

- Tienda con 48 productos leídos de Supabase; 5 por m² van a cotización
- Página por producto (`/producto?id=…`) con ficha, SKU y relacionados
- Carrito y página de pago (`/pago`) con Stripe
- Restricción de entrega: físicos solo en Cancún, Puerto Morelos, Leona Vicario
  y Alfredo V. Bonfil; digitales a todo México. **Validado en el servidor**
- Teléfono obligatorio, 10 dígitos, también validado en servidor
- Banners: franja de novedad, tienda en portada, servicio de sitios web
- 8 páginas legales

**Suite** (`printexpresspe.vercel.app`, deploy manual con `vercel --prod`)

- Barra lateral izquierda con 11 módulos agrupados
- Buzón web: compras y cotizaciones del sitio en un solo lugar
- Productos de la tienda: ficha, SKU e imágenes a Supabase Storage
- Contratos: por pedido, genérico en blanco y llenado a mano; tres formas de
  autorizar (firma, pago en línea, sello del negocio)

## Lo que falta

Sistema de seguimiento de pedidos, tipo Mercado Libre. **El cimiento ya está**:
`api/estado-pedido.js`, desplegado y verificado, aún sin conectar a ninguna página.

Decisiones ya tomadas con Jonas:

- El cliente se identifica con **folio + últimos 4 dígitos del teléfono**.
  El folio solo no basta: son secuenciales y se podrían recorrer para leer
  datos de otros clientes
- El estado que ve el cliente es **independiente** del kanban de producción;
  Jonas lo controla a mano
- Seis pasos: pago recibido → pedido recibido → afinando detalles →
  en producción → enviado → entregado

Pendiente de construir:

1. Página pública de seguimiento con la línea de avance
2. Panel de "mis pedidos" en la web; sin pedidos, mensaje de que no hay activos
3. Carrito como página aparte, con cajón flotante en móvil
4. Control de estados en la suite, desde el buzón web
5. Nota de pago con folio, generada y guardada desde la suite

## Sin probar

- **Compra real con Stripe.** Es lo único que confirma que el webhook cree el
  pedido. Tarjeta de prueba `4242 4242 4242 4242`. Si el pedido no aparece,
  revisar Stripe → Developers → Webhooks → intentos
- Guardar un producto con foto desde la suite
- El buzón web con datos reales

Las tres requieren sesión iniciada; sin ella RLS bloquea la escritura, que es
el comportamiento correcto.

## Cuidado con esto

- La suite **se despliega a mano**. Su auto-deploy está desconectado a
  propósito: el repo llegó a estar un mes por detrás de producción y desplegar
  desde él borró trabajo real. Antes de desplegar, comparar el bundle en vivo
  contra el repo
- La copia de trabajo de Jonas está en `C:\Users\Jonas\Desktop\Imprent arte`
- Las páginas legales y el contrato son **plantillas sin revisión legal**
