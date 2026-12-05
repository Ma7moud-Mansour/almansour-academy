CREATE FUNCTION campus_reject_ledger_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Post an offsetting campus ledger entry instead of changing history';
END
$$;
--> statement-breakpoint
CREATE TRIGGER campus_ledger_append_only BEFORE UPDATE OR DELETE ON campus_ledger
FOR EACH ROW EXECUTE FUNCTION campus_reject_ledger_edit();
