# Wonder Island: STEM Adventures with Pip

A story-based 3D learning game for children in **KG to Grade 2** (ages 4–8), built with
[three.js](https://threejs.org), TypeScript and Vite.

Pip the robot crash-lands on Wonder Island. To fly again, Pip needs four power crystals,
one hidden in each STEM zone. Children earn a crystal by finishing that zone's activities.
When all four are back in the rocket, there's a launch finale.

Every line of dialogue is read aloud by the narrator voice, so children who can't read yet
can play on their own.

## The zones and what they teach

| Zone | Activity | Skills |
| --- | --- | --- |
| 🤖 **Gear Workshop** (Robotics) | **Code Pip**: plan a path with arrow commands, press GO | Sequencing, algorithms, debugging (5 levels, with hints after 2 tries) |
| | **Build a Robot**: pick the right part for each job | Robot parts and what they do: wheels move, battery powers, claws grab, cameras see, a chip thinks |
| 🎨 **Rainbow Studio** (Crafts) | **Color Mixer**: pour two paints to make a new colour | Primary and secondary colours |
| | **Shape Builder**: fill a picture (house, rocket, car) with the right shapes | Recognising shapes and building pictures from them |
| 🍎 **Number Garden** (Maths) | **Apple Count**: pick N apples; count apples on a ten-frame | Counting 1–10, one-to-one correspondence, recognising numbers |
| | **Add & Take Away**: Benny the bear's picnic, plus a hungry bird | Addition and subtraction within 10, using real objects |
| 🔬 **Discovery Lab** (Science) | **Sink or Float**: predict, then drop the object in the tank | Predict, test, observe, explain |
| | **Grow a Sunflower**: give the seed what it needs | What plants need (soil, water, sunlight, air) and how they grow |

Wrong answers are never punished. Children get a gentle "try again" and often an
explanation. Stars (1–3) depend on how many tries it took, and the best score is saved.

## Running it

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173 (also reachable on your network, for testing on a tablet)
npm run build      # typecheck + production build in dist/
npm run preview    # serve the production build
```

The build is fully static (`base: './'`), so you can host `dist/` anywhere: GitHub Pages,
Netlify, or a school web server.

**Dev shortcut:** open `/?play=<activity-id>` to jump straight into an activity,
for example `/?play=math-count`. Activity ids are listed in [src/content.ts](src/content.ts).
In the browser console, `wonder.progress.reset()` clears saved progress.

## How it's built

```
src/
  main.ts              entry: creates the App, UI and title scene
  content.ts           the curriculum map: zones -> activities (add new ones here)
  core/
    App.ts             renderer, shared sky/lights/clouds, camera, input, scene switching
    Scene.ts           base scene: setup() builds 3D, enter() runs the story flow
    ui.ts              HTML overlay: speech bubble, big choice buttons, modals, HUD
    audio.ts           synthesized sound effects, procedural music, narrator voice
    tween.ts           promise-based animation (await to(obj.position, {...}, 0.5))
    fx.ts              particle bursts: confetti, sparkles, splashes, smoke
    materials.ts       cached toy-plastic materials, colour palette, text textures
    progress.ts        stars and story progress saved in localStorage
    assets.ts          GLB loader for Blender models (see below)
  models/              procedural 3D models: Pip, world, props, zone landmarks
  scenes/              title, hub, and one folder per zone with its activities
```

All graphics, sounds and music are generated in code, so the app has **no asset files**
and works offline once loaded. (The Baloo 2 font comes from Google Fonts, with system
fonts as a fallback.) The narrator uses the browser's built-in speech synthesis. Voice
quality depends on the device: Edge, Chrome and Safari all have good English voices.

### Adding an activity

1. Create a scene in `src/scenes/<zone>/` that extends `ActivityScene`, and give it a unique `id`.
2. Build the 3D content in `setup()`. Write the story and gameplay as an `async enter()`
   using `this.say(...)`, `ui.choices(...)`, `this.correct()` / `this.wrong()`, and
   finish with `this.finish([...])`.
3. Register it in the zone's `activities` list in [src/content.ts](src/content.ts).

### Using Blender models

The current models are made in code with three.js. To replace one with a Blender model,
export it from Blender as **glTF Binary (.glb)** into `public/models/`, then load it with
`loadModel('models/name.glb')` from [src/core/assets.ts](src/core/assets.ts). It handles
shadows and caching, and the returned `animations` work with `THREE.AnimationMixer`.
Keep models low-poly (under about 20k triangles each) so the game runs smoothly on tablets.

## Grown-ups' panel

The ⚙️ button explains what the app teaches and has switches for sound effects, voice and
music, plus a "Reset progress" button (you tap it twice to confirm).
