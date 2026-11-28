# Purble Place - Reimagined

**Purble Place - Reimagined** is a high-fidelity 3D browser-based recreation and expansion of the classic Purble Place universe, built with **React**, **Three.js**, **TypeScript**, and **Tailwind CSS**.

---

## Features & Highlights

1. **3D Avatar Creator & Welcome Pedestal**: Choose your Purble avatar style, hat, eyes, nose, mouth, outfit, and skin color in a fully sculpted 3D dais before stepping into Purble Valley Village.
2. **First-Person Village Exploration (WASD + Mouse Look)**:
   - Walk through the expanded village with smooth first-person camera movement and mouse direction turning.
   - Press **`Esc`** to pause/resume mouse look.
   - Circular 2D mini-map on bottom right showing all buildings and locations.
3. **Comfy Cakes Bakery**:
   - 3D interactive cake baking with first-person baker hands and animated pouring/piping/sprinkling particles.
   - Choose shapes, batter, icing, patterns, toppings, toppers, custom greeting cards, and piped names.
   - Bakery room chat with chefs and customers sharing tips, orders, and stories.
   - Conveyor belt controls with `Space` or button to advance steps.
4. **Purble Valley Farm & Agricultural Economy**:
   - Westside farm with corn, wheat, carrots, onions, coconuts, eggs, pumpkins, and tomatoes.
   - Quantity-only harvesting: crops/eggs remain full-sized while count decreases.
   - Harvested goods are carried in your visible 3D player basket.
5. **Page & Leaf Book Shop**:
   - Browse 8 illustrated books with covers, authors, and prices.
   - Press **`P`** to pick books into your visible 3D Book Bag.
   - Walk to the cash register and press **`E`** to confirm and buy your book bag.
6. **Purble City Exchange Center**:
   - Dual 3D tiered produce racks displaying all 8 farm goods to your left and right.
   - Press **`E`** or click to Sell ALL carried farm produce in one go.
   - 3D Gold Coin counting and handover animation with rhythmic coin-counting audio ticks.
7. **Rich Sound Effects & Ambient Audio**:
   - Procedural Web Audio API sound effects for footsteps, baking, vehicle engines, train chugs, crowd chatter, and coin counts.

---

## Controls

- **`W`, `A`, `S`, `D` or Arrow Keys**: Walk / move inside village and rooms.
- **Mouse / Drag**: Look around / rotate camera perspective.
- **`Esc`**: Pause / resume mouse look mode.
- **`P`**: Pick nearby or hovered book in Book Shop.
- **`E` or `Enter`**: Enter buildings, buy book bag at register, or sell all farm produce at Exchange counter.
- **`Space`**: Advance cake baking conveyor step.
- **`H`**: Toggle bottom control dock.

---

## Tech Stack

- **React 18** + **Vite**
- **Three.js** (WebGL 3D engine with PBR materials, shadows, and post-processing)
- **Tailwind CSS v4** (Modern utility styling)
- **Lucide React** (UI icons)
