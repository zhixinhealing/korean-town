# healing-v1 supplemental art batch

## Files

- `maps/town-overview.png` — daytime town overview background, 1536×1024.
- `buildings/night-buildings-10.png` — ten standalone night building sprites, transparent, arranged 5×2. Row-major: bookstore, library, study house, cinema, cafe; adventure guild, home, general store, rooftop garden, record shop.
- `npcs/shopkeepers-8.png` — eight human shopkeepers, transparent 4×2 sheet, 1024×1024. Row-major: bookstore owner, librarian, study tutor, record clerk; barista, cinema usher, guild receptionist, general shopkeeper.
- `interiors/my-room-empty.png` — furniture-free player room background, 1536×1024.
- `items/shop-items-14.png` — transparent 4×4 sheet, 1024×1024. First 14 cells row-major contain the missing shop items; final two cells are intentionally empty.

## Shop item order

Floor lamp, curtains, record player, coffee set, candle, cloud bed, large desk, tall bookshelf, cream wall sample, sage wall sample, oak floor sample, sage scarf, blossom beret, round spectacles.

## Integration notes

Read the current `ART_SPEC.md` on `dev/v1` before wiring paths. Preserve existing game logic and learning records. The town overview is separate from the six-stop adventure course map. Use `my-room-empty.png` as the player room base so placed furniture does not overlap built-in furniture. Slice the transparent sheets into individual sprites if the app expects per-item files; use the row-major orders above and keep alpha transparency. The night-building sprites are a visual night set, not replacements for daytime assets.
