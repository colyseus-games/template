import assert from "assert";
import { discordName, playerOf, signIn } from "../src/accounts.js";
import { loadPlayer, savePlayer } from "../src/storage.js";
import { ticket, useTickets } from "./tickets.js";

describe("accounts", () => {
  useTickets();
  const key = (letter: string) => letter.repeat(48);

  it("keeps what a guest has when they sign in, on every browser", () => {
    savePlayer(playerOf(key("a")), { coins: 3 });
    const first = signIn(key("a"), ticket({ id: "1", name: "Ana" }));
    assert.strictEqual(first.claimed, true);
    assert.deepStrictEqual(loadPlayer(playerOf(first.key)), { coins: 3 });

    const second = signIn(key("b"), ticket({ id: "1", name: "Ana B" }));
    assert.strictEqual(second.claimed, false);
    assert.strictEqual(playerOf(second.key), playerOf(first.key));
    assert.strictEqual(discordName(playerOf(first.key)), "Ana B");
    assert.strictEqual(discordName(playerOf(key("b"))), null, "that guest stays a guest");
  });

  it("keeps two Discord accounts on one browser apart", () => {
    const one = signIn(key("c"), ticket({ id: "2" }));
    const two = signIn(one.key, ticket({ id: "3" }));
    assert.notStrictEqual(playerOf(two.key), playerOf(one.key));
  });

  it("signs out the oldest of more than 10 browsers", () => {
    const keys = Array.from({ length: 11 }, () => signIn(null, ticket({ id: "4" })).key);
    const player = playerOf(keys[10]);
    assert.deepStrictEqual(keys.map((one) => playerOf(one) === player), [false, ...Array(10).fill(true)]);
  });

  it("refuses made-up tickets, and never gives two people without a key the same player", () => {
    assert.strictEqual(signIn(key("d"), "made.up"), null);
    assert.notStrictEqual(playerOf(undefined), playerOf(undefined));
  });
});
