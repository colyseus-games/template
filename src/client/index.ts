import { ColyseusSDK, Callbacks } from "@colyseus/sdk";
import { Predict } from "@colyseus/sdk/predict";
import type { default as server } from "../app.config.js";
import type { MoveInput } from "../rooms/schema/MyRoomState.js";
import { stepEntity } from "../shared/movement.js";
import { createAccount } from "./account.js";
import { endpoint, markConnected } from "./endpoint.js";
import { createScene } from "./scene.js";

const statusEl = document.getElementById("status")!;

const client = new ColyseusSDK<typeof server>(endpoint);

const account = createAccount(client);
const accountButton = document.getElementById("account") as HTMLButtonElement;
accountButton.addEventListener("click", () => {
  accountButton.blur(); // or the keys that move the player press it again
  (account.name === null ? account.signIn() : account.signOut()).catch((e) => { statusEl.textContent = e.message; });
});
// the simplest way to join again as someone else; a game with more to lose should leave and rejoin its room
let joined = false;
account.onChange = () => { if (joined) { location.reload(); } };

const held = new Set<string>();
addEventListener("keydown", (e) => held.add(e.key.toLowerCase()));
addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));

/** Opposite keys cancel out, so the axis is always exactly -1, 0 or 1. */
function axis(negative: string[], positive: string[]): -1 | 0 | 1 {
  const back = negative.some((k) => held.has(k));
  const forward = positive.some((k) => held.has(k));
  if (back === forward) { return 0; }
  return back ? -1 : 1;
}

async function main() {
  const scene = await createScene();
  await account.ready;
  accountButton.hidden = !account.canSignIn;
  accountButton.textContent = account.name === null ? "Sign in with Discord" : "Sign out";
  joined = true;
  const room = await client.joinOrCreate("my_room", { key: account.key });
  const predict = Predict.get(room);

  // Other players' inputs aren't ours to predict: interpolate them toward the
  // latest snapshot instead. `smoothMs` springs the interpolated output — ~65 ms
  // of extra display lag buys velocity that stays continuous even when the
  // snapshot stream is rough. Use 0 where draw == hit precision matters most.
  predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], smoothMs: 65 });

  const input = room.input<MoveInput>({ mode: "reliable" });

  // The first patch is what creates our own Player.
  await new Promise<void>((resolve) => room.onStateChange.once(() => resolve()));
  const self = room.state.players.get(room.sessionId);

  predict.reconciler(self, {
    input,
    fields: ["x", "y", "vx", "vy"],
    // The same function the server runs — determinism is the whole contract.
    step: (ctx, predicted, command) => stepEntity(predicted, command, ctx.dt),
  });

  statusEl.textContent = `Playing as ${self.name}`;
  markConnected();

  const callbacks = Callbacks.get(room);

  callbacks.onAdd("players", (_player, sessionId) => {
    scene.addPlayer(sessionId, sessionId === room.sessionId);
  });

  callbacks.onRemove("players", (_player, sessionId) => {
    scene.removePlayer(sessionId);
  });

  room.onLeave(() => {
    statusEl.textContent = "Disconnected";
  });

  scene.app.ticker.add(() => {
    // Drives prediction, interpolation and the reconciler, and returns how many
    // fixed steps came due — so input rate follows the simulation rate, not the
    // monitor's refresh rate.
    const steps = predict.tick(performance.now());

    for (let i = 0; i < steps; i++) {
      input.data.moveX = axis(["a", "arrowleft"], ["d", "arrowright"]);
      input.data.moveY = axis(["w", "arrowup"], ["s", "arrowdown"]);
      input.send();
    }

    for (const [sessionId, player] of room.state.players) {
      // Predicted for us, interpolated for everyone else — one read either way.
      scene.movePlayer(sessionId, predict.value(player, "x"), predict.value(player, "y"));
    }
  });
}

main().catch((e) => {
  console.error(e);
  statusEl.textContent = "Could not connect";
});
