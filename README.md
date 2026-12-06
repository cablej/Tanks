Tanks
=====

## Browser and iOS port

Simply Tanks is a single-player ricochet game. Defeat all rival tanks, earn points, and spend them on permanent upgrades. You start with three lives and earn another every fifth level. Your points, upgrades, and campaign checkpoints are saved locally on this device.

### Run in a browser

Use Node.js 22.12 or newer:

```sh
cd web
npm ci
npm run dev
```

Choose a campaign and open **Tutorial** for illustrated instructions. Move with **WASD** or arrow keys, aim with the mouse, and click to fire. On a touch screen, drag in the playfield to move with the joystick and tap to fire. You can fire with a second finger while dragging. Press **Esc** to pause or resume. The arena keeps its landscape aspect ratio.

Run `npm test` for simulation and save tests, `npm run build` to build the static site into `web/dist/`, and `npm run preview` to preview it.

The first two arenas use measurements and colors from the original iPhone screenshots in `Tanks/Images.xcassets`. The original `levels.txt` and `tanktypes.txt` were served from `http://Montablo.eu5.org/Tanks/` and are no longer available there. The port bundles reconstructed layouts, inferred tank behavior, and additional original layouts as JSON. The two red tanks visible in the second screenshot are AI allies in this solo port. Game Center features are not included.

### Build the iOS app

The checked-in Capacitor iOS project loads the same web build. On macOS with Xcode 26 or newer:

```sh
cd web
npm ci
npm run build
npx cap sync ios
npx cap open ios
```

Select the **App** scheme and an iOS simulator, then click **Run**. Set your development team and signing in Xcode to run on a physical device. Rebuild and run `npx cap sync ios` after changes to the web game.

### Host both games on Vercel

Import **cablej/Tanks** as a Vercel project (leave its Root Directory at the repository root) and select the port branch for a preview deployment. Use Node.js 22.12 or newer in the project's settings. The checked-in `vercel.json` builds a static Pocket Arcade landing page at `/`, Tanks at `/tanks/`, and **cablej/Pushy-Ballon** at `/pushy-balloon/`. No database or secrets are required.

Locally, run `npm --prefix web ci` followed by `bash arcade/build.sh`; serve `arcade/dist/` with a static web server. To release a new Pushy Balloon build, update the Git commit pinned as `pushy_ref` in `arcade/build.sh` and redeploy Tanks. The pushy build comes from that public commit, not a moving branch.

## Original project notes

To do:

Change bullets to be per tank.
Incorporate array of tanks.
In array -
UserTank or EnemyTank
each has type, so we can identify.
types:
UserTank - 0
EnemyTank - immobile - 1
"" - mobile - 2
...
