import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "./worker/index.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const distRoot = resolve(root, "dist");
const port = Number(process.env.PORT ?? 8080);
const env = {
  AUTH_SUPABASE_URL: process.env.AUTH_SUPABASE_URL ?? "",
  AUTH_SUPABASE_PUBLISHABLE_KEY: process.env.AUTH_SUPABASE_PUBLISHABLE_KEY ?? "",
  PLATFORM_SUPABASE_URL: process.env.PLATFORM_SUPABASE_URL ?? "",
  PLATFORM_SUPABASE_SECRET_KEY: process.env.PLATFORM_SUPABASE_SECRET_KEY ?? "",
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? "http://localhost:5173"
};

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

async function readBody(request, maximumBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > maximumBytes) throw new Error("Request body is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function serveStatic(pathname, response) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  const requested = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  let filePath = resolve(distRoot, requested);

  if (filePath !== distRoot && !filePath.startsWith(distRoot + sep)) {
    response.writeHead(400).end("Bad request");
    return;
  }

  try {
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile()) throw new Error("Not a file");
  } catch {
    filePath = resolve(distRoot, "index.html");
  }

  try {
    const data = await readFile(filePath);
    const type = contentTypes[extname(filePath).toLowerCase()] ?? "application/octet-stream";
    response.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": filePath.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable"
    });
    response.end(data);
  } catch {
    response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Website build not found. Run npm run build first.");
  }
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const host = incoming.headers.host ?? "localhost";
    const url = new URL(incoming.url ?? "/", `http://${host}`);

    if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) headers.set(name, value.join(", "));
        else if (value !== undefined) headers.set(name, value);
      }

      const method = (incoming.method ?? "GET").toUpperCase();
      const init = { method, headers };
      if (method !== "GET" && method !== "HEAD") {
        init.body = await readBody(incoming);
        init.duplex = "half";
      }

      const request = new Request(url, init);
      const result = await worker.fetch(request, env);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers.entries()));
      outgoing.end(Buffer.from(await result.arrayBuffer()));
      return;
    }

    if (incoming.method !== "GET" && incoming.method !== "HEAD") {
      outgoing.writeHead(405, { Allow: "GET, HEAD" }).end("Method not allowed");
      return;
    }

    await serveStatic(url.pathname, outgoing);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    outgoing.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    outgoing.end(JSON.stringify({ error: message }));
  }
});

server.listen(port, "0.0.0.0", () => {
  process.stdout.write(`Steam 2 server listening on 0.0.0.0:${port}\n`);
});
