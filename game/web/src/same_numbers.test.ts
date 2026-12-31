// tests: game, menu and site say the same names and numbers. run: bun game/web/src/same_numbers.test.ts
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

// the Blood code of the game without its tests, all folders in one text
function game_code(): string {
  const game = new URL('../../', import.meta.url)
  const files = readdirSync(game, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.blood') && !file.endsWith('_tests.blood'))
  return files.sort().map(file => readFileSync(new URL(file, game), 'utf8')).join('\n')
}

// 12. the game, the menu and the site know the same heroes in the same order
{
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const ids = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(match => match[1])
  const in_menu = ids(read('./account.ts').split('const AVATARS = {')[1].split('\n}')[0], /^  (\w+): \[/gm)
  const looks = game_code()
  assert.ok(in_menu.length > 5)
  assert.deepEqual(ids(looks, /Look \{ art: "(\w+)"/g), in_menu, 'LOOKS in content/heroes.blood')
  assert.equal(Number(looks.match(/LOOK_COUNT: u32 = (\d+)/)![1]), in_menu.length)
  assert.deepEqual(ids(read('../../../site/src/lib/avatars.ts'), /^    id: '(\w+)'/gm), in_menu, 'site/src/lib/avatars.ts')
  // and the same skills
  const skills = [...looks.matchAll(/Skill \{ name: "([^"]+)", kind: (\w+)/g)].map(([, name, kind]) => `${name} ${kind}`)
  const on_site = read('../../../site/src/lib/avatars.ts').split('const HERO_SKILLS')[1]
  assert.equal(skills.length, in_menu.length * 2)
  assert.deepEqual([...on_site.matchAll(/\['([^']+)', '([A-Z]+)'\]/g)].map(([, name, kind]) => `${name} ${kind}`), skills)
  assert.deepEqual(ids(on_site, /^  (\w+): \[\[/gm), in_menu)
  // and the same titles
  const blood_titles = [...looks.split('const TITLES: [str; 6] = [')[1].split(']')[0].matchAll(/"([^"]+)"/g)].map(m => m[1])
  const site_titles = [...read('../../../site/src/lib/titles.ts').split('TITLE_NAMES = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map(m => m[1])
  assert.equal(blood_titles.length, 6)
  assert.deepEqual(site_titles, blood_titles, 'TITLE_NAMES in site/src/lib/titles.ts')
}

// 13. the About page and the home page print numbers from site/src/data/game_data.ts: they are the numbers of the game
{
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const content = game_code()
  const site_code = ['lobby', 'lobby_messages', 'party_game', 'party_offers', 'party_wire', 'room'].map(name => read(`../../../site/src/rooms/${name}.ts`)).join('\n')
  const site = await import('../../../site/src/data/game_data.ts')
  const rows = (pattern: RegExp) => [...content.matchAll(pattern)].map(match => match.slice(1))
  const by_floor = (name: string) => {
    const body = content.split(`fn ${name}(floor: u32)`)[1].split('\n}\n')[0]
    const out: Record<string, string> = {}
    for (const [, key, value] of body.matchAll(/^\s*(\d+|_)(?:u32)? => (\w+?)(?:\(\)|u32)?\s*$/gm)) out[key === '_' ? 10 : key] = value
    return out
  }

  // monsters and floors
  const monsters = rows(/Monster \{ art: "(\w+)", name: "([^"]+)", max_hp: (\d+)u32, attack: (\d+)u32, speed: (\d+)u32, xp: (\d+)u32, stone_value: (\d+)u32/g)
  assert.equal(monsters.length, 15)
  assert.deepEqual(Object.keys(site.MONSTERS).sort(), monsters.map(m => m[0]).sort(), 'monsters on the site')
  for (const [art, name, hp, attack, speed, xp, stone_gold] of monsters) {
    const { sheet, ...numbers } = site.MONSTERS[art as keyof typeof site.MONSTERS]
    assert.deepEqual(numbers, { name, hp: +hp, attack: +attack, speed: +speed, xp: +xp, stone_gold: +stone_gold }, `monster ${art}`)
  }
  const [main, other, kills, level] = ['deep_caves', 'deep_caves_other', 'deep_caves_kills', 'deep_caves_level'].map(by_floor)
  assert.deepEqual(site.CAVE_FLOORS.map(f => f.floor), [1, 2, 3, 4, 5, 7, 8, 9, 10], 'floor 6 is the safe floor')
  for (const f of site.CAVE_FLOORS) {
    const is_boss = f.floor === 5 || f.floor === 10
    assert.deepEqual(
      [f.monster, f.other, f.kills_to_open, f.level_hint, f.is_boss],
      [main[f.floor], is_boss ? null : other[f.floor], +kills[f.floor], +level[f.floor], is_boss],
      `floor ${f.floor}`,
    )
  }
  assert.equal(+kills[6], 0)
  assert.equal(site.SAFE_FLOOR.level_hint, +level[6])
  assert.equal(+content.match(/DEEP_CAVES_SAFE: u32 = (\d+)/)![1], site.SAFE_FLOOR.floor)

  // shop
  const shop = rows(/Item \{ name: "([^"]+)", kind: (\w+), price: (\d+)u32, amount: (\d+)u32, most: (\d+)u32 \}/g)
  assert.equal(shop.length, 21)
  assert.deepEqual(site.GEAR_ITEMS.map(i => i.name).sort(), shop.filter(i => i[1] !== 'NOT_SOLD').map(i => i[0]).sort(), 'items on the site')
  for (const item of site.GEAR_ITEMS) {
    const [, kind, price, amount, most] = shop.find(i => i[0] === item.name)!
    assert.deepEqual([item.price, item.amount, item.most, item.is_tool], [+price, +amount, +most, kind === 'TOOLS'], `item ${item.name}`)
    if (kind !== 'TOOLS' && +amount !== 100) assert.ok(item.effect.includes(amount), `effect of ${item.name} says ${amount}`)
  }
  assert.equal(site.CRYSTAL_GOLD, +shop.find(i => i[0] === 'Purple Crystal')![3])

  // helpers: ranks, roles, who has which role
  const ranks = rows(/Rank \{ name: "(\w)", chance: (\d+)u32, level: (\d+)u32, price: (\d+)u32(, has_second: true)? \}/g)
  assert.deepEqual(site.HELPER_RANKS.map(r => [r.name, r.chance, r.level, r.price, r.has_second]), ranks.map(r => [r[0], +r[1], +r[2], +r[3], !!r[4]]), 'helper ranks')
  const role_block = content.split('const ROLES: [Role; 5] = [')[1].split('\n]')[0]
  const roles = [...role_block.matchAll(/Role \{([^}]*)\}/g)].map(([, body]) => {
    const get = (key: string, fallback: number) => +(body.match(new RegExp(`${key}: (\\d+)u32`))?.[1] ?? fallback)
    return { hp: get('hp', 100), attack: get('attack', 100), defense: get('defense', 0) }
  })
  const strings = (name: string) => [...content.split(`const ${name}: [str; 5] = [`)[1].split(']')[0].matchAll(/"([^"]*)"/g)].map(m => m[1])
  const [role_names, role_words] = [strings('ROLE_NAMES'), strings('ROLE_WORDS')]
  assert.deepEqual(site.HELPER_ROLES.map(r => [r.name, r.words, r.hp, r.attack, r.defense]),
    [1, 2, 3, 4].map(i => [role_names[i], role_words[i], roles[i].hp, roles[i].attack, roles[i].defense]), 'helper roles')
  assert.ok(role_block.includes('walk: 1.2'), 'the scout walks 1.2 times as fast')
  const role_of = Object.fromEntries(rows(/Look \{ art: "(\w+)", name: "[^"]+", role: (\w+) \}/g).map(([art, role]) => [art, role[0] + role.slice(1).toLowerCase()]))
  assert.deepEqual(site.HELPER_ROLE_OF, role_of, 'role of each hero')

  // titles, the hero, and the formulas in sentences
  assert.deepEqual(site.TITLE_RULES.map(t => t.name), [...content.split('const TITLES: [str; 6] = [')[1].split(']')[0].matchAll(/"([^"]+)"/g)].map(m => m[1]), 'TITLE_RULES')
  assert.deepEqual(rows(/art: "explorer", max_hp: (\d+)u32, attack: (\d+)u32, defense: (\d+)u32, speed: (\d+)u32/g)[0].map(Number),
    Object.values(site.HERO_START))
  for (const text of [
    'hero.max_hp + s.hero_level * 5u32 + s.spent_hp * 5u32', 'hero.attack + s.hero_level + s.spent_attack',
    'hero.defense + s.hero_level + s.spent_defense', 'hero.speed + s.hero_level + s.spent_speed',
    '50u32 * (level + 1u32) * (level + 1u32) + 100u32 * level * level * level',
    'block = if had_skill { s.hero_defense + 2u32 }', 'attack_now(s) * 2u32', 'speed * 1.2',
  ]) assert.ok(content.includes(text), text)
  assert.equal(site.xp_needed(3), 3500)
  assert.equal(site.xp_needed(8), 55250)

  // every other number of a sentence
  const value_of = (name: string) => {
    const found = content.match(new RegExp(`const ${name}: [^=]+= (\\[[^\\]]*\\]|[\\d.]+)`)) ?? site_code.match(new RegExp(`const ${name} = ([\\d_]+)`))
    assert.ok(found, `no constant ${name}`)
    const numbers = found[1].replace(/u(32|64)|_/g, '').match(/[\d.]+/g)!.map(Number)
    return found[1].startsWith('[') ? numbers : numbers[0]
  }
  for (const [name, wanted] of Object.entries(site.RULES)) assert.deepEqual(wanted, value_of(name), `RULES.${name}`)
}

console.log('same_numbers.test.ts: all checks passed')
