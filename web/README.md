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
- `deploy/site/3d/nav.js`: marks the top bar link of the section in view (`aria-current`). Works without WebGL, no build step.
- `deploy/site/3d/contact.js`: the "Copy address" button next to the mail link.
- `web/src/rack.js`: rack, camera, animations, live check, simulations.

## How the script works
- Each `<section>` has a camera keyframe in `KEY`, looked up by section id. Adding or removing a section means adding or removing its key.
- On phones the first section shows the text first and the rack below it. `riseY` moves the rack up with the page until it reaches its usual place in the upper half.
- `build('midnight')` makes the cabinet. `STY` also holds `graphite` and `silver`.
- Rack units are made with `unit(id, height, sectionToOpen, tooltip, colours, drawFace)`, top to bottom. A unit whose id equals a section id slides out in that section.
- `LANES` holds the Ship / Serve / Watch steps, used for both the HTML lists and the 3D slabs.
- `FAILS` holds the Break it texts. They describe `deploy/docker-compose.yml` and `deploy/Caddyfile`, so change them together.
- git push and Break it are simulations in the browser and never touch the server.
- The commit on the docker unit and in the footer comes from the text `deploy.sh` writes between the `<!-- deploy -->` markers.
- `prefers-reduced-motion` turns the animations off.

## CSP
No inline scripts or styles and no CDN, because the Caddyfile only allows `'self'`.
