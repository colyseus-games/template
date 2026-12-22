import assert from "assert";
import { generateKeyPairSync } from "node:crypto";

import { readDiscordTicket } from "../src/discord.js";
import { ticket, useTickets } from "./tickets.js";

describe("Discord tickets", () => {
  useTickets();

  it("says who the player is, once", () => {
    const one = ticket();
    assert.deepStrictEqual(readDiscordTicket(one), { id: "abc", name: "Ana" });
    assert.strictEqual(readDiscordTicket(one), null);
  });

  it("refuses what it can't trust", () => {
    const [payload, signature] = ticket({ id: "mine" }).split(".");
    const forged = Buffer.from(Buffer.from(payload, "base64url").toString().replace("mine", "your")).toString("base64url");
    for (const bad of [
      `${forged}.${signature}`, ticket({}, generateKeyPairSync("ed25519").privateKey), ticket({ game: "one-game-a-week-2" }),
      ticket({ expires: Date.now() - 1 }), "", "a.b", null, 5, {},
    ]) { assert.strictEqual(readDiscordTicket(bad), null); }
  });
});
