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

Tap through the five original tutorial slides, then swipe the home preview to pick a level pack and tap the preview or Play icon. Move with **WASD** or arrow keys, aim with the mouse, click to fire, and press **M** to lay a mine. On a touch screen, drag in the playfield to move with the joystick, tap to fire, or press and hold to lay a mine. You can fire with a second finger while dragging. Press **Esc** to pause or resume. The original 568 × 320 landscape scene scales uniformly with black letterboxing as needed.

On the home screen, press **U** to open upgrades. Press **1**, **2**, or **3** to select an upgrade, **Enter** or **Space** to confirm, and **Esc** to cancel or return home.

Run `npm test` for simulation and save tests, `npm run build` to build the static site into `web/dist/`, and `npm run preview` to preview it.

The first two arenas use measurements and colors from the original iPhone screenshots in `Tanks/Images.xcassets`. The original `levels.txt` and `tanktypes.txt` were served from `http://Montablo.eu5.org/Tanks/` and are no longer available there. The other 48 layouts are original block-grid arenas inspired by the Wii Play Tanks campaign. The [Wii roster reference](https://strategywiki.org/wiki/Wii_Play/Tanks!) informs the order, weapons, ricochets, and ammo limits; movement and timing are tuned for this port. Clear the first pack to progress into the second with your remaining lives. The two red tanks visible in the second screenshot are AI allies in this solo port. The original Game Center icon is visible but does not open Apple leaderboards.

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
