# Home page

The page at aleksandersarkezi.com is static and lives in `deploy/site/`. Only its 3D script needs a build step:
`src/rack.js` is the source, `deploy/site/3d/rack.js` is the built file with three.js bundled in. The built file is
committed, so the server and the deploy workflow need no Node.

    cd web
    npm install
    npm run build

## Where things are
- `deploy/site/index.html`: the whole page, all text is real HTML. Without WebGL or JavaScript it still reads fine.
- `deploy/site/3d/boot.js`: the boot screen. Loaded in `<head>` without `defer` so it is there from the first paint. Plays once per tab, a click, Escape, Enter or Space skips it.
- `deploy/site/3d/rack.css`, `404.css`: styles.
- `deploy/site/3d/nav.js`: the menu button on phones, hides the top bar while scrolling down on wide screens, and marks the top bar link of the section in view (`aria-current`). Works without WebGL, no build step.
- `deploy/site/3d/contact.js`: the "Copy address" button next to the mail link.
- `web/src/rack.js`: rack, camera, animations, live check, simulations.

## How the script works
- Each `<section>` has a camera keyframe in `KEY`, looked up by section id. Adding or removing a section means adding or removing its key.
- On phones (up to 820px) the rack stands in the text: every `.slot` in `index.html` gets a 2D canvas and `phoneFrame` copies the WebGL picture into the ones on screen. The Ship, Serve and Watch lists are only for screen readers there, the steps are on the rack. `rack.js` sets the `has3d` class and removes it when WebGL fails.
- `--w` in `rack.css` is the widest the page gets (90rem, 1440px). Text, top bar and rack all follow it, `rack.js` reads it as `F0`.
- `nudging` slides the sitecheck unit out once, a few seconds after the start, as a hint that machines can be clicked.
- `build('midnight')` makes the cabinet. `STY` also holds `graphite` and `silver`.
- Rack units are made with `unit(id, height, sectionToOpen, tooltip, colours, drawFace)`, top to bottom. A unit whose id equals a section id slides out in that section.
- `LANES` holds the Ship / Serve / Watch steps, used for both the HTML lists and the 3D slabs.
- `FAILS` holds the Break it texts. They describe `deploy/docker-compose.yml` and `deploy/Caddyfile`, so change them together.
- git push and Break it are simulations in the browser and never touch the server.
- The commit on the docker unit and in the footer comes from the text `deploy.sh` writes between the `<!-- deploy -->` markers.
- `prefers-reduced-motion` turns the animations off.

## CSP
No inline scripts or styles and no CDN, because the Caddyfile only allows `'self'`.
