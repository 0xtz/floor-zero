import { type ToggleEvent, useCallback, useEffect, useId, useRef, useState } from 'react'

// browser support probes run once per session on the client
let has_checked_hint_fallback = false
let has_native_interest = false
let has_checked_interest = false

function supports_interest_invokers(): boolean {
  if (typeof window === 'undefined') return false
  if (!has_checked_interest) {
    has_checked_interest = true
    has_native_interest = 'interestForElement' in HTMLButtonElement.prototype
  }
  return has_native_interest
}

// Safari and older browsers fall back popover="hint" to "manual"; switch toggletips to "auto" in beforetoggle so click-opened tips still light-dismiss
function install_hint_fallback(): void {
  if (typeof document === 'undefined' || has_checked_hint_fallback) return
  has_checked_hint_fallback = true
  const probe = document.createElement('div')
  probe.popover = 'hint'
  if (probe.popover === 'hint') return
  document.addEventListener(
    'beforetoggle',
    (event) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const toggle_event = event as Event & { newState?: string }
      if (toggle_event.newState !== 'open') return
      if (target.getAttribute('popover') !== 'hint') return
      if (!target.id || !document.querySelector(`[popovertarget="${CSS.escape(target.id)}"]`)) return
      target.popover = 'auto'
    },
    true,
  )
}

interface PopoverNode extends HTMLDivElement {
  showPopover: () => void
  hidePopover: () => void
}

const HOVER_CLOSE_MS = 140

export function SkillToggletip({
  label,
  badge,
  effect,
  unlock_rule,
  is_unlocked,
}: Readonly<{
  label: string
  badge?: string
  effect: string
  unlock_rule?: string
  is_unlocked?: boolean
}>) {
  // 1. react hooks
  const tip_id = useId()
  const popover_ref = useRef<PopoverNode | null>(null)
  const close_timer_ref = useRef<number | null>(null)

  // 2. local state
  const [is_open, set_is_open] = useState(false)

  // 3. effects
  useEffect(() => {
    install_hint_fallback()
    return () => {
      if (close_timer_ref.current !== null) {
        window.clearTimeout(close_timer_ref.current)
      }
    }
  }, [])

  // 4. handlers
  const cancel_close = useCallback(() => {
    if (close_timer_ref.current !== null) {
      window.clearTimeout(close_timer_ref.current)
      close_timer_ref.current = null
    }
  }, [])

  const open_fallback = useCallback(() => {
    if (supports_interest_invokers()) return
    cancel_close()
    const node = popover_ref.current
    if (!node || typeof node.showPopover !== 'function') return
    if (!node.matches(':popover-open')) {
      try {
        node.showPopover()
      } catch (error) {
        console.error('skill_toggletip:show', error)
      }
    }
  }, [cancel_close])

  const schedule_close_fallback = useCallback(() => {
    if (supports_interest_invokers()) return
    cancel_close()
    close_timer_ref.current = window.setTimeout(() => {
      const node = popover_ref.current
      if (!node || typeof node.hidePopover !== 'function') return
      if (node.matches(':popover-open')) {
        try {
          node.hidePopover()
        } catch (error) {
          console.error('skill_toggletip:hide', error)
        }
      }
    }, HOVER_CLOSE_MS)
  }, [cancel_close])

  const handle_toggle = useCallback((event: ToggleEvent<HTMLDivElement>) => {
    set_is_open(event.newState === 'open')
  }, [])

  // native interestfor attribute (not yet in @types/react)
  const interest_attrs: Record<string, string> = {
    interestfor: tip_id,
  }

  return (
    <span className="skill_tip_wrap">
      <button
        type="button"
        className="skill_tip_trigger"
        popoverTarget={tip_id}
        popoverTargetAction="show"
        aria-label={`More about ${label}`}
        aria-expanded={is_open}
        onMouseEnter={open_fallback}
        onMouseLeave={schedule_close_fallback}
        onFocus={open_fallback}
        onBlur={schedule_close_fallback}
        {...interest_attrs}
      >
        ?
      </button>
      {/* right after the trigger in DOM order so screen readers reach it in sequence */}
      <div
        ref={popover_ref}
        id={tip_id}
        popover="hint"
        role="tooltip"
        className="skill_tip_popover"
        onToggle={handle_toggle}
        onMouseEnter={cancel_close}
        onMouseLeave={schedule_close_fallback}
      >
        <div className="skill_tip_head">
          <span className="skill_tip_name">{label}</span>
          {badge ? <span className="skill_tip_badge">{badge}</span> : null}
        </div>
        <p className="skill_tip_effect">{effect}</p>
        {unlock_rule ? (
          <p className={is_unlocked ? 'skill_tip_rule is_unlocked' : 'skill_tip_rule'}>
            {is_unlocked ? `Unlocked · ${unlock_rule}` : `Unlock: ${unlock_rule}`}
          </p>
        ) : null}
      </div>
    </span>
  )
}
