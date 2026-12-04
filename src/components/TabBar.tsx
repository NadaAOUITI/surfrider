// Mobile bottom tab bar: Accueil · Mes sessions · [+] · Spots · Menu.
// The big central "+" starts "J'ai surfé". The menu holds the link to the
// Espace Surfrider dashboard.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { navigate, PATHS } from '../lib/router'
import { IconChart, IconClose, IconHome, IconLog, IconMenu, IconPin, IconPlus } from './icons'
import styles from './TabBar.module.css'

export type Tab = 'home' | 'sessions' | 'spots'

export function TabBar({ active, onPlus }: { active: Tab | null; onPlus: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)

  // Close the menu with Escape or a tap outside.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menuRef.current?.contains(t) && !menuButton.current?.contains(t)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [menuOpen])

  const tab = (id: Tab, label: string, href: string, icon: ReactNode) => (
    <a
      href={href}
      className={styles.tab}
      aria-current={active === id ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        setMenuOpen(false)
        if (active !== id) navigate(href)
      }}
    >
      {icon}
      <span>{label}</span>
    </a>
  )

  return (
    <>
      {/* keeps the end of the page clear of the fixed bar */}
      <div className={styles.spacer} aria-hidden="true" />
      <nav className={styles.bar} aria-label="Navigation principale">
        <div className={styles.inner}>
          {tab('home', 'Accueil', PATHS.home, <IconHome size={26} />)}
          {tab('sessions', 'Mes sessions', PATHS.sessions, <IconLog size={26} />)}
          <button type="button" className={styles.plus} onClick={onPlus} aria-label="J’ai surfé : noter une session">
            <IconPlus size={34} />
          </button>
          {tab('spots', 'Spots', PATHS.spots, <IconPin size={26} />)}
          <button
            ref={menuButton}
            type="button"
            className={styles.tab}
            aria-expanded={menuOpen}
            aria-controls="app-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <IconClose size={26} /> : <IconMenu size={26} />}
            <span>Menu</span>
          </button>
        </div>
        {menuOpen && (
          <div ref={menuRef} id="app-menu" className={styles.menu}>
            <a href={PATHS.dashboard} className={styles.menuItem}>
              <IconChart size={24} />
              <span>
                <b>Espace Surfrider</b>
                <small>Voir les données collectées</small>
              </span>
            </a>
            <a
              href="/app/nettoie"
              className={styles.menuItem}
              onClick={(e) => {
                e.preventDefault()
                setMenuOpen(false)
                navigate('/app/nettoie')
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 22 }}>
                🧽
              </span>
              <span>
                <b>Jeu : Nettoie le spot</b>
                <small>Casse les vrais signalements de pollution</small>
              </span>
            </a>
            <a
              href="/app/nettoie/tempete"
              className={styles.menuItem}
              onClick={(e) => {
                e.preventDefault()
                setMenuOpen(false)
                navigate('/app/nettoie/tempete')
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 22 }}>
                🌪️
              </span>
              <span>
                <b>Mode Tempête</b>
                <small>Démolis le site Écume (défi)</small>
              </span>
            </a>
            <a
              href="/"
              className={styles.menuItem}
              onClick={(e) => {
                e.preventDefault()
                setMenuOpen(false)
                navigate('/')
              }}
            >
              <IconHome size={24} />
              <span>
                <b>Présentation d’Écume</b>
                <small>Page d’accueil du site</small>
              </span>
            </a>
            <p className={styles.menuNote}>
              Écume · logiciel libre (MIT) · Nuit de l’Info 2026
              <br />
              Prévisions : Open-Meteo.com (CC BY 4.0)
            </p>
          </div>
        )}
      </nav>
    </>
  )
}
