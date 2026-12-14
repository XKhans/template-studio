# Template Studio

A small, offline motion graphics studio that runs in Chrome.
Minecraft and YouTube style animations, with your own text, colours and values.
Exports a zip of transparent PNG frames for Premiere, Resolve or CapCut.

Open `index.html` in Chrome. No install and no account needed.

## Templates

- **Stats Panel** - channel stats with counting numbers and segmented bars
- **Player Stats** - player card with pixel face, element tag and three stat bars
- **Elimination Overlay** - slamming banner with place and kill count
- **3D Item Showcase** - real 3D block spinning over a glow, with item name
- **Pixel Title** - blocky typed title with subtitle
- **Player Attack** - two 3D block characters, a sword clash, impact burst and hit text

## Add your own

Copy one block in `templates.js` and change the `draw` function.
It draws on a fixed 1920x1080 canvas:

```js
draw: function (c, t, p, dur) { /* draw the frame at time t */ }
```

`t` is seconds, `p` is the field values, `dur` is the length.
Fields listed in `fields` appear in the panel on their own.

## Export

PNG frames with a transparent background at 1920x1080, 1080x1920, 1080x1080,
4K or 720p, at 24, 30 or 60 fps.
Import the folder as an image sequence in your editor and put it above the video.

The layouts are built for 16:9. Portrait and square sizes keep the same shot
with transparent side bars, so crop or reframe them in your editor.

## Minecraft art

The app loads real block and item textures, player skins and the game font
from `assets/mc/`. These files come from the owner's own Minecraft install and
stay the property of Mojang. Use this build for your own videos only.
Delete `assets/mc/` and every page falls back to flat colours.
