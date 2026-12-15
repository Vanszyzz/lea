import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.mjs";

const db = new DatabaseSync(process.env.DB_PATH || "./registrations.sqlite");
db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const env = {
  SITE_ORIGIN: process.env.SITE_ORIGIN,
  CARPE_TRACKER: process.env.CARPE_TRACKER,
  DB: {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...args) {
          return { run: () => ({ meta: statement.run(...args) }) };
        },
      };
    },
  },
};

createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 2048) {
        res.writeHead(413, { Connection: "close" }).end();
        return;
      }
      chunks.push(chunk);
    }
    const url = new URL(req.url, "http://localhost");
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await worker.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3400), process.env.HOST || "127.0.0.1");
