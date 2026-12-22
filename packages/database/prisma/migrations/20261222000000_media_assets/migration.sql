CREATE TYPE "MediaCategory" AS ENUM ('PHOTO', 'NEWS', 'CONCERT_POSTER', 'ALBUM_COVER', 'DESIGN');
CREATE TYPE "MediaSourceType" AS ENUM ('OWNER_PHOTO', 'USER_PROVIDED', 'LICENSED_OFFICIAL', 'PUBLIC_DOMAIN', 'OPEN_LICENSE', 'LICENSED_DESIGN', 'UNKNOWN');
CREATE TYPE "MediaReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'DISABLED');

CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "category" "MediaCategory" NOT NULL DEFAULT 'PHOTO',
    "altText" TEXT NOT NULL DEFAULT '',
    "sourceType" "MediaSourceType" NOT NULL DEFAULT 'UNKNOWN',
    "sourceUrl" TEXT,
    "photographer" TEXT,
    "rightsHolder" TEXT,
    "licenseType" TEXT,
    "licenseEvidence" TEXT,
    "licenseUrl" TEXT,
    "licenseScope" TEXT,
    "attribution" TEXT,
    "isAiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "reviewStatus" "MediaReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MediaAsset_approval_check" CHECK (
      "reviewStatus" <> 'APPROVED' OR (
        NOT "isAiGenerated" AND "sourceType" <> 'UNKNOWN' AND "reviewedBy" IS NOT NULL AND "reviewedAt" IS NOT NULL
        AND length(btrim("altText")) > 0
        AND coalesce(length(btrim("rightsHolder")), 0) > 0
        AND coalesce(length(btrim("licenseType")), 0) > 0
        AND coalesce(length(btrim("licenseEvidence")), 0) > 0
        AND coalesce(length(btrim("licenseScope")), 0) > 0
        AND coalesce(length(btrim("attribution")), 0) > 0
      )
    )
);
CREATE UNIQUE INDEX "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");

CREATE TABLE "HomeHero" (
    "id" TEXT NOT NULL DEFAULT 'home',
    "mediaId" UUID NOT NULL,
    "desktopX" INTEGER NOT NULL DEFAULT 50,
    "desktopY" INTEGER NOT NULL DEFAULT 50,
    "mobileX" INTEGER NOT NULL DEFAULT 50,
    "mobileY" INTEGER NOT NULL DEFAULT 50,
    CONSTRAINT "HomeHero_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HomeHero_singleton_check" CHECK ("id" = 'home'),
    CONSTRAINT "HomeHero_crop_check" CHECK (
      "desktopX" BETWEEN 0 AND 100 AND "desktopY" BETWEEN 0 AND 100
      AND "mobileX" BETWEEN 0 AND 100 AND "mobileY" BETWEEN 0 AND 100
    ),
    CONSTRAINT "HomeHero_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "HomeHero_mediaId_key" ON "HomeHero"("mediaId");

ALTER TABLE "News" ADD COLUMN "mediaId" UUID;
ALTER TABLE "Concert" ADD COLUMN "posterId" UUID;
ALTER TABLE "Album" ADD COLUMN "coverId" UUID;
CREATE INDEX "News_mediaId_idx" ON "News"("mediaId");
CREATE INDEX "Concert_posterId_idx" ON "Concert"("posterId");
CREATE INDEX "Album_coverId_idx" ON "Album"("coverId");
ALTER TABLE "News" ADD CONSTRAINT "News_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Concert" ADD CONSTRAINT "Concert_posterId_fkey" FOREIGN KEY ("posterId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Album" ADD CONSTRAINT "Album_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
