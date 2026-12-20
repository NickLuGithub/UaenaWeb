import { db } from '@uaena/database'
import { loginInput } from '@uaena/validation'
import { hashPassword } from './auth'

async function initAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  if (!email) throw new Error('請設定 ADMIN_EMAIL')
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    console.log('管理員帳號已存在。')
    return
  }
  const { password } = loginInput.parse({ email, password: process.env.ADMIN_PASSWORD })
  if (password.length < 16) throw new Error('ADMIN_PASSWORD 至少須有 16 字元')
  const role = await db.role.upsert({ where: { name: 'ADMIN' }, update: {}, create: { name: 'ADMIN' } })
  await db.user.upsert({ where: { email }, update: {}, create: { email, roleId: role.id, passwordHash: await hashPassword(password) } })
  console.log('管理員帳號已初始化。')
}

initAdmin().catch(error => {
  console.error(error instanceof Error ? error.message : '管理員初始化失敗')
  process.exitCode = 1
}).finally(() => db.$disconnect())
