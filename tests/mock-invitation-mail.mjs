import { appendFileSync } from "node:fs";

// Preloaded only in the isolated Next.js test process.
if (
  !process.env.TEST_OUTBOX ||
  process.env.RESEND_API_KEY !== "fixture-only" ||
  (new URL(process.env.DATABASE_URL).hostname !== "127.0.0.1" &&
    new URL(process.env.DATABASE_URL).hostname !== "localhost")
)
  throw new Error("The mail fixture needs an isolated local database");
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url ?? input);
  if (url.href === "https://api.resend.com/emails") {
    const payload = await new Request(input, init).json();
    if (!payload.to[0].endsWith("@example.test"))
      throw new Error("Only test addresses allowed");
    if (payload.to[0] === "failed@example.test")
      return Response.json({ error: "test failure" }, { status: 503 });
    appendFileSync(process.env.TEST_OUTBOX, JSON.stringify(payload) + "\n", {
      mode: 0o600,
    });
    return Response.json({ id: "fixture" });
  }
  return original(input, init);
};
