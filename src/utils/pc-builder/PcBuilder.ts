/** The products of the PC Builder catalog, by the name its API gives them. */
export const PRODUCTS = {
  cpu: "CPU",
  gpu: "GPU",
  graphic_card: "Graphic Card",
  mainboard: "Mainboard",
  ram: "RAM",
  ssd: "SSD",
  hdd: "HDD",
  psu: "PSU",
  case: "Case",
  cooler: "Cooler",
  aio: "AIO",
  fan: "Fan",
  cpu_block: "CPU Block",
  pump: "Pump",
  radiator: "Radiator",
} as const;

export type Product = keyof typeof PRODUCTS;

export const isProduct = (value: string): value is Product => Object.keys(PRODUCTS).includes(value);

/** A part with the values the API gives with it, which depend on its product. */
export type Part = { id: string; part: Product; name: string } & Record<string, unknown>;

export type BuildIssue = { message: string; severity: string };

/** A shop selling a part. */
export type Offer = {
  retailer: string;
  price: number;
  link: string;
  /** False too when the price was not read again for long. */
  inStock: boolean;
  /** When the price was read. */
  date: Date;
};

/** By the id of the part, those nobody sells left out. */
export type Offers = Record<string, Offer[]>;

/** The offers, why they could not be read, or nothing when this PC Builder has no prices. */
export type Prices = Offers | string | undefined;

export type SharedBuild = {
  name: string;
  updatedAt: Date;
  /** The parts, one repeated when it is used several times. */
  parts: Part[];
  /** How many of its parts left the catalog. */
  missing: number;
  /** The problems found, or why they could not be looked for. */
  issues: BuildIssue[] | string;
  prices: Prices;
};

/** What went wrong with PC Builder, to tell as it is. */
export class PcBuilderError extends Error {
  constructor(message: string, readonly cause?: unknown, readonly status?: number) {
    super(message);
  }
}

type Options = { timeoutMs?: number };

const TIMEOUT = 10_000;
const CSRF_COOKIE = "CSRF_Token";

/** Reads the catalog and the shared builds of a PC Builder through its API. */
export class PcBuilder {
  /** @param address The address of the API, like http://localhost:5000/api. */
  constructor(private readonly address: () => string | undefined) {}

  async search(
    q: string,
    { product, page = 1, limit, ...options }: Options & { product?: Product; page?: number; limit: number }
  ): Promise<{ parts: Part[]; total: number }> {
    const query = new URLSearchParams({ q, page: String(page), limit: String(limit) });
    const { list, total } = record(await this.json(`/part${product ? `/${product}` : ""}?${query}`, options));
    if (!Array.isArray(list) || typeof total !== "number") throw unexpected();
    return { parts: list.map(readPart), total };
  }

  /** Every specification of a part. */
  async part(product: Product, idOrSlug: string): Promise<Part> {
    return readPart(await this.json(`/part/${product}/${encodeURIComponent(idOrSlug)}`));
  }

  /** A build shared with a link, with its compatibility problems. */
  async sharedBuild(shareId: string): Promise<SharedBuild> {
    const build = record(await this.json(`/saved-build/shared/${encodeURIComponent(shareId)}`));
    const updatedAt = new Date(String(build.updatedAt));
    if (typeof build.name !== "string" || Number.isNaN(updatedAt.getTime())) throw unexpected();

    const parts: Part[] = [];
    const ids: Record<string, string | string[]> = {};
    for (const [product, value] of Object.entries(record(build.details))) {
      const found = (Array.isArray(value) ? value : [value]).map(readPart);
      parts.push(...found);
      ids[product] = Array.isArray(value) ? found.map(({ id }) => id) : found[0].id;
    }
    const [issues, prices] = await Promise.all([this.issues(ids), this.prices(parts.map(({ id }) => id))]);
    return {
      name: build.name,
      updatedAt,
      parts,
      missing: Number(build.missing) || 0,
      issues,
      prices,
    };
  }

  /** Where the parts are sold: they are worth showing even without it. */
  async prices(ids: string[]): Promise<Prices> {
    if (ids.length === 0) return {};
    try {
      const offers = record(await this.json(`/retail/offers?parts=${[...new Set(ids)].join(",")}`));
      return Object.fromEntries(
        Object.entries(offers).map(([id, list]) => {
          if (!Array.isArray(list)) throw unexpected();
          return [id, list.map(readOffer)];
        })
      );
    } catch (error) {
      if (!(error instanceof PcBuilderError)) throw error;
      // An older PC Builder does not have the address
      return error.status === 404 ? undefined : error.message;
    }
  }

  /** The parts are worth showing even when they cannot be checked. */
  private async issues(ids: Record<string, string | string[]>): Promise<BuildIssue[] | string> {
    try {
      const { issues } = record(await this.post("/build/validate", ids));
      if (!Array.isArray(issues)) throw unexpected();
      return issues.map((issue) => {
        const { message, severity } = record(issue);
        return { message: String(message), severity: String(severity) };
      });
    } catch (error) {
      if (error instanceof PcBuilderError) return error.message;
      throw error;
    }
  }

  /** The API only takes a POST which repeats in a header the token of its cookie. */
  private async post(path: string, body: unknown) {
    const cookie = (await this.request("/auth/csrf")).headers
      .getSetCookie()
      .map((line) => line.split(";")[0])
      .find((pair) => pair.startsWith(`${CSRF_COOKIE}=`));
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (cookie) {
      headers.cookie = cookie;
      headers["x-csrf-token"] = decodeURIComponent(cookie.slice(CSRF_COOKIE.length + 1));
    }
    return readJson(await this.request(path, {}, { method: "POST", headers, body: JSON.stringify(body) }));
  }

  private async json(path: string, options?: Options) {
    return readJson(await this.request(path, options));
  }

  private async request(path: string, { timeoutMs = TIMEOUT }: Options = {}, init: RequestInit = {}) {
    const address = this.address();
    if (!address) throw new PcBuilderError("PC Builder is not connected: set pc.api in the console of the bot first");

    let response: Response;
    try {
      response = await fetch(`${address.replace(/\/+$/, "")}${path}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new PcBuilderError("PC Builder does not answer, it may be turned off", error);
    }
    if (response.ok) return response;
    throw new PcBuilderError(
      (await refusal(response)) ?? `PC Builder answered with the error ${response.status}`,
      undefined,
      response.status
    );
  }
}

const unexpected = () => new PcBuilderError("PC Builder gave an answer the bot does not understand");

/** Why the API refuses, in its own words. */
async function refusal(response: Response): Promise<string | undefined> {
  try {
    const { message } = record(await response.json());
    if (message) return `PC Builder: ${Array.isArray(message) ? message.join("; ") : message}`;
  } catch {
    // Not from the API itself, like the page of a proxy: the status says it all
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw new PcBuilderError(unexpected().message, error);
  }
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw unexpected();
  return value as Record<string, unknown>;
}

function readOffer(value: unknown): Offer {
  const { retailer, price, link, availability, updatedAt } = record(value);
  const date = new Date(String(updatedAt));
  if (
    typeof retailer !== "string" ||
    typeof price !== "number" ||
    typeof link !== "string" ||
    !/^https?:\/\//.test(link) ||
    !URL.canParse(link) ||
    Number.isNaN(date.getTime())
  ) {
    throw unexpected();
  }
  return { retailer, price, link, inStock: availability === true, date };
}

function readPart(value: unknown): Part {
  const { id, part, name, ...rest } = record(value);
  if (typeof id !== "string" || typeof name !== "string" || typeof part !== "string" || !isProduct(part)) {
    throw unexpected();
  }
  return { ...rest, id, part, name };
}
