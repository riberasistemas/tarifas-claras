# Bot de alertas de Tarifas Claras

Avisa por Telegram cuando la comisión económica de la red Bitcoin baja del umbral de cada usuario. Es gratuito, no toca fondos ni claves y sirve para atraer tráfico al comparador.

Comandos: `/start`, `/ahora` (`/now`), `/umbral 3` (`/threshold 3`), `/comisiones` (`/fees`), `/parar` (`/stop`). Responde en español o en inglés según el idioma del Telegram del usuario.

## Puesta en marcha (unos 10 minutos)

1. En Telegram, habla con **@BotFather**, escribe `/newbot`, elige nombre y usuario y copia el **token**.
2. En esta carpeta, desde la terminal:
   ```
   npx wrangler kv namespace create TARIFAS_BOT_KV
   ```
   Pega el `id` que te devuelve en `wrangler.toml` (donde pone `PEGA_AQUI_EL_ID_DEL_KV`).
3. Guarda los secretos:
   ```
   npx wrangler secret put TELEGRAM_TOKEN
   npx wrangler secret put WEBHOOK_SECRET
   ```
   En `WEBHOOK_SECRET` pon una contraseña larga inventada, solo con letras y números.
4. Despliega:
   ```
   npx wrangler deploy
   ```
5. Abre en el navegador `https://tarifas-alertas-bot.<tu-subdominio>.workers.dev/setup?key=<tu WEBHOOK_SECRET>`. Esto registra el webhook y los comandos del bot.
6. Para que aparezca el botón «Alertas en Telegram» en la web, pon el enlace del bot en `tarifas/datos.json` → `"bot_telegram": "https://t.me/TuBot"`, ejecuta `python3 build_tarifas.py` y despliega fnalysis como siempre.

## Ajustes

- En `wrangler.toml`, `BOT_NAME` es el nombre con el que se presenta el bot.
- El umbral por defecto es 5 sat/vB. Cada usuario recibe como mucho una alerta cada 6 h, y solo cuando la comisión cruza su umbral hacia abajo.
