# AI-Enabled Customizable Indoor Mapping and Context-Aware Navigation Platform

Interactive demonstration website for a final-year research project. It uses a fictional three-floor building, "Meridian Mall". No paid APIs, backend or internet connection are needed.

## Run it

**Quickest:** open `dist/index.html` in Chrome, Edge, Firefox or Safari.

**For development** (Node.js 20.19+ or 22.12+):

    npm install
    npm run dev       # local server, address is printed
    npm test          # routing, assistant and camera-transform tests
    npm run build     # rebuilds the single-file dist/index.html

## What is real and what is simulated

| Part | Status |
|---|---|
| A* route search, step-free routing, blocked edges | Real, runs in the browser |
| Navigation graph generated from corridors and door positions | Real |
| Camera-to-plan homography | Real maths, on hand-chosen calibration points and synthetic images |
| Map editing, publishing, version history, shared event state | Real, held in memory (lost on reload) |
| Floor plan AI reconstruction | Simulated. Uploaded files are displayed (PNG/JPG) or named, never analysed |
| Object detection, tracking IDs, confidence, CCTV footage | Simulated |
| Positioning (BLE, Wi-Fi, QR, motion) and confidence values | Simulated |
| LLM and semantic search | Rule and keyword based stand-in |

Do not quote any confidence figure in the demo as a research result.

## A 5-minute supervisor walkthrough

1. **Hero**, then **Mapping**: run the reconstruction, rename a room, approve. The new name appears everywhere.
2. **CCTV**: place the box. After 5 s of verification Corridor B closes. Then cover the camera and repeat to show the limitation.
3. **Routing**: compare 86 m with the rerouted path. Turn on wheelchair routing to see a different detour.
4. **Assistant**: ask "Where can I buy shoes?" and send the result to the phone.
5. **Mobile**: start navigation, press Walk, then Simulate obstacle.
6. **End to end**: press Play walkthrough.

"Reset" in the top bar restores the starting state.

## Structure

    src/core/       astar.js, graph.js, sim.js (central controller), assistant.js, homography.js
    src/data/       building.js (rooms, facilities, cameras)
    src/ui/         shared map renderer and helpers
    src/sections/   one module per page section
    src/styles/     base.css, sections.css
    tests/          node:test suite

All panels subscribe to `sim` in `src/core/sim.js`, so one event updates CCTV, maps, graph, admin and phone together. The end-to-end walkthrough drives the same controller, with its own scripted visitor position.

## Replacing simulations with real integrations

| Simulation | Replace with | Where |
|---|---|---|
| Staged reconstruction | A service returning rooms, doors and corridors | `sections/floorplan.js`, `data/building.js` |
| `sim.placeObstacle()` and timer | Detector and tracker events over WebSocket | `core/sim.js` |
| `parseIntent()` | An LLM returning the same `{action, terms, accessible, nearest}` object | `core/assistant.js` |
| Scripted positions | BLE / Wi-Fi positioning output `{x, y, level, confidence}` | `sections/positioning.js` |

Keep the rule that the LLM only returns intent. Facilities and routes must come from the database and A*.

## Known limits

- One fixed sample floor geometry. Admins can rename, retype, close doors and block corridors, but cannot draw new walls or add floors.
- Scroll-pinned storytelling applies on screens at least 1100 × 700; smaller screens get the same controls unpinned.
- Reduced-motion settings turn off automatic animation.
"# map" 
