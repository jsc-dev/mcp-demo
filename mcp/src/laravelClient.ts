// Duenner Client fuer die Laravel-Shop-API.
// Im MOCK-Modus (env MOCK=1) liefern wir Beispieldaten, damit der MCP-Showcase
// auch ohne laufendes Laravel sofort funktioniert.

export interface Product {
  id: number;
  name: string;
  price: number;
  category: string;
}

export interface Category {
  id: number;
  name: string;
}

export interface CreateProductInput {
  name: string;
  price: number;
  category: string;
}

const BASE_URL = (process.env.LARAVEL_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");
const TOKEN = process.env.LARAVEL_API_TOKEN ?? "";
const MOCK = process.env.MOCK === "1" || process.env.MOCK === "true";

// ---- Mock-Datenbestand (nur im MOCK-Modus genutzt) ----
const mockProducts: Product[] = [
  { id: 1, name: "Laufschuh Speed", price: 89.9, category: "sport" },
  { id: 2, name: "Yogamatte Pro", price: 34.5, category: "sport" },
  { id: 3, name: "Kaffeemaschine Aroma", price: 129.0, category: "haushalt" },
  { id: 4, name: "Bluetooth Kopfhoerer", price: 59.99, category: "elektronik" },
  { id: 5, name: "Fussball Match", price: 24.9, category: "sport" },
  { id: 6, name: "Schreibtischlampe LED", price: 27.0, category: "haushalt" },
  { id: 7, name: "Smartwatch Fit", price: 149.0, category: "elektronik" },
];
let mockNextId = mockProducts.length + 1;

const mockCategories: Category[] = [
  { id: 1, name: "sport" },
  { id: 2, name: "haushalt" },
  { id: 3, name: "elektronik" },
];

// ---- HTTP-Helper ----
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Laravel API ${res.status} ${res.statusText} bei ${path}${body ? `: ${body}` : ""}`);
  }
  return (await res.json()) as T;
}

// Laravel-Resource-Antworten kommen oft als { data: [...] }.
function unwrap<T>(payload: T | { data: T }): T {
  if (payload && typeof payload === "object" && "data" in (payload as Record<string, unknown>)) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

// ---- Oeffentliche API ----
export async function listProducts(limit = 5): Promise<Product[]> {
  if (MOCK) return mockProducts.slice(0, limit);
  const data = unwrap<Product[]>(await api<Product[] | { data: Product[] }>(`/api/products?limit=${limit}`));
  return data.slice(0, limit);
}

export async function productsByCategory(category: string): Promise<Product[]> {
  if (MOCK) {
    const c = category.toLowerCase();
    return mockProducts.filter((p) => p.category.toLowerCase() === c);
  }
  return unwrap<Product[]>(
    await api<Product[] | { data: Product[] }>(`/api/products?category=${encodeURIComponent(category)}`),
  );
}

export async function listCategories(): Promise<Category[]> {
  if (MOCK) return mockCategories;
  return unwrap<Category[]>(await api<Category[] | { data: Category[] }>(`/api/categories`));
}

export async function createProduct(input: CreateProductInput): Promise<Product> {
  if (MOCK) {
    const product: Product = { id: mockNextId++, ...input };
    mockProducts.push(product);
    if (!mockCategories.some((c) => c.name.toLowerCase() === input.category.toLowerCase())) {
      mockCategories.push({ id: mockCategories.length + 1, name: input.category });
    }
    return product;
  }
  return unwrap<Product>(
    await api<Product | { data: Product }>(`/api/products`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}

export const config = { BASE_URL, MOCK };
