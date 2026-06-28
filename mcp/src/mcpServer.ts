import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  listProducts,
  productsByCategory,
  listCategories,
  createProduct,
} from "./laravelClient.js";

// Hilfsfunktion: jede Tool-Antwort als JSON-Text-Content zurueckgeben.
function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: "text" as const, text: `Fehler: ${message}` }],
  };
}

// Factory: erzeugt eine frische McpServer-Instanz (stateless: 1x pro Request).
export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "laravel-shop-mcp",
    version: "0.1.0",
  });

  server.registerTool(
    "list_products",
    {
      title: "Produkte auflisten",
      description: "Listet Produkte aus dem Shop. Optional per limit begrenzbar (Default 5).",
      inputSchema: {
        limit: z.number().int().positive().max(100).optional().describe("Maximale Anzahl Produkte"),
      },
    },
    async ({ limit }) => {
      try {
        return jsonResult(await listProducts(limit ?? 5));
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "products_by_category",
    {
      title: "Produkte nach Kategorie",
      description: "Gibt alle Produkte einer Kategorie zurueck, z. B. 'sport'.",
      inputSchema: {
        category: z.string().min(1).describe("Name der Kategorie, z. B. sport"),
      },
    },
    async ({ category }) => {
      try {
        return jsonResult(await productsByCategory(category));
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "list_categories",
    {
      title: "Kategorien auflisten",
      description: "Listet alle verfuegbaren Produktkategorien.",
      inputSchema: {},
    },
    async () => {
      try {
        return jsonResult(await listCategories());
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  server.registerTool(
    "create_product",
    {
      title: "Produkt anlegen",
      description: "Legt ein neues Produkt im Shop an.",
      inputSchema: {
        name: z.string().min(1).describe("Produktname"),
        price: z.number().nonnegative().describe("Preis in Euro"),
        category: z.string().min(1).describe("Kategorie, z. B. sport"),
      },
    },
    async ({ name, price, category }) => {
      try {
        return jsonResult(await createProduct({ name, price, category }));
      } catch (err) {
        return errorResult(err);
      }
    },
  );

  return server;
}
