import { RecruitmentValidationError } from "./validation.ts";

const MAX_JSON_BYTES = 128 * 1024;

export async function readRecruitmentJson(
  request: Request,
): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new RecruitmentValidationError("JSON content type is required.", {}, 415);
  }
  const reader = request.body?.getReader();
  if (!reader) {
    throw new RecruitmentValidationError("Empty request body.", {}, 400);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new RecruitmentValidationError("Request payload is too large.", {}, 413);
    }
    chunks.push(value);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RecruitmentValidationError("Invalid JSON body.", {}, 400);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RecruitmentValidationError("JSON object expected.", {}, 400);
  }
  return parsed as Record<string, unknown>;
}

export function recruitmentErrorResponse(error: unknown): Response {
  if (error instanceof RecruitmentValidationError) {
    return Response.json(
      {
        ok: false,
        error: error.message,
        fieldErrors: error.fieldErrors,
      },
      {
        status: error.statusCode,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  const pgCode = (error as { code?: string } | null)?.code;
  if (pgCode === "23505") {
    return Response.json(
      {
        ok: false,
        error:
          "A conflicting record already exists. Please check your details and try again.",
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (pgCode && ["23503", "23514", "22P02", "22007"].includes(pgCode)) {
    return Response.json(
      {
        ok: false,
        error: "One or more submitted values are invalid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("Recruitment API failure:", pgCode ?? "internal");
  return Response.json(
    {
      ok: false,
      error: "Unable to complete your request right now. Please try again.",
    },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export function parsePositiveIntId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new RecruitmentValidationError("Invalid identifier.", {}, 400);
  }
  return id;
}
