import { useRef, useState } from 'react'
import MenuScreen from './MenuScreen'
import { scrollToSection } from '../lib/scroll'
import { useModal } from '../lib/modal'
import { IconSwap, usePresence, useOriginFrom } from '../ui'

export default function Header() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  // the menu panel, it grows out of the menu button and shrinks back into it
  const panel = useRef<HTMLElement>(null)
  // keeps the menu mounted long enough for its shrink to play
  const { mounted, leaving } = usePresence(open)
  // sets the grow origin to the middle of the menu button
  useOriginFrom(button, panel, mounted)
  // the section picked in the menu, jumped to once the menu has closed
  const jump = useRef<string | null>(null)

  // while the menu is open the page behind it can't be scrolled, clicked or tabbed into, and escape closes it
  useModal(open, {
    behind: 'main, footer, .skip-link',
    onEscape: () => setOpen(false),
    // keyboard focus starts on the first choice
    focusIn: () => document.querySelector<HTMLElement>('#site-menu .menu-choice'),
    // focus goes to the picked section, or back to the menu button when nothing was picked
    focusOut: () => {
      if (jump.current) scrollToSection(jump.current)
      else button.current?.focus()
      jump.current = null
    },
  })

  // closes the menu, and remembers the section to jump to if one was picked
  function close(section?: string) {
    jump.current = section ?? null
    setOpen(false)
  }

  return (
    <>
      {/* faded backdrop, clicking it closes the menu */}
      {open && <div className="menu-backdrop fixed inset-0 z-40 bg-paper/80" onClick={() => close()} />}

      <header className="fixed top-4 right-4 md:right-8 z-50 flex flex-col items-end gap-3">
        {/* the pill menu button, the label flips between menu and close with a blur fade */}
        <button
          ref={button}
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          aria-expanded={open}
          aria-controls="site-menu"
          data-magnetic
          className="glass on-ink pill bg-card text-card-ink border-card-ink/40 hover:bg-accent hover:text-on-accent hover:border-accent"
        >
          <IconSwap swapKey={open ? 'close' : 'menu'}>{open ? 'Close' : 'Menu'}</IconSwap>
        </button>

        {/* the menu is a little old computer that pops out of the button when opened and shrinks back into it when closed */}
        {mounted && (
          <nav ref={panel} id="site-menu" aria-label="Site menu" className={`w-[min(22rem,calc(100vw-2rem))] ${leaving ? 'pop-out' : 'pop-in'}`}>
            <MenuScreen onNavigate={close} />
          </nav>
        )}
      </header>
    </>
  )
}
