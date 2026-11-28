# Purble Place - Reimagined

> **Note:** This project is currently a work in progress.

A 3D, open-world remake of the classic Purble Place featuring concurrent multiplayer, day/night lighting cycles, open-world exploration, custom cake baking, farming, and trading.

## Tech Stack

- **Frontend & Networking:** React 19, TypeScript 5.7, Vite 6, WebSocket multiplayer sync (`server.ts`)
- **3D Engine:** Three.js (r174+) with WebGL2, soft shadows, dynamic point/spot lights, and procedural canvas textures
- **Styling & Icons:** Tailwind CSS v4, Lucide React
- **Audio:** Native Web Audio API procedural sound synthesis (`sound.ts`)

## Core Features

- **Concurrent Multiplayer:** Create or join rooms using room codes to roam the village, chat, and bake together in real time.
- **Day & Night Toggle:** Switch between sunlit day and moonlit night with active streetlights, serial string lights, vehicle headlights, and glowing windows.
- **3D Avatar Customizer:** Customize your character with a 360° orbit preview before entering the village.
- **Open-World Village:** First-person exploration across a connected town with a live 2D mini-map, NPCs, and moving traffic.
- **Cakes Bakery:** First-person cake baking with customizable shapes, batters, tiers, icings, toppings, and text across timed *Order* and *Free Bake* modes.
- **Purble Valley Farm & Shops:** Harvest crops, collect and buy books, and trade goods at the City Exchange for coins.

## Controls

| Action | Input |
| :--- | :--- |
| Move | `WASD` / `Arrow Keys` |
| Look Around | `Mouse` |
| Toggle Day/Night | `N` |
| Pause / Unlock Cursor | `Esc` |
| Advance Conveyor | `Spacebar` |
| Harvest Crop | `F` or `Click` |
| Pick Up Book | `P` or `Click` |
| Checkout / Sell All | `E` |
