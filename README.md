# Purble Place - Reimagined

> **Note:** This project is currently a work in progress.

A 3D, open-world remake of the classic Purble Place. Instead of static 2D screens, you walk around a connected village where you can bake custom cakes, harvest crops, collect books, and trade goods for coins.

## Tech Stack

- **Frontend:** React 19, TypeScript 5.7, Vite 6
- **3D Engine:** Three.js (r174+) with WebGL2, soft shadows, and procedural canvas textures
- **Styling & Icons:** Tailwind CSS v4, Lucide React
- **Audio:** Native Web Audio API procedural sound synthesis (`sound.ts`)

## Core Features

- **3D Avatar Customizer:** Customize your character with a 360° orbit preview before entering the village.
- **Open-World Village:** First-person exploration across a connected town with a live 2D mini-map, NPCs, and moving traffic.
- **Cakes Bakery:** First-person cake baking with customizable shapes, batters, tiers, icings, toppings, and text across timed *Order* and *Free Bake* modes.
- **Purble Valley Farm:** Harvest 8 types of crops as resources regrow over time.
- **Page & Leaf Book Shop:** Browse shelves with procedurally generated book covers, collect books in a 3D tote bag, and buy or trade them at the register.
- **Purble City Exchange:** Sell harvested crops at live market prices, trade books for bonuses, or mint bakery points into gold coins.

## Controls

| Action | Input |
| :--- | :--- |
| Move | `WASD` / `Arrow Keys` |
| Look Around | `Mouse` |
| Pause / Unlock Cursor | `Esc` |
| Advance Conveyor | `Spacebar` |
| Harvest Crop | `F` or `Click` |
| Pick Up Book | `P` or `Click` |
| Checkout / Sell All | `E` |

```
