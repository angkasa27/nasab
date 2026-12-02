import { useEffect } from 'react'

/** The sprout on a white tile. `ink` colours the sprout: a CSS colour, or var(--accent) to follow the mode. */
const logoSvg = (ink: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#fdfdfc"/><path d="M32 52 V30" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M32 36 C32 24 24 16 12 16 C12 28 20 36 32 36 Z" fill="${ink}"/><path d="M32 30 C32 19 39 12 52 12 C52 23 44 30 32 30 Z" fill="${ink}"/></svg>`

/** The logo in the page: the sprout takes the mode's accent, and fades with it on a mode switch. */
export function Logo({ size, className = '' }: { size: number; className?: string }) {
  return <span className={`logo ${className}`} style={{ width: size, height: size }} aria-hidden dangerouslySetInnerHTML={{ __html: logoSvg('var(--accent)') }} />
}

/** With a tree open, the favicon follows the mode too; otherwise (null) it's the default navy logo,
    public/logo.svg. A data URL can't read CSS variables, so the accents are repeated here: keep them
    in step with --accent in styles.css. */
const ACCENT = { build: '#24365a', mahram: '#3d7d57', waris: '#8a6a22' } as const
export function useFavicon(mode: keyof typeof ACCENT | null) {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (link) link.href = mode ? `data:image/svg+xml,${encodeURIComponent(logoSvg(ACCENT[mode]))}` : `${import.meta.env.BASE_URL}logo.svg`
  }, [mode])
}
