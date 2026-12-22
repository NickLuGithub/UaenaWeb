import { db } from '../src/index'

try {
  const [result] = await db.$queryRaw<{ approved: number; violations: number }[]>`
    SELECT count(*)::int AS approved, count(*) FILTER (WHERE
      m."isAiGenerated" OR m."sourceType" = 'UNKNOWN' OR m."reviewedAt" IS NULL OR m."reviewedBy" IS NULL
      OR btrim(m."altText") = '' OR coalesce(btrim(m."rightsHolder"), '') = ''
      OR coalesce(btrim(m."licenseType"), '') = '' OR coalesce(btrim(m."licenseEvidence"), '') = ''
      OR coalesce(btrim(m."licenseScope"), '') = '' OR coalesce(btrim(m."attribution"), '') = ''
      OR (m."sourceType" = 'OWNER_PHOTO' AND coalesce(btrim(m."photographer"), '') = '')
      OR NOT EXISTS (
        SELECT 1 FROM "AuditLog" a WHERE a."recordId" = m."id" AND a."resource" = 'media' AND a."action" = 'APPROVED'
      )
    )::int AS violations
    FROM "MediaAsset" m WHERE m."reviewStatus" = 'APPROVED'
  `
  if (!result || result.violations) {
    console.error(`已核准素材中有 ${result?.violations ?? '未知'} 筆缺少完整審核或授權紀錄。`)
    process.exitCode = 1
  } else console.log(`已核准素材審核紀錄檢查通過，共 ${result.approved} 筆。`)
} finally {
  await db.$disconnect()
}
