import { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from './a11y'
import { createRoot } from 'react-dom/client'
import { loadLibrary, useLibrary } from './api'
import { Icon, type IconName } from './icons'
import { CataloguePage } from './pages/CataloguePage'
import { FacilitiesPage } from './pages/FacilitiesPage'
import { MachineDefectsPage } from './pages/MachineDefectsPage'
import { IncidentsPage } from './pages/IncidentsPage'
import { SummaryPage } from './pages/SummaryPage'
import { Toaster } from './notify'

// Hash ile sayfa seçimi: tek modül için router kütüphanesi gerekmez
const pages: { path: string; label: string; icon: IconName; Page: typeof CataloguePage; isNew?: boolean }[] = [
  { path: 'dashboard', label: 'Gösterge Paneli', icon: 'grid', Page: SummaryPage },
  { path: 'catalogue', label: 'Hata Kataloğu', icon: 'tag', Page: CataloguePage },
  { path: 'facilities', label: 'Tesis & Makine', icon: 'building', Page: FacilitiesPage },
  { path: 'machine-defects', label: 'Makine Hata Profili', icon: 'cog', Page: MachineDefectsPage, isNew: true },
  { path: 'incidents', label: 'Olay Kayıtları', icon: 'alert', Page: IncidentsPage, isNew: true },
]

const currentPath = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard'

const readTheme = () => {
  try {
    return (localStorage.getItem('akcelik-admin-theme') ?? localStorage.getItem('theme')) !== 'light'
  } catch {
    return true
  }
}

const App = () => {
  const [path, setPath] = useState(currentPath)
  const [dark, setDark] = useState(readTheme)
  const [menuOpen, setMenuOpen] = useState(true)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { lib, error, stale, retry } = useLibrary()
  const sidebarRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  // Mobil menü açıkken: odak menüye girer ve içinde döner, Esc kapatır, kapanınca "Menüyü aç" düğmesine döner;
  // arkadaki sayfa inert (odaklanamaz, okuyucu görmez)
  useFocusTrap(mobileOpen, sidebarRef, () => setMobileOpen(false), menuButtonRef)
  useEffect(() => {
    contentRef.current?.toggleAttribute('inert', mobileOpen)
  }, [mobileOpen])
  useEffect(() => {
    const wide = matchMedia('(min-width: 769px)')
    const close = (e: MediaQueryListEvent) => e.matches && setMobileOpen(false)
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])

  useEffect(() => {
    const onHash = () => { setPath(currentPath()); setMobileOpen(false) }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light' // BakımOS html[data-theme] ile aynı
    try {
      localStorage.setItem('akcelik-admin-theme', dark ? 'dark' : 'light')
    } catch {}
  }, [dark])

  const page = pages.find((p) => p.path === path) ?? pages[0]

  return (
    <div className="flex min-h-screen">
      <a href="#ana-icerik" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('ana-icerik')?.focus() }}>İçeriğe geç</a>
      {mobileOpen && <button className="sidebar-overlay visible" aria-label="Menüyü kapat" onClick={() => setMobileOpen(false)} />}
      <aside ref={sidebarRef} aria-label="Ana menü" className={`library-sidebar sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-r border-line bg-sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`}>
        <div className="sidebar-brand flex min-h-[60px] shrink-0 items-center gap-2.5 border-b border-line px-4 py-4">
          <div className="grid h-[34px] w-[34px] place-items-center rounded-[9px] bg-gradient-to-br from-blue-600 to-blue-700 text-[15px] font-black text-white shadow-[0_4px_14px_rgba(37,99,235,0.5)]">A</div>
          <div className="sidebar-label">
            <p className="text-[13px] font-extrabold leading-tight">AKÇELİK</p>
            <p className="text-[10px] leading-tight tracking-[0.04em] text-muted">Kalite Yönetimi</p>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2.5">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            title="Hata Kütüphanesi"
            className="sidebar-group flex w-full items-center gap-2 rounded-r-[7px] border-l-2 border-blue-500 bg-blue-600/15 py-2 pl-2.5 pr-3 text-left text-[12.5px] font-bold text-blue-700 dark:text-blue-300"
          >
            <span className="text-blue-600 dark:text-blue-400"><Icon name="tag" size={15} /></span>
            <span className="sidebar-label flex-1">Hata Kütüphanesi</span>
            <span className="sidebar-label text-muted">{menuOpen ? <Icon name="chevron-up" size={11} /> : <Icon name="chevron" size={11} />}</span>
          </button>
          <nav aria-label="Hata Kütüphanesi sayfaları" className={`mb-0.5 ml-1.5 space-y-0.5 border-l border-line pl-1.5 ${menuOpen || collapsed ? '' : 'hidden'}`}>
            {pages.map((p) => {
              const active = p === page
              return (
                <a
                  key={p.path}
                  href={`#/${p.path}`}
                  title={p.label}
                  aria-label={p.label}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 py-1.5 pr-2.5 text-xs transition-colors ${
                    active
                      ? 'rounded-r-md border-l-2 border-blue-500 bg-blue-600/10 pl-2 font-bold text-blue-700 dark:text-blue-400'
                      : 'rounded-md border-l-2 border-transparent pl-2.5 text-muted hover:bg-fg/[0.04] hover:text-fg'
                  }`}
                >
                  <Icon name={p.icon} size={12} />
                  <span className="sidebar-label flex-1">{p.label}</span>
                  {p.isNew && <span className="sidebar-label rounded-[5px] bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.06em] text-emerald-600 dark:text-emerald-400">YENİ</span>}
                </a>
              )
            })}
          </nav>
        </div>
        <div className="border-t border-line p-1.5">
          <button type="button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} aria-expanded={!collapsed} className="desktop-only w-full rounded-lg p-2 text-xs text-muted hover:bg-raised">{collapsed ? '»' : '« Menüyü daralt'}</button>
          <div className="sidebar-label px-2 py-2 text-[11px] text-muted">v1.0 — ISO 9001:2015</div>
        </div>
      </aside>

      <div ref={contentRef} className="flex min-w-0 flex-1 flex-col">
        <header className="library-topbar sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button ref={menuButtonRef} type="button" className="mobile-only rounded-lg border border-line p-2 text-muted" aria-label="Menüyü aç" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>☰</button>
            <div className="min-w-0"><h1 className="truncate text-[15px] font-bold leading-tight">{page.label}</h1><p className="mt-px hidden text-[11px] text-muted sm:block">Kalite Yönetimi · Hata Kütüphanesi</p></div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button type="button" role="switch" aria-checked={dark} aria-label={dark ? 'Aydınlık moda geç' : 'Karanlık moda geç'} title={dark ? 'Aydınlık Mod' : 'Karanlık Mod'} onClick={() => setDark(!dark)} className="theme-toggle">
              <span className="theme-toggle-knob"><Icon name={dark ? 'moon' : 'sun'} size={12} /></span>
            </button>
            <div className="flex items-center gap-2 rounded-lg px-2.5 py-[5px] text-xs font-semibold">
              <span className="library-user-avatar grid shrink-0 place-items-center rounded-full text-[10px] font-bold text-white">KM</span>
              <span className="hidden sm:inline">Kalite Müdürü</span>
            </div>
          </div>
        </header>
        <main id="ana-icerik" tabIndex={-1} className="library-page-content">
          {stale && (
            <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              <span>İşleminiz kaydedildi ama liste yenilenemedi; ekrandaki veri eski olabilir. Aynı işlemi tekrar yapmayın.</span>
              <button type="button" className="rounded-md border border-current px-3 py-1 text-xs font-semibold" onClick={() => loadLibrary().catch(() => {})}>Yeniden dene</button>
            </div>
          )}
          {error && (
            <div className="flex flex-wrap items-center gap-3 text-red-500">
              <span>Veri yüklenemedi: {error}</span>
              <button type="button" className="rounded-md border border-current px-3 py-1 text-xs font-semibold" onClick={retry}>Yeniden dene</button>
            </div>
          )}
          {!lib && !error && <div className="text-muted">Yükleniyor…</div>}
          {lib && <page.Page lib={lib} />}
        </main>
        <Toaster />
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
