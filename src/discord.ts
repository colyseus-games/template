import { createPublicKey, verify } from "node:crypto";
import { basename } from "node:path";

/*
 * Signing in with Discord. The server has no network, so a service next to it talks to Discord and signs a ticket
 * that says who the player is. `src/client/discord.ts` gets one; send it in a message and read it here.
 */

/** `id` is always the same for one person in this game, and means nothing outside of it: it isn't their Discord id. */
export interface DiscordPlayer { id: string; name: string; }

const used = new Map<string, number>();

/** Who a ticket belongs to, or `null` if it's forged, too old, used before or for another game. */
export function readDiscordTicket(ticket: unknown): DiscordPlayer | null {
  // both are set on the live server only
  const { DISCORD_LOGIN_KEY: key, STATE_DIRECTORY: dir } = process.env;
  if (!key || !dir || typeof ticket !== "string" || ticket.length > 2000) { return null; }
  const [payload, signature] = ticket.split(".");
  if (!payload || !signature) { return null; }
  try {
    const publicKey = createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
    if (!verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, "base64url"))) { return null; }
    const { game, id, name, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
    const now = Date.now();
    for (const [old, until] of used) { if (until < now) { used.delete(old); } }
    if (game !== basename(dir) || expires < now || used.has(payload)) { return null; }
    used.set(payload, expires);
    return { id, name };
  } catch {
    return null;
  }
}
