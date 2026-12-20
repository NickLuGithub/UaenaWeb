ALTER TABLE "Concert" ADD COLUMN "localDate" DATE;
CREATE INDEX "Concert_artistId_status_localDate_idx" ON "Concert"("artistId", "status", "localDate");
