const partnerEndpoint = "https://local5.yesmessenger.com/messenger/ws.php";
const checkoutOrigin = "https://secure.securitetotale.com";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    const respond = (status, data) => Response.json(data, { status, headers });

    if (new URL(request.url).pathname !== "/chloe/register") return respond(404, {});
    if (origin !== (env.SITE_ORIGIN || "https://privee-me.fr")) return respond(403, {});
    headers["Access-Control-Allow-Origin"] = origin;
    if (request.method === "OPTIONS") {
      headers["Access-Control-Allow-Methods"] = "POST";
      headers["Access-Control-Allow-Headers"] = "Content-Type";
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") return respond(405, {});
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) return respond(415, {});

    try {
      const body = await request.text();
      if (body.length > 2048) return respond(413, {});
      let fields;
      try {
        fields = JSON.parse(body);
      } catch {
        return respond(400, {});
      }
      const email = typeof fields?.email === "string" ? fields.email.trim() : "";
      const pseudo = typeof fields?.pseudo === "string" ? fields.pseudo.trim() : "";
      if (fields?.consent !== true || !/^[A-Za-z][A-Za-z0-9]{5,19}$/.test(pseudo)
        || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return respond(400, {});
      }

      const saved = await env.DB.prepare(
        "INSERT INTO chloe_registrations (email, pseudo, consent_version) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING",
      ).bind(email, pseudo, "chloe-coreg-v1").run();
      if (saved.meta.changes !== 1) return respond(409, {});

      const url = new URL(partnerEndpoint);
      url.search = new URLSearchParams({
        mod: "webmaster-register", id: "80332", format: "json", email, pseudo,
      }).toString();
      if (env.CARPE_TRACKER) url.searchParams.set("tracker", env.CARPE_TRACKER);

      const partner = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
      if (!partner.ok) return respond(502, {});
      const result = await partner.json();
      if (result.status !== "ok" || typeof result.url_cb !== "string") return respond(502, {});
      const next = new URL(result.url_cb);
      if (next.origin !== checkoutOrigin || next.username || next.password) return respond(502, {});
      return respond(200, { nextUrl: next.href });
    } catch {
      return respond(502, {});
    }
  },
};
