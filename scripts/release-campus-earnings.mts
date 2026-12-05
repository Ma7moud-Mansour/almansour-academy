import postgres from "postgres";
import { lockProfile, releaseDue } from "../app/campus/finance.ts";
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const local = ["localhost", "127.0.0.1", "[::1]"].includes(
  new URL(url).hostname,
);
const ssl =
  process.env.DATABASE_SSL === "disable"
    ? false
    : process.env.DATABASE_SSL === "require" || !local
      ? "require"
      : false;
const db = postgres(url, { max: 1, ssl, connect_timeout: 15 });
try {
  let owners = 0;
  for (;;) {
    const batch =
      await db`select distinct ambassador_id from campus_orders where ambassador_id is not null and verified is not null and released is null and maturity<=now() order by ambassador_id limit 100`;
    if (!batch.length) break;
    for (const row of batch) {
      await db.begin(async (tx) => {
        await lockProfile(tx, row.ambassador_id);
        await releaseDue(tx, row.ambassador_id);
      });
      owners++;
    }
  }
  console.log("Campus earnings release completed for %d wallets.", owners);
} finally {
  await db.end();
}
