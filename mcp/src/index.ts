import express, { type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpServer } from "./mcpServer.js";
import { config } from "./laravelClient.js";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.use(express.json());

// Healthcheck (nicht-MCP) zum schnellen Pruefen via curl / nginx.
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", mock: config.MOCK, laravel: config.BASE_URL });
});

// MCP Streamable HTTP, stateless: pro Request eine frische Server+Transport-
// Instanz, kein Session-State. Robust und einfach hinter einem Reverse Proxy.
app.post("/mcp", async (req: Request, res: Response) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
  });

  res.on("close", () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null,
      });
    }
  }
});

// Im stateless Modus gibt es keine GET-Streams / Session-Termination.
const methodNotAllowed = (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed (stateless server)." },
    id: null,
  });
};
app.get("/mcp", methodNotAllowed);
app.delete("/mcp", methodNotAllowed);

app.listen(PORT, () => {
  console.log(`MCP HTTP server lauscht auf http://127.0.0.1:${PORT}/mcp`);
  console.log(`MOCK=${config.MOCK} | Laravel=${config.BASE_URL}`);
});
