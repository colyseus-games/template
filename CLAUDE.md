# Working on this game

A multiplayer browser game the Colyseus community builds in one week, one Discord request at a time.
Each request is a fresh session: what isn't written down here, in `GAME.md` or in `LOG.md` is forgotten.

## Every task
1. Read `GAME.md` (what the game is) and `LOG.md` (what was done, and what was learned).
2. Make the change. Keep the game playable by two or more people at every commit.
3. Run `pnpm typecheck`, `pnpm test` and `pnpm smoke`. Add or update a test when the rules of the game change.
   In tests, wait until the state shows the change, not for one patch or tick: a flaky test blocks the deploy.
4. Look at `.smoke/screenshot.png`: does it look right, and does it fit the art direction?
5. Update `GAME.md` if the design changed. Don't edit `LOG.md`: give its new line to `finish_task`, which adds it.
6. Commit everything as one commit and push to the branch you're on, never to `main`. Other requests may be built at
   the same time, so keep to what yours needs. Your branch goes on `main` when it's its turn, and that deploys the game.

## Rules
- The server decides. Clients send inputs, never results.
- `src/shared/` runs on both sides. Keep it pure: no clocks, no randomness, no DOM.
- Read `.claude/skills/colyseus` before writing room, schema or SDK code: the APIs changed in 0.18.
- Asset URLs must be relative (`assets/x.glb`, not `/assets/x.glb`), or they 404 on itch.io.
- Call `markConnected()` once the first state has arrived. The smoke test waits for it.
- The server runs in a sandbox: 300 MB of memory, no network, one process. Keep the default WebSocket
  transport and port. Every push restarts it, which ends the matches being played.
- Save what has to last (scores, coins, unlocks) with `src/storage.ts`, a SQLite file that survives deploys.
  Nothing else on disk is writable. Save when it changes, not on shutdown.
  - Real players' data is in there: new code has to read what older versions saved. Never drop or reset it.
  - Save under `playerOf(options.key)` from `src/accounts.ts`: it's the same player on every visit, guest or signed in.
    That key works like a password, and the id is private too, so never put either in the room state.
- Don't commit secrets, and don't make the server call other services or run what players send it.
- **Signing in with Discord is built in: every game keeps it.** `src/client/account.ts` signs people in by themselves
  inside Discord, and from a button elsewhere. When you replace the starter game, wait for `account.ready` before joining,
  pass `account.key` in the join options, show `discordName()` where the game shows names, and give the button a place
  that fits the design. Guests can always play, and keep what they have when they sign in.
  - It can't work in development. Test with made-up tickets, as in `test/accounts.test.ts`.
  - Discord is only for signing players in. Leave `src/discord.ts` and `src/client/discord.ts` as they are, and add
    nothing else from Discord, or about its servers or the community.
- Files in `.github/workflows` can't be changed from here; a push that touches them is rejected.

## Rendering
The client draws with **PixiJS 3D** (`@pixi/3d`), and `pixi.js` for the HUD and menus on the same canvas.
- Read `node_modules/@pixi/3d/skills/pixijs-3d/SKILL.md` and the reference for your job before writing any
  of it (run `pnpm install` first). The library is new, and unlike both Three.js and the old `pixi3d` package.
- `src/client/scene.ts` is only a starting point: arena, lights, camera and a capsule per player.
- Use another renderer only if the design in `GAME.md` says so. A 2D game can use `pixi.js` alone.

## Art
The community chose the art direction on day 1. It's in `GAME.md` under "Art direction", and it wins over
your own taste: new things should look like they belong with what's there.

- Any source is fine: existing models and textures, procedural ones made in code, or your own made and
  baked in Blender. Pick what fits the direction.
- **Existing art** needs a license that allows redistribution (CC0 is simplest). Add each source to
  `CREDITS.md` with its author, link and license. No art, characters or logos from other games or brands.
- **Blender** runs without a window through its Python package, `bpy`, which needs Python 3.13:
  `uv run --python 3.13 --with bpy scripts/art/<name>.py`. Commit the script next to the file it exports,
  so a later task can change the model instead of starting over. Render with Cycles on the CPU.
- Look at what you made: render or screenshot it, and compare it with the art direction.
- Commit exported files (`.glb`, `.webp`, `.png`) to `public/assets/`. Keep the whole folder under 20 MB
  so the game loads quickly.
- **The cover** is `cover.png`: 630×500 rendered at 2x, for itch.io and Discord. Stage it, don't screenshot the game:
  two or three of its characters or objects, large, in a scene that says what the game is, with its name in big
  letters and no HUD. Build it in `scripts/cover/index.html` from the game's own models, set
  `document.documentElement.dataset.ready = "true"` once it's drawn, and run `node scripts/cover/shoot.mjs`. Look at
  it: nothing covered, cut off or floating, and still readable at 315×250. Only remake it when asked to.
- **The itch.io page's text** is `ITCH.md`: `## ` headings for Title, Short description (one sentence), Description,
  Genre and Tags (up to 10). In the description: what you do and how you win, 3 to 5 bullets on what makes it fun, the
  controls, then that the Colyseus community built it in a week, with a link to this repo. Write for players and only
  about what's in the game now. Only change it when asked to.
- Kenney's CC0 packs, measured and with working code, are in https://github.com/colyseus/one-prompt-assets.
