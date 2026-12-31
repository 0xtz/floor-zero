// the room: its picture, its light, and what hides who stands behind it
import { ROOM_COLS, ROOM_ROWS, TILE, TOWN_TILE } from '../../../../site/src/shared/blood_numbers.ts'
import { map_url } from './art.ts'
import { make, world } from './elements.ts'
import { last_drawn, screen } from './state.ts'
import type { Room } from './types.ts'

type Front = [foot: number, outline: string]
// painted things that hide whoever stands behind them: the y of their foot, and their outline
const ARCH: Front = [1250, 'M936 1210V1200A72 72 0 0 1 1080 1200V1210H1056V1200A48 48 0 0 0 960 1200V1210Z']
export const FRONTS: Record<string, Front[] | undefined> = {
  town: [
    [345, 'M528 282L536 292L533 306H531V331L534 343H522L525 331V306H523L520 292Z'], // lamp west gate road
    [410, 'M668 371H685V384H668ZM851 367L868 384L836 384ZM1123 376H1140V392H1123ZM1220 372L1254 408L1184 408ZM1412 404L1408 420L1397 432L1382 436L1367 432L1356 420L1352 404L1356 388L1367 376L1382 372L1397 376L1408 388ZM1285 393H1301V410H1285Z'], // roof tips, chimneys and tree on the north road
    [533, 'M903 470L911 480L908 494H906V519L909 531H897L900 519V494H898L895 480ZM1016 470L1024 480L1021 494H1019V519L1022 531H1010L1013 519V494H1011L1008 480Z'], // lamps avenue 1
    [626, 'M903 565L911 575L908 589H906V612L909 624H897L900 612V589H898L895 575ZM1016 565L1024 575L1021 589H1019V612L1022 624H1010L1013 612V589H1011L1008 575ZM382 587L390 597L387 611H385V635L388 647H376L379 635V611H377L374 597ZM1540 586L1548 596L1545 610H1543V634L1546 646H1534L1537 634V610H1535L1532 596ZM723 570L719 586L708 598L692 602L676 598L665 586L661 570L665 554L676 542L692 538L708 542L719 554ZM684 596H699V626H684Z'], // lamps avenue 2, both corner lamps, campfire tree
    [708, 'M785 645L796 664L802 690L766 690L770 666Z'], // campfire flames
    [745, 'M1087 518L1132 564L1276 564L1276 577L1031 577ZM1235 535H1252V565H1235ZM431 692L458 720L404 720ZM260 709L271 720L249 720ZM1369 684H1384V696H1369Z'], // Guild gable and chimney, roof tips on the middle road
    [785, 'M902 723L910 733L907 747H905V771L908 783H896L899 771V747H897L894 733ZM1016 723L1024 733L1021 747H1019V771L1022 783H1010L1013 771V747H1011L1008 733Z'], // lamps avenue 3
    [842, 'M845 809L881 840L813 840ZM1074 813L1103 840L1047 840ZM1342 763L1366 836L1346 840L1346 856L1337 856L1337 840L1319 836Z'], // roof tips on the south Guild road, spruce
    [955, 'M432 898L428 916L416 930L400 935L384 930L372 916L368 898L372 880L384 866L400 861L416 866L428 880ZM1289 859L1285 876L1273 888L1257 892L1241 888L1229 876L1225 859L1229 842L1241 830L1257 826L1273 830L1285 842Z'], // yard trees
    [1010, 'M382 948L390 958L387 972H385V996L388 1008H376L379 996V972H377L374 958ZM1613 964L1621 974L1618 988H1616V1011L1619 1023H1607L1610 1011V988H1608L1605 974Z'], // side lamps
    [1067, 'M900 1006L908 1016L905 1030H903V1054L906 1066H894L897 1054V1030H895L892 1016ZM1019 1006L1027 1016L1024 1030H1022V1054L1025 1066H1013L1016 1054V1030H1014L1011 1016Z'], // lamps avenue 4
    [1160, 'M902 1098L910 1108L907 1122H905V1146L908 1158H896L899 1146V1122H897L894 1108ZM1017 1098L1025 1108L1022 1122H1020V1146L1023 1158H1011L1014 1146V1122H1012L1009 1108ZM556 1098L575 1130L538 1130ZM746 1091H760V1102H746ZM1231 1089H1247V1102H1231ZM1326 1109L1346 1130L1306 1130Z'], // lamps avenue 5, spruce, chimneys and roof tip on the south road
  ],
  guild_hall: [
    [446, 'M930 393H1086V446H930Z'], // the desk in front of Mumble
    [1008, 'M473 884C512 884 538 904 538 928C538 950 520 964 496 969V985L508 1002L498 1006L473 994L448 1006L438 1002L450 985V969C426 964 408 950 408 928C408 904 434 884 473 884Z'], // north table
    [1180, 'M592 1056C631 1056 658 1076 658 1100C658 1122 640 1136 616 1141V1157L627 1174L617 1178L592 1166L567 1178L557 1174L568 1157V1141C544 1136 526 1122 526 1100C526 1076 553 1056 592 1056Z'], // south table
    [1006, 'M1834 900L1844 922L1862 906L1860 926L1878 934L1868 946L1878 966L1862 970L1864 1004H1808L1812 978L1790 984L1800 962L1786 948L1808 944L1798 922L1820 928Z'], // plant in the corner
    [1085, 'M1755 974C1778 974 1791 984 1793 996V1050L1776 1080H1722L1716 1040V996C1718 984 1732 974 1755 974Z'], // barrel below it
    [1195, 'M1326 1064L1332 1086L1360 1066L1354 1090L1346 1104L1370 1106L1352 1122L1366 1144L1346 1142L1352 1194H1300L1306 1150L1286 1146L1300 1126L1284 1110L1306 1108L1294 1070L1318 1088Z'], // plant beside the door
    [1240, 'M735 1009H1285V1051H735Z'], // the beam over the door
  ],
  deep_caves: [ARCH],
  deep_caves_boss: [ARCH, [384, 'M295 252H377V384H295ZM1639 252H1721V384H1639Z'], [1056, 'M295 924H377V1056H295ZM1639 924H1721V1056H1639Z']],
}
// the light of each floor, by number: it only colours the painting and the stones. the town has none
const LIGHTS = [, '#3f7f86', '#5f8a3c', '#3f62a8', '#8a6a35', '#8f3f35', '#b5742e', '#6b4a9c', '#5c7078', '#2f8f78', '#9c2f55']
const STONE_RISE = 13 // how far a stone stands above its tile: .map_block in styles/world.css is 61 tall

