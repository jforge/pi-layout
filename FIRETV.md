# Fire TV

How PI LAYOUT pages run on a Fire TV, which apps use them, and which license terms go with each copy.

A Fire TV app is one Android WebView with the page files inside. The apps copy files from this repo when they are packed. They do not load this repo over the network. The packer is `ftv-push`. It is the driver, not an app.

| App (label on the TV) | Package | What it copies from PI LAYOUT | License of the app's own code |
|---|---|---|---|
| PI LAYOUT | `de.jforge.layoutref` | The sample site as it is: `index.html`, `pages/`, `css/`, `js/`, `images/`, the guides | PI LAYOUT terms (below) |
| MCP MATRIX | `de.jforge.matrixdeck` | `css/pi.css`, `js/theme.js`, `js/rain.js`, `js/md.js`, `js/gone.js` | All rights reserved |
| SIGNAL DECK | `de.jforge.shelly` | `css/pi.css`, `js/theme.js` | MIT |
| SKYWATCH | `de.jforge.skywatch` | `css/pi.css`, `js/theme.js` | All rights reserved |
| OPERATOR PAD | `de.jforge.operatorpad` | `css/pi.css`, `js/theme.js` | MIT |
| STAR MAP | `de.jforge.starmap` | `pages/starmap.html`, `css/pi.css`, `css/starmap.css`, `js/theme.js`, `js/gone.js`, `js/starmap.js` | All rights reserved |

License rules for every app:

- Each app ships `LICENSE` from this repo as `PI-LAYOUT-LICENSE`. It is copied at every push, so a new license text reaches the app at its next push.
- Code copied from here stays MIT.
- Page layouts and visual design taken from here stay CC BY-SA 4.0. Credit: "Design based on PI LAYOUT by Klaus Pittig." An app design that builds on it is shared under CC BY-SA 4.0 too.
- Nothing from `brand-assets/` goes into an app. Those files are All Rights Reserved.
- Each app repo has a `NOTICE` file that says which part falls under which license.

Rules for a new app:

- Copy the files. Do not load this repo over the network. The page must work offline.
- Copy `LICENSE` with them, as `PI-LAYOUT-LICENSE`.
- Use sizes for a TV seen from the sofa, and make every control reachable with the arrow keys and OK.
