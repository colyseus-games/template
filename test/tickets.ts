import { generateKeyPairSync, sign } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");

let made = 0;

/** A ticket like the live server gets, for tests that `useTickets()`. */
export function ticket(data: object = {}, key = privateKey) {
  const payload = Buffer.from(JSON.stringify({ game: "one-game-a-week-1", id: "abc", name: "Ana", expires: Date.now() + 60_000 + made++, ...data })).toString("base64url");
  return `${payload}.${sign(null, Buffer.from(payload), key).toString("base64url")}`;
}

/** Makes this suite's server accept them. */
export function useTickets() {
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
}
