import { Wallet } from '../../../../views/wallet'

export const metadata = { title: '我的票夾', robots: { index: false, follow: false } }

export default async function WalletPage({params}:{params:Promise<{path?:string[]}>}) {
  const path=(await params).path??[]
  return <Wallet key={path.join('/')} path={path} />
}
