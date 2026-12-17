-- Additive lookups for month close and per-receipt reconciliation.
-- On large live tables prebuild these exact indexes concurrently outside the migrator.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS campus_refund_order ON campus_refunds(order_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS campus_ledger_order ON campus_ledger(order_id) WHERE order_id IS NOT NULL;
