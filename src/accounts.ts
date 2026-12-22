import { createHash, randomBytes } from "node:crypto";
import { createEndpoint } from "colyseus";
import { readDiscordTicket } from "./discord.js";
import { db } from "./storage.js";

/*
 * Who a player is, from one visit to the next. The browser keeps a secret key (`src/client/account.ts`) and sends it
 * when joining; `playerOf(key)` turns it into the id to save things under. Guests have one too, so nothing has to wait
 * for a login. Signing in with Discord gives the guest's own player to the Discord account, with everything saved so far.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, player TEXT NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS discord (id TEXT PRIMARY KEY, player TEXT NOT NULL UNIQUE, name TEXT NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS sessions_player ON sessions (player);
`);

const sessionPlayer = db.prepare("SELECT player FROM sessions WHERE key = ?");
const addSession = db.prepare("INSERT INTO sessions (key, player) VALUES (?, ?)");
const dropSession = db.prepare("DELETE FROM sessions WHERE key = ?");
/** A player stays signed in on their latest 10 browsers. */
const trimSessions = db.prepare(`DELETE FROM sessions WHERE player = ? AND rowid NOT IN
  (SELECT s.rowid FROM sessions s WHERE s.player = sessions.player ORDER BY s.rowid DESC LIMIT 10)`);
const discordById = db.prepare("SELECT player FROM discord WHERE id = ?");
const discordByPlayer = db.prepare("SELECT name FROM discord WHERE player = ?");
const addDiscord = db.prepare("INSERT INTO discord (id, player, name) VALUES (?, ?, ?)");
const renameDiscord = db.prepare("UPDATE discord SET name = ? WHERE id = ?");

// only hashes are stored, so what's in the database can't be used to sign in
const digest = (key: string) => createHash("sha256").update(key).digest("hex");
const isKey = (key: unknown): key is string => typeof key === "string" && key.length >= 20 && key.length <= 100;

/** The player a key belongs to. Never show it to other players. Without a usable key it's a new one every time. */
export function playerOf(key: unknown): string {
  const hash = digest(isKey(key) ? key : randomBytes(24).toString("hex"));
  return (sessionPlayer.get(hash)?.player as string) ?? hash;
}

/** The Discord name of a player who signed in, or `null` for a guest. It can be anything, so never use it as HTML. */
export function discordName(player: string): string | null {
  return (discordByPlayer.get(player)?.name as string) ?? null;
}

/** Signs in whoever a ticket belongs to. `claimed` says that the guest with this `key` became the account. */
export function signIn(key: unknown, ticket: unknown) {
  const who = readDiscordTicket(ticket);
  if (!who) { return null; }
  const current = playerOf(key);
  let player = discordById.get(who.id)?.player as string;
  const claimed = !player && discordName(current) === null;
  if (player) {
    renameDiscord.run(who.name, who.id);
  } else {
    // a second Discord account on the same browser starts from nothing
    player = claimed ? current : randomBytes(32).toString("hex");
    addDiscord.run(who.id, player, who.name);
  }
  const session = randomBytes(32).toString("hex");
  addSession.run(digest(session), player);
  trimSessions.run(player);
  return { key: session, name: who.name, claimed };
}

/** Routes for `src/client/account.ts`, which work before a room is joined. */
export const accountRoutes = {
  account_who: createEndpoint("/account/who", { method: "POST" }, async ({ body }) => ({ name: discordName(playerOf((body as any)?.key)) })),
  account_discord: createEndpoint("/account/discord", { method: "POST" }, async ({ body, error }) => {
    const { key, ticket } = (body ?? {}) as any;
    const signedIn = signIn(key, ticket);
    if (!signedIn) { throw error("UNAUTHORIZED", { message: "Discord sign-in didn't work. Try again" }); }
    return signedIn;
  }),
  account_leave: createEndpoint("/account/leave", { method: "POST" }, async ({ body }) => {
    const key = (body as any)?.key;
    if (isKey(key)) { dropSession.run(digest(key)); }
    return {};
  }),
};
