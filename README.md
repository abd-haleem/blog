# abdulhaleem

A résumé you can drive. A LiDAR car follows a coast road from 2013 to now; scroll for autopilot, or press W to take the wheel.

- `index.html`: all the words
- `src/land.js`: the road, terrain, sea and grass
- `src/landmarks.js`: the twelve stops, forest, villages, boats, city and biplane
- `src/sky.js`, `src/post.js`: light and weather; haze, LiDAR view, motion blur and grading
- `src/car.js`, `src/fx.js`: the car; rain, signs, gantries and upgrades
- `src/main.js`: driving, camera, and the look of each stop
- `src/panels.js`: dialogs and mini-games

```bash
npm install
npm run dev
npm run deploy   # builds, then publishes the Cloudflare Worker in wrangler.jsonc
```

## Credits

Car: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Unity Fan (public domain) and Eric Chadwick / Darmstadt Graphics Group for Khronos, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: logos and textures removed, simplified, new paint.
