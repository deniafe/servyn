import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { createLogger, initNodeSentry } from "@servyn/observability/node";
import {
  generateExportBuffer,
  type ExportFormat,
  type ExportKind,
} from "./export-generator";

initNodeSentry("worker");
const logger = createLogger({ service: "worker", module: "server" });

const rawPort = process.env.WORKER_PORT ?? process.env.PORT ?? "4001";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  logger.error("invalid_port", { rawPort });
  process.exit(1);
}

function isAuthorizedWorkerRequest(req: IncomingMessage): boolean {
  const secret = process.env["WORKER_INTERNAL_SECRET"];
  if (!secret) return false;
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length);
  const a = Buffer.from(token, "utf-8");
  const b = Buffer.from(secret, "utf-8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const raw = Buffer.concat(chunks).toString("utf-8");
  return JSON.parse(raw) as unknown;
}

function isExportKind(val: unknown): val is ExportKind {
  return val === "transactions" || val === "bookings" || val === "tax_summary";
}

function isExportFormat(val: unknown): val is ExportFormat {
  return val === "csv" || val === "pdf";
}

async function handleGenerateExport(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!isAuthorizedWorkerRequest(req)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }

  let rawBody: unknown;
  try {
    rawBody = await readJsonBody(req);
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid JSON body" }));
    return;
  }

  if (typeof rawBody !== "object" || rawBody === null) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Body must be an object" }));
    return;
  }

  const body = rawBody as Record<string, unknown>;
  const exportJobId = body["exportJobId"];
  const kind = body["kind"];
  const format = body["format"];
  const rows = body["rows"];

  if (
    typeof exportJobId !== "string" ||
    !isExportKind(kind) ||
    !isExportFormat(format) ||
    !Array.isArray(rows)
  ) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Missing or invalid export parameters" }));
    return;
  }

  const rangeFrom = typeof body["rangeFrom"] === "string" ? body["rangeFrom"] : undefined;
  const rangeTo = typeof body["rangeTo"] === "string" ? body["rangeTo"] : undefined;
  const businessName =
    typeof body["businessName"] === "string" ? body["businessName"] : undefined;

  const { buffer, contentType } = await generateExportBuffer({
    exportJobId,
    kind,
    format,
    rows: rows as Array<Record<string, unknown>>,
    rangeFrom,
    rangeTo,
    businessName,
  });

  logger.info("export_generated", {
    exportJobId,
    kind,
    format,
    bytes: buffer.byteLength,
  });

  res.writeHead(200, {
    "Content-Type": "application/octet-stream",
    "X-Export-Content-Type": contentType,
    "Content-Length": String(buffer.byteLength),
  });
  res.end(buffer);
}

const server = createServer((req, res) => {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (req.method === "GET" && pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        service: "worker",
        timestamp: new Date().toISOString(),
      }),
    );
    return;
  }

  if (req.method === "POST" && pathname === "/internal/generate-export") {
    void handleGenerateExport(req, res).catch((err: unknown) => {
      logger.error("export_generation_failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Export generation failed" }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.on("error", (err) => {
  logger.error("server_error", { error: err.message });
  process.exit(1);
});

server.listen(port, () => {
  logger.info("listening", { port });
});

const shutdown = () => {
  server.close(() => {
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
