// Bot de alertas de Tarifas Claras (Cloudflare Worker)
// Avisa por Telegram cuando la comisión de la red Bitcoin baja del umbral de cada usuario.
// No toca fondos ni claves: solo lee datos públicos de mempool.space y de fnalysis.com/tarifas/datos.json.

const MEMPOOL = "https://mempool.space/api/v1";
const TX_VBYTES = 140;            // transacción típica 1 entrada / 2 salidas
const DEFAULT_THR = 5;            // sat/vB
const COOLDOWN_MS = 6 * 3600e3;   // como mucho una alerta cada 6 h por usuario

const TXT = {
  es: {
    start: (n, thr) => `Hola, soy ${n} 👋\nTe aviso cuando mover bitcoin por la red salga barato.\n\nTu umbral: *${thr} sat/vB*.\n\nComandos:\n/ahora – comisión de red actual\n/umbral 3 – cambia tu umbral (sat/vB)\n/comisiones – retiros en exchanges\n/parar – dejar de recibir avisos\n\nComparador completo: https://fnalysis.com/tarifas/`,
    now: (f, eur) => `⛓️ *Comisión de red ahora*\n• Económica: ${f.hourFee} sat/vB (~${eur(f.hourFee)})\n• 30 min: ${f.halfHourFee} sat/vB (~${eur(f.halfHourFee)})\n• Próximo bloque: ${f.fastestFee} sat/vB (~${eur(f.fastestFee)})\n\n_Transacción típica de ${TX_VBYTES} vB._`,
    thrOk: (t) => `✅ Umbral cambiado a *${t} sat/vB*. Te avisaré cuando la comisión económica baje de ahí.`,
    thrBad: "Escribe un número entre 1 y 500, por ejemplo: /umbral 3",
    stop: "🔕 Hecho, no te enviaré más avisos. Vuelve cuando quieras con /start.",
    alert: (f, eur, thr) => `🟢 *La red está barata*\nComisión económica: *${f.hourFee} sat/vB* (~${eur(f.hourFee)} por transacción), por debajo de tu umbral de ${thr}.\n\nBuen momento para consolidar o sacar tu BTC del exchange.\nhttps://fnalysis.com/tarifas/`,
    fees: "🏦 *Retirar BTC de un exchange* (on-chain)\n",
    ln: "Lightning",
    feesFoot: "\nFichas y coste en euros: https://fnalysis.com/tarifas/",
    unknown: "No te he entendido. Prueba /ahora, /umbral 3, /comisiones o /parar.",
    err: "Ahora mismo no puedo consultar mempool.space. Inténtalo en un momento.",
  },
  en: {
    start: (n, thr) => `Hi, I'm ${n} 👋\nI'll let you know when moving bitcoin on-chain gets cheap.\n\nYour threshold: *${thr} sat/vB*.\n\nCommands:\n/now – current network fee\n/threshold 3 – change your threshold (sat/vB)\n/fees – exchange withdrawal fees\n/stop – stop alerts\n\nFull comparison: https://fnalysis.com/en/tarifas/`,
    now: (f, eur) => `⛓️ *Network fee now*\n• Economy: ${f.hourFee} sat/vB (~${eur(f.hourFee)})\n• 30 min: ${f.halfHourFee} sat/vB (~${eur(f.halfHourFee)})\n• Next block: ${f.fastestFee} sat/vB (~${eur(f.fastestFee)})\n\n_Typical ${TX_VBYTES} vB transaction._`,
    thrOk: (t) => `✅ Threshold set to *${t} sat/vB*. I'll ping you when the economy fee drops below it.`,
    thrBad: "Send a number between 1 and 500, e.g. /threshold 3",
    stop: "🔕 Done, no more alerts. Come back anytime with /start.",
    alert: (f, eur, thr) => `🟢 *The network is cheap*\nEconomy fee: *${f.hourFee} sat/vB* (~${eur(f.hourFee)} per transaction), below your ${thr} threshold.\n\nGood time to consolidate or withdraw your BTC from the exchange.\nhttps://fnalysis.com/en/tarifas/`,
    fees: "🏦 *Withdrawing BTC from an exchange* (on-chain)\n",
    ln: "Lightning",
    feesFoot: "\nProvider pages and live costs: https://fnalysis.com/en/tarifas/",
    unknown: "Sorry, I didn't get that. Try /now, /threshold 3, /fees or /stop.",
    err: "I can't reach mempool.space right now. Please try again shortly.",
  },
};

// ---------------------------------------------------------------- utilidades

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

function send(env, chat_id, text) {
  return tg(env, "sendMessage", { chat_id, text, parse_mode: "Markdown", disable_web_page_preview: true });
}

async function market() {
  const [f, p] = await Promise.all([
    fetch(`${MEMPOOL}/fees/recommended`).then((r) => r.json()),
    fetch(`${MEMPOOL}/prices`).then((r) => r.json()),
  ]);
  return { fees: f, price: p };
}

function money(lang, price) {
  return (sat) => {
    const btc = (sat * TX_VBYTES) / 1e8;
    return lang === "es"
      ? (btc * price.EUR).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"
      : "$" + (btc * price.USD).toFixed(2);
  };
}

