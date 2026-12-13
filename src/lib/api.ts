import { z } from "zod";
import { transferBundleSchema, type TransferBundle } from "./storage-model";

const successEnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.unknown(),
});

const failureEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

const apiProductSchema = z.object({
  barcode: z.string(),
  productName: z.string(),
  brand: z.string().nullable(),
  imageUrl: z.string().nullable(),
  nutriScore: z.string().nullable(),
  ingredientsText: z.string(),
  allergensTags: z.array(z.string()),
  additivesTags: z.array(z.string()),
  hasIngredients: z.boolean(),
});

const communityProductSchema = z.object({
  id: z.string(),
  barcode: z.string(),
  productName: z.string(),
  brand: z.string().nullable(),
  imageUrl: z.string().nullable(),
  nutriScore: z.string().nullable(),
  latestHealthScore: z.number(),
  totalScans: z.number(),
  safeCount: z.number(),
  cautionCount: z.number(),
  avoidCount: z.number(),
});

const communityTrendingSchema = z.object({
  mostScannedProducts: z.array(communityProductSchema),
  highestHealthScorePicks: z.array(communityProductSchema),
  mostFlaggedProducts: z.array(communityProductSchema),
  topFlaggedAllergens: z.array(z.object({ name: z.string(), count: z.number() })),
  topFlaggedAdditives: z.array(z.object({ name: z.string(), count: z.number() })),
});

const nutritionAnalysisSchema = z.object({
  safetyVerdict: z.enum(["SAFE", "CAUTION", "AVOID"]),
  healthScore: z.number().int().min(0).max(100),
  flaggedIngredients: z.array(z.string()),
  additives: z.array(z.string()),
  healthierSwaps: z.array(z.string()),
  summary: z.string().min(1),
});

const scanPrepareResultSchema = z.object({ scanJobId: z.string().uuid() });
const transferExportResultSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  expiresInSeconds: z.number().int().positive(),
});
const streamStepSchema = z.object({
  step: z.enum([
    "checking_cache",
    "parsing_ingredients",
    "checking_allergens",
    "scoring_nutrition",
  ]),
});
const streamErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

export type ApiProduct = z.infer<typeof apiProductSchema>;
export type CommunityProduct = z.infer<typeof communityProductSchema>;
export type CommunityTrending = z.infer<typeof communityTrendingSchema>;
export type NutritionAnalysis = z.infer<typeof nutritionAnalysisSchema>;
export type ScanPrepareRequest = {
  barcode?: string;
  productName?: string;
  brand?: string | null;
  imageUrl?: string | null;
  nutriScore?: "A" | "B" | "C" | "D" | "E" | null;
  sourceType: "BARCODE" | "SEARCH" | "OCR" | "MANUAL";
  ingredientsText: string;
  profile: TransferBundle["profile"];
};
export type ScanStreamEvent =
  | { type: "step"; data: z.infer<typeof streamStepSchema> }
  | { type: "complete"; data: NutritionAnalysis }
  | { type: "error"; data: z.infer<typeof streamErrorSchema> };

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";

async function parseResponseBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw new ApiClientError(
      "INVALID_API_RESPONSE",
      "The server returned an invalid response.",
      response.status,
      error,
    );
  }
}

async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  const payload = await parseResponseBody(response);
  const failure = failureEnvelopeSchema.safeParse(payload);
  if (failure.success) {
    throw new ApiClientError(
      failure.data.error.code,
      failure.data.error.message,
      response.status,
      failure.data.error.details,
    );
  }

  if (!response.ok) {
    throw new ApiClientError("HTTP_ERROR", "The API request failed.", response.status);
  }

  const envelope = successEnvelopeSchema.safeParse(payload);
  if (!envelope.success) {
    throw new ApiClientError("INVALID_API_RESPONSE", "The server returned an invalid response.", response.status);
  }

  const result = schema.safeParse(envelope.data.data);
  if (!result.success) {
    throw new ApiClientError("INVALID_API_RESPONSE", "The server returned unexpected data.", response.status);
  }
  return result.data;
}

