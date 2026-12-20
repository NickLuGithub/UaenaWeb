import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { Appearance, SiteLayout } from './components/layout'
import { BackLink, DataState } from './components/common'
import { Home } from './pages/home'
import { ConcertDetail, NewsDetail, NewsList, SongList } from './pages/content'
const ConcertList = lazy(() => import('./pages/concerts').then(module => ({ default: module.ConcertList })))
const Practice = lazy(() => import('./pages/practice').then(module => ({ default: module.Practice })))
const Admin = lazy(() => import('./pages/admin').then(module => ({ default: module.Admin })))
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } })
const root = document.getElementById('root')
if (!root) throw new Error('找不到應用程式入口')
createRoot(root).render(
  <QueryClientProvider client={client}><MotionConfig reducedMotion="user"><BrowserRouter>
    <Appearance />
    <Routes>
      <Route path="/admin/:section?" element={<Suspense fallback={<DataState loading />}><Admin /></Suspense>} />
      <Route element={<SiteLayout />}>
        <Route index element={<Home />} />
        <Route path="/news" element={<NewsList />} />
        <Route path="/news/:slug" element={<NewsDetail />} />
        <Route path="/concerts" element={<Suspense fallback={<DataState loading />}><ConcertList /></Suspense>} />
        <Route path="/concerts/:id" element={<ConcertDetail />} />
        <Route path="/fan-chant" element={<SongList />} />
        <Route path="/fan-chant/:songId" element={<Suspense fallback={<DataState loading />}><Practice /></Suspense>} />
        <Route path="*" element={<div className="container interior"><BackLink to="/">返回首頁</BackLink><DataState empty="找不到這個頁面" /></div>} />
      </Route>
    </Routes>
  </BrowserRouter></MotionConfig></QueryClientProvider>
)
