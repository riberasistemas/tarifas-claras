# Tarifas Claras – historial de trabajos

## 2026-09-26 · Paquete de mejoras (fecha de revisión, Lightning, SEO, avisos, bot)

**Dónde está el código vivo:** `~/Proyectos/fnalysis/web/tarifas/` y `en/tarifas/`, que se sirven en fnalysis.com/tarifas/. Este repo solo guarda la redirección antigua de tarifas.fnalysis.com, el bot y este historial.

### Cambios en la web
- **Datos en un solo sitio:** `tarifas/datos.json`. Cada proveedor tiene `revisado` (fecha de comprobación), `fuente` (web oficial) y, en los exchanges, `lightning`.
- **Generador:** `build_tarifas.py`, en la raíz de fnalysis. Inyecta los datos en las portadas ES/EN y crea las fichas por proveedor.
- **Fecha de revisión** en cada fila y en la etiqueta de cada pestaña («última revisión: …»).
- **Columna «Retiro Lightning»** en exchanges. Los datos marcados con * están pendientes de verificar.
- **26 fichas SEO** (13 proveedores × ES/EN) en `/tarifas/<proveedor>/`. Cada una con título y descripción propios, canonical, hreflang, FAQ con datos estructurados (JSON-LD), tabla de costes en vivo, alternativas y enlaces internos.
- **Portadas:** canonical, hreflang, etiquetas Open Graph e índice de fichas al pie.
- **Aviso de riesgo** con el texto de la Circular 1/2022 de la CNMV y aviso de enlaces de afiliado. Los enlaces de afiliado de las fichas llevan `rel="sponsored"`.
- **Botón «Alertas en Telegram»:** está oculto hasta que se rellene `bot_telegram` en datos.json.
- **Sitemap:** `build_sitemap.py` ahora incluye la portada de Tarifas y todas las fichas (lee `tarifas/slugs.txt`).
- Corregido en EN: salía «no disponible» en lugar de «not available».

### Bot de alertas
- Está en `bot-alertas/` (Cloudflare Worker con cron cada 15 minutos y KV). Las instrucciones están en su README.
- **Pendiente:** crearlo en @BotFather, desplegarlo y poner el enlace en datos.json.

### Revisión semanal
- Tarea programada los lunes: compara `datos.json` con las webs oficiales y avisa de las diferencias. No cambia nada por su cuenta.

### Pendiente de verificar a mano
- Lightning en Kraken (¿gratis?), Binance (0,000001 BTC), Coinbase (comisión variable) y Bit2Me (¿lo admite?).
- Comisiones on-chain actuales de los 4 exchanges: las fuentes públicas dan cifras dinámicas.

### Cómo actualizar una tarifa
1. Edita `tarifas/datos.json` (valor y `revisado` con la fecha de hoy).
2. `python3 build_tarifas.py && python3 build_sitemap.py`
3. Despliega como siempre: `wrangler deploy`.

## 2026-11-09 · Arreglos de uso (publicado, versión ca92c3e6)
- El importe admite coma decimal («0,5»); si no es un número, el recuadro se marca y no se calcula con otro importe.
- Números en formato español (0,05 BTC, 3.331,85 €, 0,0000150 BTC).
- Barato / medio / caro según el % de la comisión sobre lo que mueves: retiros y red ≤0,25 % / <1 % / ≥1 %; P2P ≤3 % / <5 % / ≥5 %.
- Título de las fichas con el mes de la última revisión, no el mes actual.
- Botón «Ir al proveedor» en todos (web oficial si no hay enlace propio); Lightning sin botón de mempool; fuera el enlace de donar de la cabecera.
- Datos comprobados: RoboSats 0,2 % total (learn.robosats.org/docs/fees), Hodl Hodl (fuente /faq), Peach (comprador 2 %, posible restricción UE desde 1 jul 2026).
- Pendiente: Kraken, Binance, Coinbase, Bit2Me, bancos y Bisq siguen con datos de septiembre (sus webs no se dejan leer de forma automática).