const PICTURE_WIDTH = ROOM_COLS * TILE
const PICTURE_HEIGHT = ROOM_ROWS * TILE

// where the wall between two paintings is open: a piece of painted floor over both walls. the slabs of the painting are 56 px,
// so every place here is a multiple of that away from `from`, and nobody sees where it begins
const PASSAGES = {
  side: { left: PICTURE_WIDTH - 168, top: 504, width: 336, height: 224, from: [336, 560] },
  below: { left: 728, top: PICTURE_HEIGHT - 224, width: 560, height: 560, from: [336, 504] },
}

function add_passages(tiles: string, cols: number, image: string) {
  const rows = tiles.length / cols
  const is_open = (col: number, row: number) => tiles[row * cols + col] === '.'
  const add = (kind: keyof typeof PASSAGES, picture_x: number, picture_y: number) => {
    const { left, top, width, height, from } = PASSAGES[kind]
    const el = document.createElement('div')
    el.className = `map_passage is_${kind}`
    // first in the world, so shadows and cracks lie on it
    world.prepend(el)
    Object.assign(el.style, {
      left: `${picture_x * PICTURE_WIDTH + left}px`, top: `${picture_y * PICTURE_HEIGHT + top}px`, width: `${width}px`, height: `${height}px`,
      backgroundImage: image, backgroundPosition: `0 0, ${-from[0]}px ${-from[1]}px`,
    })
    last_drawn.fronts.push(el)
  }
  for (let y = 0; y < rows / ROOM_ROWS; y++) {
    for (let x = 0; x < cols / ROOM_COLS; x++) {
      if (x > 0 && is_open(x * ROOM_COLS, y * ROOM_ROWS + 12)) add('side', x - 1, y)
      if (y > 0 && is_open(x * ROOM_COLS + ROOM_COLS / 2, y * ROOM_ROWS)) add('below', x, y - 1)
    }
  }
}

export function build_room({ cols, tiles }: Room, name: string) {
  const tile = last_drawn.floor === 0 ? TOWN_TILE : TILE
  const image = last_drawn.floor === 0 ? map_url(name) : `linear-gradient(var(--tint), var(--tint)), ${map_url(name)}`
  screen.size = { width: cols * tile, height: tiles.length / cols * tile }
  Object.assign(world.style, { width: `${screen.size.width}px`, height: `${screen.size.height}px`, backgroundImage: image })
  world.style.setProperty('--light', LIGHTS[last_drawn.floor] ?? 'transparent')
  for (const el of last_drawn.fronts) el.remove()
  last_drawn.fronts = []
  // the town and the Guild are always one picture
  const is_dungeon = last_drawn.floor > 0
  const width = is_dungeon ? PICTURE_WIDTH : screen.size.width
  const height = is_dungeon ? PICTURE_HEIGHT : screen.size.height
  world.style.backgroundSize = is_dungeon ? `100% 100%, ${width}px ${height}px` : ''
  for (let top = 0; top < screen.size.height; top += height) {
    for (let left = 0; left < screen.size.width; left += width) {
      for (const [foot, outline] of FRONTS[name] ?? []) {
        // the south arch is gone where the way to the painting below is
        if (foot === ARCH[0] && top + height < screen.size.height) continue
        const el = make(world, 'map_front')
        Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, zIndex: top + foot, clipPath: `path('${outline}')`, backgroundImage: image })
        last_drawn.fronts.push(el)
      }
    }
  }
  if (is_dungeon) add_passages(tiles, cols, image)
  // what the painting does not show: 'o' is a stone, 'f' the camp fire, one picture for all its tiles
  const add = (kind: string, i: number, rise: number): [HTMLElement, number] => {
    const el = make(world, kind)
    const x = i % cols * tile
    const y = Math.floor(i / cols) * tile
    Object.assign(el.style, { left: `${x}px`, top: `${y - rise}px` })
    last_drawn.fronts.push(el)
    return [el, y + tile]
  }
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== 'o') continue
    const [el, foot] = add(`map_block${i * 7 % 5 < 2 ? ' is_mossy' : ''}`, i, STONE_RISE)
    Object.assign(el.style, { zIndex: foot, backgroundImage: image })
  }
  const fire = tiles.indexOf('f')
  if (fire < 0) return
  // the glow has no z-index, so it lies on the floor under everyone
  add('map_fire_glow', fire, 0)
  const [el, foot] = add('map_fire', fire, 0)
  el.style.zIndex = String(foot + tile * Number(tiles.lastIndexOf('f') - fire >= cols))
}
