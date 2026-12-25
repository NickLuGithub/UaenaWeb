CREATE TABLE "UserConcert" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "concertId" UUID,
    "eventName" TEXT NOT NULL,
    "artistName" TEXT NOT NULL,
    "venueName" TEXT,
    "city" TEXT,
    "countryCode" CHAR(2),
    "eventDate" DATE,
    "eventLocalTime" TEXT,
    "eventStartAt" TIMESTAMPTZ(3),
    "eventTimeZone" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "UserConcert_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "UserTicket" ADD COLUMN "userConcertId" UUID, ADD COLUMN "eventLocalTime" TEXT;
CREATE UNIQUE INDEX "UserConcert_id_userId_key" ON "UserConcert"("id", "userId");
CREATE INDEX "UserConcert_userId_eventDate_idx" ON "UserConcert"("userId", "eventDate");
CREATE INDEX "UserConcert_userId_concertId_idx" ON "UserConcert"("userId", "concertId");
CREATE INDEX "UserTicket_userConcertId_userId_idx" ON "UserTicket"("userConcertId", "userId");
ALTER TABLE "UserConcert" ADD CONSTRAINT "UserConcert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserConcert" ADD CONSTRAINT "UserConcert_concertId_fkey" FOREIGN KEY ("concertId") REFERENCES "Concert"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UserTicket" ADD CONSTRAINT "UserTicket_userConcertId_userId_fkey" FOREIGN KEY ("userConcertId", "userId") REFERENCES "UserConcert"("id", "userId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- 依既有票券資料建立行程，資訊不足的場次各自保留。
WITH existing AS (
    SELECT *,
        CASE WHEN "eventStartAt" IS NOT NULL AND "eventTimeZone" IS NOT NULL
            THEN to_char("eventStartAt" AT TIME ZONE "eventTimeZone", 'HH24:MI')
        END AS "localTime",
        CASE
            WHEN "concertId" IS NOT NULL THEN jsonb_build_array('public', "concertId")
            WHEN "eventDate" IS NOT NULL AND NULLIF(btrim("venueName"), '') IS NOT NULL
                THEN jsonb_build_array('ticket',
                    lower(regexp_replace(btrim(normalize("eventName", NFKC)), '\s+', ' ', 'g')),
                    lower(regexp_replace(btrim(normalize("artistName", NFKC)), '\s+', ' ', 'g')),
                    lower(regexp_replace(btrim(normalize("venueName", NFKC)), '\s+', ' ', 'g')),
                    lower(regexp_replace(btrim(normalize("city", NFKC)), '\s+', ' ', 'g')),
                    "countryCode", "eventDate", "eventStartAt")
            ELSE jsonb_build_array('standalone', "id")
        END AS "identity"
    FROM "UserTicket"
), representatives AS (
    SELECT DISTINCT ON ("userId", "identity") *
    FROM existing
    ORDER BY "userId", "identity", "createdAt", "id"
), inserted AS (
    INSERT INTO "UserConcert" ("id", "userId", "concertId", "eventName", "artistName", "venueName", "city",
        "countryCode", "eventDate", "eventLocalTime", "eventStartAt", "eventTimeZone", "createdAt", "updatedAt")
    SELECT "id", "userId", "concertId", "eventName", "artistName", "venueName", "city",
        "countryCode", "eventDate", "localTime", "eventStartAt", "eventTimeZone", "createdAt", "updatedAt"
    FROM representatives
    RETURNING "id"
)
UPDATE "UserTicket" AS ticket
SET "userConcertId" = representative."id", "eventLocalTime" = existing."localTime"
FROM existing
JOIN representatives AS representative USING ("userId", "identity")
JOIN inserted ON inserted."id" = representative."id"
WHERE ticket."id" = existing."id";
