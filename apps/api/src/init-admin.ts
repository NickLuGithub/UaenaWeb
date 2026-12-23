import { db } from '@uaena/database'
import { loginInput } from '@uaena/validation'
import { hashPassword } from './auth'

const member=process.argv.includes('--member')
async function initAdmin() {
  const email = (member?process.env.MEMBER_EMAIL:process.env.ADMIN_EMAIL)?.trim().toLowerCase()
  if (!email) throw new Error('請設定帳號信箱')
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    console.log('帳號已存在。')
    return
  }
  const { password } = loginInput.parse({ email, password: member?process.env.MEMBER_PASSWORD:process.env.ADMIN_PASSWORD })
  if (password.length < 16) throw new Error('密碼至少須有 16 字元')
  const roleName=member?'MEMBER':'ADMIN'
  const role = await db.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName } })
  await db.user.upsert({ where: { email }, update: {}, create: { email, roleId: role.id, passwordHash: await hashPassword(password) } })
  console.log('帳號已初始化。')
}

initAdmin().catch(error => {
  console.error(error instanceof Error ? error.message : '管理員初始化失敗')
  process.exitCode = 1
}).finally(() => db.$disconnect())
