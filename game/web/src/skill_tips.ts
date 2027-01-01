// interactive ? skill toggletips mounted over Blood's SKILL_TIP_SLOTS (700..702 earned skills, 710+ hero skills)
import { SKILLS } from '../../../site/src/data/game_data.ts'
import { AVATAR_OPTIONS, get_hero_skills } from '../../../site/src/shared/avatars.ts'
import type { SurfaceSlot } from './types.ts'

interface TipCopy {
  name: string
  badge: string
  effect: string
  rule: string
}

interface TipElements {
  button: HTMLButtonElement
  popover: HTMLDivElement
  name_el: HTMLElement
  badge_el: HTMLElement
  effect_el: HTMLElement
  rule_el: HTMLElement
  close_timer: number | null
}

const FIRST_TIP_SLOT = 700
const HERO_TIP_OFFSET = 10
const HOVER_CLOSE_MS = 140

let has_installed_hint_fallback = false
const supports_interest = () => 'interestForElement' in HTMLButtonElement.prototype

// Safari and older browsers fall back popover="hint" to "manual"; switch toggletips to "auto" in beforetoggle so click-opened tips still light-dismiss
function install_hint_fallback() {
  if (has_installed_hint_fallback) return
  has_installed_hint_fallback = true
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

function tip_copy_for(slotId: number): TipCopy | null {
  const index = slotId - FIRST_TIP_SLOT
  if (index >= 0 && index < SKILLS.length) {
    const skill = SKILLS[index]
    return {
      name: skill.name,
      badge: skill.id === 'power_strike' ? 'Key C' : 'Passive',
      effect: skill.effect,
      rule: `Unlock: ${skill.unlock_rule}`,
    }
  }
  const hero_index = index - HERO_TIP_OFFSET
  if (hero_index < 0) return null
  const look = Math.floor(hero_index / 2)
  const slot = hero_index % 2
  const hero = AVATAR_OPTIONS[look]
  if (!hero) return null
  const skill = get_hero_skills(hero.id)[slot]
  if (!skill) return null
  return {
    name: skill.name,
    badge: skill.key,
    effect: `${skill.text.charAt(0).toUpperCase()}${skill.text.slice(1)}.`,
    rule: slot === 1 ? 'Unlocks at level 4.' : 'Available from level 0.',
  }
}

const pool = new Map<number, TipElements>()

function create_tip(slotId: number): TipElements {
  install_hint_fallback()
  const tip_id = `skill_tip_${slotId}`
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'skill_tip_btn'
  button.textContent = '?'
  button.setAttribute('popovertarget', tip_id)
  button.setAttribute('popovertargetaction', 'show')
  button.setAttribute('interestfor', tip_id)
  button.setAttribute('aria-expanded', 'false')

  const popover = document.createElement('div')
  popover.id = tip_id
  popover.className = 'skill_tip_pop'
  popover.setAttribute('popover', 'hint')
  popover.setAttribute('role', 'tooltip')

  const head = document.createElement('div')
  head.className = 'skill_tip_pop_head'
  const name_el = document.createElement('span')
  name_el.className = 'skill_tip_pop_name'
  const badge_el = document.createElement('span')
  badge_el.className = 'skill_tip_pop_badge'
  head.append(name_el, badge_el)

  const effect_el = document.createElement('p')
  effect_el.className = 'skill_tip_pop_effect'
  const rule_el = document.createElement('p')
  rule_el.className = 'skill_tip_pop_rule'
  popover.append(head, effect_el, rule_el)

  const entry: TipElements = { button, popover, name_el, badge_el, effect_el, rule_el, close_timer: null }

  const cancel_close = () => {
    if (entry.close_timer !== null) {
      window.clearTimeout(entry.close_timer)
      entry.close_timer = null
    }
  }

  const open_fallback = () => {
    if (supports_interest()) return
    cancel_close()
    if (!popover.matches(':popover-open')) {
      try { popover.showPopover() } catch (error) { console.error('skill_tips:show', error) }
    }
  }

  const schedule_close_fallback = () => {
    if (supports_interest()) return
    cancel_close()
    entry.close_timer = window.setTimeout(() => {
      if (popover.matches(':popover-open')) {
        try { popover.hidePopover() } catch (error) { console.error('skill_tips:hide', error) }
      }
    }, HOVER_CLOSE_MS)
  }

  popover.addEventListener('toggle', (event) => {
    const is_open = (event as ToggleEvent).newState === 'open'
    button.setAttribute('aria-expanded', is_open ? 'true' : 'false')
  })

  button.addEventListener('mouseenter', open_fallback)
  button.addEventListener('mouseleave', schedule_close_fallback)
  button.addEventListener('focus', open_fallback)
  button.addEventListener('blur', schedule_close_fallback)
  popover.addEventListener('mouseenter', cancel_close)
  popover.addEventListener('mouseleave', schedule_close_fallback)

  const surface = document.getElementById('surface')!
  // popover sits right after the trigger in DOM order so screen readers read it in sequence
  surface.append(button, popover)
  return entry
}

export function update_skill_tips(surfaces: SurfaceSlot[]) {
  const seen = new Set<number>()
  for (const { slotId, visible, rect: [x, y, w, h], clip: [, clip_y, , clip_h] } of surfaces) {
    if (!visible || slotId < FIRST_TIP_SLOT) continue
    // hide trigger if scrolled completely outside its scroll container
    if (clip_h > 0 && (y + h <= clip_y || y >= clip_y + clip_h)) continue
    const copy = tip_copy_for(slotId)
    if (!copy) continue
    seen.add(slotId)
    let entry = pool.get(slotId)
    if (!entry) {
      entry = create_tip(slotId)
      pool.set(slotId, entry)
    }
    entry.button.setAttribute('aria-label', `More about ${copy.name}`)
    entry.name_el.textContent = copy.name
    entry.badge_el.textContent = copy.badge
    entry.effect_el.textContent = copy.effect
    entry.rule_el.textContent = copy.rule
    Object.assign(entry.button.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
      clipPath: clip_h ? `inset(${Math.max(0, clip_y - y)}px 0 ${Math.max(0, y + h - clip_y - clip_h)}px)` : '',
    })
    entry.button.hidden = false
  }
  for (const [slotId, entry] of pool) {
    if (seen.has(slotId)) continue
    entry.button.hidden = true
    if (entry.popover.matches(':popover-open')) {
      try { entry.popover.hidePopover() } catch (error) { console.error('skill_tips:hide_stale', error) }
    }
  }
}
