import assert from "assert";
import { generateKeyPairSync, sign } from "node:crypto";

import { readDiscordTicket } from "../src/discord.js";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const ticket = (data: object, key = privateKey) => {
  const payload = Buffer.from(JSON.stringify({ game: "one-game-a-week-1", id: "abc", name: "Ana", expires: Date.now() + 60_000, ...data })).toString("base64url");
  return `${payload}.${sign(null, Buffer.from(payload), key).toString("base64url")}`;
};

describe("Discord tickets", () => {
  const { DISCORD_LOGIN_KEY, STATE_DIRECTORY } = process.env;
  before(() => {
    process.env.DISCORD_LOGIN_KEY = publicKey.export({ type: "spki", format: "der" }).toString("base64");
    process.env.STATE_DIRECTORY = "/var/lib/weekly/one-game-a-week-1";
  });
  after(() => {
    delete process.env.DISCORD_LOGIN_KEY;
    delete process.env.STATE_DIRECTORY;
    Object.assign(process.env, DISCORD_LOGIN_KEY && { DISCORD_LOGIN_KEY }, STATE_DIRECTORY && { STATE_DIRECTORY });
  });

  it("says who the player is, once", () => {
    const one = ticket({});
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
