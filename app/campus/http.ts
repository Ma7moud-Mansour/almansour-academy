import { ProgramError, requireValue } from "./rules";
export async function readBody(request: Request) {
  requireValue(
    request.headers.get("content-type")?.includes("application/json"),
    "JSON required.",
  );
  const reader = request.body?.getReader();
  requireValue(reader, "Empty request.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 512 * 1024) {
      await reader.cancel();
      throw new ProgramError("Request too large.");
    }
    chunks.push(value);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  requireValue(
    body && typeof body === "object" && !Array.isArray(body),
    "Invalid request.",
  );
  return body as Record<string, unknown>;
}
export function failure(error: unknown) {
  if (error instanceof ProgramError || error instanceof SyntaxError)
    return Response.json(
      { error: error instanceof SyntaxError ? "Invalid JSON." : error.message },
      { status: 400 },
    );
  const code = (error as { code?: string })?.code;
  if (
    code &&
    [
      "23505",
      "23503",
      "23514",
      "22007",
      "22008",
      "22P02",
      "40001",
      "40P01",
    ].includes(code)
  )
    return Response.json(
      {
        error:
          "The record has changed or contains an invalid value. Review it and retry.",
      },
      { status: 409 },
    );
  console.error("Campus program request failed", code ?? "internal");
  return Response.json(
    { error: "The request could not be completed. Please try again." },
    { status: 500 },
  );
}
