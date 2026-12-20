ALTER TABLE "ChantCue" ADD CONSTRAINT "ChantCue_valid_window"
  CHECK ("startMs" >= 0 AND "endMs" > "startMs" AND "endMs" <= 86400000);
ALTER TABLE "TicketSale" ADD CONSTRAINT "TicketSale_valid_window"
  CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt");
ALTER TABLE "TicketSale" ADD CONSTRAINT "TicketSale_valid_price"
  CHECK (("priceMin" IS NULL OR "priceMin" >= 0)
    AND ("priceMax" IS NULL OR "priceMax" >= 0)
    AND ("priceMin" IS NULL OR "priceMax" IS NULL OR "priceMin" <= "priceMax"));
