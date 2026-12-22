import type { ColyseusSDK } from "@colyseus/sdk";
import { canUseDiscord, discordTicket, inDiscord } from "./discord.js";

const STORAGE = "account";
/** How long joining waits for Discord. The first time it asks a question, which can be left open. */
const WAIT_MS = 10_000;

/** Both keys work like passwords. `guest` is who this browser is when it isn't signed in. */
interface Keys { guest: string; session?: string; signedOut?: boolean; }

const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Storage can be blocked where the game is embedded; then a player is new on every visit. */
function load(): Keys {
  try {
    const keys = JSON.parse(localStorage.getItem(STORAGE));
    if (typeof keys?.guest === "string") { return keys; }
  } catch { /* blocked */ }
  return { guest: secret() };
}

/**
 * Who is playing. Wait for `ready` before joining a room, and pass `key` in the join options for `playerOf()`.
 * Inside Discord everyone is signed in by themselves; elsewhere call `signIn()` from a button.
 */
export function createAccount(client: ColyseusSDK<any>) {
  const keys = load();
  const save = () => { try { localStorage.setItem(STORAGE, JSON.stringify(keys)); } catch { /* blocked */ } };
  save();
  const post = async (path: string, body: object) => (await client.http.post(path as any, { body } as any)).data as any;
  let busy: Promise<void> | null = null;

  const account = {
    /** The Discord name, or `null` for a guest. */
    name: null as string | null,
    /** Works like a password: only send it to the server. */
    get key() { return keys.session ?? keys.guest; },
    canSignIn: canUseDiscord,
    /** Called when the player signed in or out. Rooms they're in still know them as who they were: join again. */
    onChange: () => {},

    /** Rejects with an `Error` to show the player. Call it right in a click: outside Discord it opens a window. */
    signIn(): Promise<void> {
      busy ??= (async () => {
        const answer = await post("/account/discord", { ticket: await discordTicket(), key: account.key });
        keys.session = answer.key;
        keys.signedOut = false;
        // that guest is the account now, so whoever signs out here is someone new
        if (answer.claimed) { keys.guest = secret(); }
        save();
        account.name = answer.name;
        account.onChange();
      })().finally(() => { busy = null; });
      return busy;
    },

    async signOut() {
      const { session } = keys;
      keys.session = undefined;
      keys.signedOut = true; // or Discord would sign them in again on the next visit
      save();
      account.name = null;
      if (session) { await post("/account/leave", { key: session }).catch(console.warn); }
      account.onChange();
    },

    /** Settled once it's known who is playing. Never rejects: without an answer they play as a guest. */
    ready: Promise.resolve(),
  };

  account.ready = (async () => {
    if (inDiscord && !keys.signedOut) {
      await Promise.race([account.signIn(), new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
    }
    if (account.name === null && keys.session) { account.name = (await post("/account/who", { key: keys.session })).name; }
  })().catch(console.warn);
  return account;
}
