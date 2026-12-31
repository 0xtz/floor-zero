import { CRYSTAL_GOLD, GEAR_ITEMS } from '../data/game_data'
import { ItemSprite } from './item_sprite'

// the home page shows what you wear, the About page also the tools
export function GearSection({ is_full = false }: Readonly<{ is_full?: boolean }>) {
  const items = is_full ? GEAR_ITEMS : GEAR_ITEMS.filter((item) => !item.is_tool)
  return (
    <section id="gear" className="band band_gear" aria-labelledby="gear_title">
      <div className="section_inner">
        <div className="section_header">
          <h2 id="gear_title" className="section_heading">
            Gear at the Guild
          </h2>
          <p className="section_intro">
            Prices taken straight from the Guild shop. Only the strongest piece of each kind counts.
          </p>
        </div>

        <table className="gear_table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Effect</th>
              <th scope="col" className="gear_price_col">
                Gold
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.name}>
                <td className="gear_item_cell">
                  <div className="gear_item_wrap">
                    <ItemSprite icon={item.icon} size_px={40} alt="" />
                    <span className="gear_name">{item.name}</span>
                  </div>
                </td>
                <td className="gear_effect_cell">{item.effect}</td>
                <td className="gear_price_cell">{item.price}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="gear_note">
          The Guild also buys Purple Crystals found in the caves for {CRYSTAL_GOLD} gold.
        </p>
      </div>
    </section>
  )
}
