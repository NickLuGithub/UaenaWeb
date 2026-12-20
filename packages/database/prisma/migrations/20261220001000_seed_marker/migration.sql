ALTER TABLE "Artist" ADD COLUMN "demoSeededAt" TIMESTAMPTZ(3);
UPDATE "Artist" artist
SET "demoSeededAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "Tour" tour
  WHERE tour."artistId" = artist."id" AND tour."isDemo" AND tour."title" = 'UAENA 示範巡演'
);
