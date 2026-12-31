// the window at the gate: asking, waiting, and the room. only its frame, room.ts fills it
import catalog from '../../art/catalog.js'

// what login.tsx sends back when there was no code yet
export const NO_CODE = 'new'

// fixed text only. whatever comes from the server is put in with textContent
const HTML = `
  <section class="party_panel" data-view="gate">
    <h1 class="party_title">Dungeon gate</h1>
    <p class="party_text">Who goes in?</p>
    <button class="party_button is_primary" type="button" data-do="alone">Alone</button>
    <button class="party_button" type="button" data-do="friends">With friends</button>
  </section>
  <section class="party_panel" data-view="friends">
    <h1 class="party_title">With friends</h1>
    <p class="party_text">2 or 3 friends. One makes a room, the others type its code.</p>
    <button class="party_button is_primary" type="button" data-do="new">New room</button>
    <form class="party_form" novalidate>
      <label for="party_code">Code of a friend's room</label>
      <div class="party_row">
        <input id="party_code" name="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="party_message" />
        <button class="party_button" type="submit">Join</button>
      </div>
    </form>
    <p id="party_message" class="party_message" role="alert"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="login">
    <h1 class="party_title">Log in first</h1>
    <p class="party_text">To play with friends your hero needs an account. After that you come right back here.</p>
    <a class="party_button is_primary">Log in</a>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="busy">
    <h1 class="party_title">With friends</h1>
    <p class="party_text" role="status"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel is_wide" data-view="room">
    <div class="party_top">
      <h1 class="party_title">Room <span class="party_code"></span></h1>
      <button class="party_button" type="button" data-do="copy">Copy link</button>
    </div>
    <ol class="party_places"></ol>
    <div class="party_offers" hidden>
      <div class="party_offers_top">
        <p class="party_offers_title">Hire a helper</p>
        <p class="party_offers_gold"></p>
        <button class="party_button is_quiet" type="button" data-do="cancel_hire">Cancel</button>
      </div>
      <ul class="party_offer_list"></ul>
    </div>
    <fieldset class="party_heroes">
      <legend>Your hero for this room</legend>
      <div></div>
    </fieldset>
    <p class="party_status" role="status"></p>
    <div class="party_row">
      <button class="party_button is_primary" type="button" data-do="ready">Ready</button>
      <button class="party_button is_quiet" type="button" data-do="close">Leave</button>
    </div>
  </section>
  <section class="party_panel" data-view="reload">
    <h1 class="party_title">Please reload</h1>
    <p class="party_text">The game was updated while this tab was open. Reload to play with friends.</p>
    <button class="party_button is_primary" type="button" data-do="reload">Reload</button>
  </section>
  <section class="party_panel" data-view="other_tab">
    <h1 class="party_title">Opened in another tab</h1>
    <p class="party_text">You opened this hero in another tab, so you left this one.</p>
    <button class="party_button is_primary" type="button" data-do="reload">Reload this tab</button>
  </section>
  <section class="party_walk" data-view="walk" tabindex="-1" aria-label="Floor 6 with friends">
    <div></div>
    <div class="party_bar">
      <p>Room <span class="party_code"></span></p>
      <p class="party_hint"></p>
      <button class="party_button" type="button" data-do="close">Leave</button>
    </div>
  </section>`

export function set_room_in_address(code: string) {
  const address = new URL(location.href)
  if (code) address.searchParams.set('room', code)
  else address.searchParams.delete('room')
  history.replaceState(history.state, '', address)
}

export function show_picture(el: HTMLElement, hero: string) {
  const file = catalog.heroes_map[hero]?.file
  el.style.backgroundImage = file ? `url('./art/${file}')` : ''
}

export const dialog = document.createElement('dialog')
dialog.id = 'party'
dialog.className = 'party'
dialog.innerHTML = HTML
document.body.append(dialog)

// for what is always in HTML above
export const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
const views = [...dialog.querySelectorAll<HTMLElement>('[data-view]')]
export const code_input = find<HTMLInputElement>('#party_code')
export const message_el = find('.party_message')
export const status_el = find('.party_status')
export const ready_button = find('[data-do="ready"]')
export const heroes_el = find('.party_heroes > div')
export const offers_el = find('.party_offers')
export const offer_list_el = find('.party_offer_list')
export const offers_gold_el = find('.party_offers_gold')

export let view = ''

export function show_view(name: string) {
  if (view === name && dialog.open) return
  view = name
  for (const el of views) el.hidden = el.dataset.view !== name
  dialog.classList.toggle('is_walking', name === 'walk')
  // escape goes back to town, but must not throw anybody out of a room or override other-tab lock
  dialog.closedBy = name === 'room' || name === 'walk' || name === 'other_tab' || name === 'reload' ? 'none' : 'closerequest'
  if (!dialog.open) dialog.showModal()
  const first = name === 'friends' && code_input.value ? code_input : find(`[data-view="${name}"] :is(.is_primary, .is_quiet)`)
  first?.focus()
}

export function show_friends(text = '') {
  message_el.textContent = text
  code_input.toggleAttribute('aria-invalid', false)
  show_view('friends')
}

export function show_busy(text: string, can_close = true) {
  find('[data-view="busy"] .party_text').textContent = text
  find('[data-view="busy"] button').hidden = !can_close
  show_view('busy')
  if (!can_close) dialog.closedBy = 'none'
}

export const is_busy_with = (text: string) => dialog.open && view === 'busy' && find('[data-view="busy"] .party_text').textContent === text

export function show_login(code: string) {
  // after the hash, which login.tsx reads. the server never sees it
  find<HTMLAnchorElement>('[data-view="login"] a').href = `/login#room=${code || NO_CODE}`
  show_view('login')
}