function jsonRequest(method: "POST", body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

function parseStreamEvent(block: string): { event: string; data: unknown } | null {
  let event = "message";
  const dataLines: string[] = [];

  for (const line of block.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith(":")) continue;
    const separator = line.indexOf(":");
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? "" : line.slice(separator + 1).replace(/^ /, "");
    if (field === "event") event = value;
    if (field === "data") dataLines.push(value);
  }

  if (dataLines.length === 0) return null;
  try {
    return { event, data: JSON.parse(dataLines.join("\n")) as unknown };
  } catch (error) {
    throw new ApiClientError("INVALID_STREAM_RESPONSE", "The scan stream returned invalid data.", 200, error);
  }
}

export const api = {
  getProductByBarcode(barcode: string): Promise<ApiProduct> {
    return request(
      `/api/products/barcode/${encodeURIComponent(barcode)}`,
      apiProductSchema,
    );
  },

  searchProducts(query: string): Promise<ApiProduct[]> {
    return request(
      `/api/products/search?q=${encodeURIComponent(query)}`,
      z.array(apiProductSchema),
    );
  },

  getCommunityTrending(): Promise<CommunityTrending> {
    return request("/api/community/trending", communityTrendingSchema);
  },

  prepareScan(input: ScanPrepareRequest): Promise<{ scanJobId: string }> {
    return request(
      "/api/scans/prepare",
      scanPrepareResultSchema,
      jsonRequest("POST", input),
    );
  },

  async streamScan(
    scanJobId: string,
    onEvent?: (event: ScanStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<NutritionAnalysis> {
    const response = await fetch(
      `${API_BASE_URL}/api/scans/stream/${encodeURIComponent(scanJobId)}`,
      { headers: { Accept: "text/event-stream" }, signal },
    );

    if (!response.ok) {
      const payload = await parseResponseBody(response);
      const failure = failureEnvelopeSchema.safeParse(payload);
      if (failure.success) {
        throw new ApiClientError(
          failure.data.error.code,
          failure.data.error.message,
          response.status,
          failure.data.error.details,
        );
      }
      throw new ApiClientError("HTTP_ERROR", "The scan stream request failed.", response.status);
    }

    if (!response.body) {
      throw new ApiClientError("INVALID_STREAM_RESPONSE", "The scan stream is unavailable.", response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const deliverBlock = (block: string): NutritionAnalysis | null => {
      const parsed = parseStreamEvent(block);
      if (!parsed) return null;

      if (parsed.event === "step") {
        const step = streamStepSchema.safeParse(parsed.data);
        if (!step.success) {
          throw new ApiClientError("INVALID_STREAM_RESPONSE", "The scan stream returned an invalid step.", 200);
        }
        onEvent?.({ type: "step", data: step.data });
        return null;
      }

      if (parsed.event === "error") {
        const streamError = streamErrorSchema.safeParse(parsed.data);
        if (!streamError.success) {
          throw new ApiClientError("INVALID_STREAM_RESPONSE", "The scan stream returned an invalid error.", 200);
        }
        onEvent?.({ type: "error", data: streamError.data });
        throw new ApiClientError(
          streamError.data.code,
          streamError.data.message,
          response.status,
          streamError.data.details,
        );
      }

      if (parsed.event === "complete") {
        const complete = z.object({ verdict: nutritionAnalysisSchema }).safeParse(parsed.data);
        if (!complete.success) {
          throw new ApiClientError("INVALID_STREAM_RESPONSE", "The scan stream returned an invalid verdict.", 200);
        }
        onEvent?.({ type: "complete", data: complete.data.verdict });
        return complete.data.verdict;
      }

      return null;
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: !done });
        if (done) buffer += decoder.decode();

        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const result = deliverBlock(buffer.slice(0, boundary));
          if (result) return result;
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }

        if (done) {
          if (buffer.trim()) {
            const result = deliverBlock(buffer);
            if (result) return result;
          }
          break;
        }
      }
    } finally {
      reader.releaseLock();
    }

    throw new ApiClientError(
      "SCAN_STREAM_INCOMPLETE",
      "The scan stream ended before returning an analysis.",
      response.status,
    );
  },

  exportTransfer(bundle: TransferBundle): Promise<{ code: string; expiresInSeconds: number }> {
    const validatedBundle = transferBundleSchema.parse(bundle);
    return request(
      "/api/transfer/export",
      transferExportResultSchema,
      jsonRequest("POST", validatedBundle),
    );
  },

  importTransfer(code: string): Promise<TransferBundle> {
    return request(
      "/api/transfer/import",
      transferBundleSchema,
      jsonRequest("POST", { code }),
    );
  },
};