const userKey = (id) => `u:${id}`;
async function getUser(env, id) {
  const raw = await env.KV.get(userKey(id));
  return raw ? JSON.parse(raw) : null;
}
const putUser = (env, id, u) => env.KV.put(userKey(id), JSON.stringify(u));

// ---------------------------------------------------------------- comandos

async function onMessage(env, msg) {
  const chat = msg.chat.id;
  const text = (msg.text || "").trim();
  const [rawCmd, arg] = text.split(/\s+/, 2);
  const cmd = rawCmd.toLowerCase().replace(/@.*$/, "");
  let u = await getUser(env, chat);
  const lang = u?.lang || ((msg.from?.language_code || "es").startsWith("es") ? "es" : "en");
  const t = TXT[lang];
  const name = env.BOT_NAME || "Tarifas Claras";

  if (cmd === "/start") {
    u = { lang, thr: u?.thr || DEFAULT_THR, active: true, below: false, last: 0 };
    await putUser(env, chat, u);
    return send(env, chat, t.start(name, u.thr));
  }
  if (cmd === "/ahora" || cmd === "/now") {
    try {
      const m = await market();
      return send(env, chat, t.now(m.fees, money(lang, m.price)));
    } catch { return send(env, chat, t.err); }
  }
  if (cmd === "/umbral" || cmd === "/threshold") {
    const n = Number(String(arg || "").replace(",", "."));
    if (!isFinite(n) || n < 1 || n > 500) return send(env, chat, t.thrBad);
    u = { ...(u || { lang, below: false, last: 0 }), thr: n, active: true };
    await putUser(env, chat, u);
    return send(env, chat, t.thrOk(n));
  }
  if (cmd === "/comisiones" || cmd === "/fees") {
    try {
      const d = await fetch(env.DATA_URL || "https://fnalysis.com/tarifas/datos.json").then((r) => r.json());
      const lines = d.cex.map((x) => {
        const ln = x.lightning?.available ? ` · ${t.ln} ✅` : x.lightning?.available === false ? ` · ${t.ln} ❌` : "";
        return `• ${x.name}: ${x.fee.btc} BTC${ln}`;
      });
      return send(env, chat, t.fees + lines.join("\n") + t.feesFoot);
    } catch { return send(env, chat, t.err); }
  }
  if (cmd === "/parar" || cmd === "/stop") {
    if (u) { u.active = false; await putUser(env, chat, u); }
    return send(env, chat, t.stop);
  }
  return send(env, chat, t.unknown);
}

// ---------------------------------------------------------------- alertas (cron)

async function runAlerts(env, now = Date.now()) {
  const m = await market();
  const fee = m.fees.hourFee;
  let cursor, sent = 0;
  do {
    const page = await env.KV.list({ prefix: "u:", cursor });
    for (const k of page.keys) {
      const u = JSON.parse((await env.KV.get(k.name)) || "null");
      if (!u || !u.active) continue;
      const isBelow = fee <= u.thr;
      if (isBelow && !u.below && now - (u.last || 0) > COOLDOWN_MS) {
        const r = await send(env, k.name.slice(2), TXT[u.lang].alert(m.fees, money(u.lang, m.price), u.thr));
        if (r && r.ok === false && r.error_code === 403) u.active = false; // el usuario bloqueó el bot
        else { u.last = now; sent++; }
      }
      if (isBelow !== u.below || !u.active) { u.below = isBelow; await env.KV.put(k.name, JSON.stringify(u)); }
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return { fee, sent };
}

// ---------------------------------------------------------------- entrada

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/webhook") {
      if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) return new Response("no", { status: 401 });
      const upd = await req.json();
      if (upd.message) await onMessage(env, upd.message);
      return new Response("ok");
    }
    // Registro del webhook (una sola vez): abre https://<tu-worker>/setup?key=<WEBHOOK_SECRET>
    if (url.pathname === "/setup" && url.searchParams.get("key") === env.WEBHOOK_SECRET) {
      const hook = `${url.origin}/webhook`;
      const r1 = await tg(env, "setWebhook", { url: hook, secret_token: env.WEBHOOK_SECRET, allowed_updates: ["message"] });
      const cmds = (l) => l === "es"
        ? [["ahora", "Comisión de red actual"], ["umbral", "Cambiar umbral (sat/vB)"], ["comisiones", "Retiros en exchanges"], ["parar", "Dejar de recibir avisos"]]
        : [["now", "Current network fee"], ["threshold", "Change threshold (sat/vB)"], ["fees", "Exchange withdrawal fees"], ["stop", "Stop alerts"]];
      await tg(env, "setMyCommands", { commands: cmds("es").map(([command, description]) => ({ command, description })) });
      await tg(env, "setMyCommands", { commands: cmds("en").map(([command, description]) => ({ command, description })), language_code: "en" });
      return Response.json({ webhook: hook, telegram: r1 });
    }
    return new Response("Tarifas Claras bot", { status: 200 });
  },
  async scheduled(_ev, env, ctx) {
    ctx.waitUntil(runAlerts(env));
  },
};

export { runAlerts, onMessage };
