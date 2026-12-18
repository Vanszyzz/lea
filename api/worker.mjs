const partnerEndpoint = "https://local5.yesmessenger.com/messenger/ws.php";
const checkoutOrigins = new Set(["https://secure.securitetotale.com", "https://m.atomdating.com"]);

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

      const hasProfile = fields.birthday !== undefined || fields.sexe1 !== undefined;
      if (hasProfile) {
        const { birthday, sexe1 } = fields;
        const now = new Date();
        const cutoff = `${now.getUTCFullYear() - 18}-${now.toISOString().slice(5, 10)}`;
        const date = new Date(birthday);
        if (typeof birthday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)
          || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== birthday
          || birthday < "1900-01-01" || birthday > cutoff || !["1", "2"].includes(sexe1)) {
          return respond(400, {});
        }
      }

      const saved = await env.DB.prepare(
        "INSERT INTO chloe_registrations (email, pseudo, consent_version) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING",
      ).bind(email, pseudo, hasProfile ? "chloe-coreg-v2" : "chloe-coreg-v1").run();
      if (saved.meta.changes !== 1) return respond(409, {});

      const url = new URL(partnerEndpoint);
      url.search = new URLSearchParams({
        mod: "webmaster-register", id: "80332", format: "json", email, pseudo,
      }).toString();
      if (hasProfile) {
        url.searchParams.set("birthday", fields.birthday);
        url.searchParams.set("sexe1", fields.sexe1);
      }
      if (env.CARPE_TRACKER) url.searchParams.set("tracker", env.CARPE_TRACKER);

      const partner = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
      if (!partner.ok) {
        console.warn("Carpe Diem HTTP status", partner.status);
        return respond(502, {});
      }
      const result = await partner.json();
      if (result.status === "error") {
        const errors = Array.isArray(result.errors) ? result.errors.join(" ") : "";
        const reason = /déjà|already/i.test(errors) ? "already_registered"
          : /pseudo/i.test(errors) ? "invalid_pseudo"
          : /e-?mail|courriel/i.test(errors) ? "invalid_email"
          : "partner_rejected";
        console.warn("Carpe Diem rejected registration:", reason);
        return respond(422, { reason });
      }
      const candidates = [result.url_cb, result.url_exe, result.url_mobile];
      if (result.status === "ok") {
        for (const candidate of candidates) {
          if (typeof candidate !== "string" || !URL.canParse(candidate)) continue;
          const next = new URL(candidate);
          if (checkoutOrigins.has(next.origin) && !next.username && !next.password) {
            return respond(200, { nextUrl: next.href });
          }
        }
      }
      const hosts = candidates.flatMap(candidate =>
        typeof candidate === "string" && URL.canParse(candidate) ? [new URL(candidate).hostname] : [],
      );
      console.warn("Carpe Diem response has no approved checkout", { success: result.status === "ok", hosts });
      return respond(502, {});
    } catch {
      console.warn("Registration request failed before a checkout was available");
      return respond(502, {});
    }
  },
};
