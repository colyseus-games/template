import assert from "assert";
import { ColyseusTestServer, boot } from "@colyseus/testing";

import appConfig from "../src/app.config.js";
import { MyRoomState, type MoveInput } from "../src/rooms/schema/MyRoomState.js";
import { ticket, useTickets } from "./tickets.js";
import { PLAYER_SPEED, TICK_RATE } from "../src/shared/constants.js";

describe("testing your Colyseus app", () => {
  useTickets();
  let colyseus: ColyseusTestServer<typeof appConfig>;

  before(async () => colyseus = await boot(appConfig));
  after(async () => colyseus.shutdown());

  beforeEach(async () => {
    await colyseus.cleanup();
  });

  it("advances a player from its buffered input", async () => {
    const room = await colyseus.createRoom<MyRoomState>("my_room", {});
    const client1 = await colyseus.connectTo(room);

    const player = room.state.players.get(client1.sessionId);
    assert.ok(player, "a Player is created on join");
    const startX = player.x;

    const input = client1.input<MoveInput>({ mode: "reliable" });
    input.data.moveX = 1;
    input.data.moveY = 0;
    input.send();

    await room.waitForNextMessage();  // the input reaches the server
    await room.waitForNextTimestep(); // the step that consumes it runs

    assert.ok(player.x > startX, "the buffered input advanced the player");
  });

  it("knows players who signed in with Discord by name, and nobody else", async () => {
    const guest = "g".repeat(48);
    const { data } = await colyseus.http.post("/account/discord", { body: { key: guest, ticket: ticket({ id: "room", name: "Ana" }) } } as any) as any;
    const room = await colyseus.createRoom<MyRoomState>("my_room", {});
    const ana = await colyseus.connectTo(room, { key: data.key });
    const other = await colyseus.connectTo(room, {});
    assert.strictEqual(room.state.players.get(ana.sessionId).name, "Ana");
    assert.match(room.state.players.get(other.sessionId).name, /^Guest/);
    assert.ok(!JSON.stringify(room.state.toJSON()).includes(data.key));
    await assert.rejects(async () => colyseus.http.post("/account/discord", { body: { key: guest, ticket: "made.up" } } as any));
    await colyseus.http.post("/account/leave", { body: { key: data.key } } as any);
    const who = await colyseus.http.post("/account/who", { body: { key: data.key } } as any) as any;
    assert.strictEqual(who.data.name, null);
  });

  it("clamps input that is out of range", async () => {
    const room = await colyseus.createRoom<MyRoomState>("my_room", {});
    const client1 = await colyseus.connectTo(room);

    const player = room.state.players.get(client1.sessionId);
    const startX = player.x;

    // A modified client claiming a huge axis value: sanitize clamps it to 1.
    const input = client1.input<MoveInput>({ mode: "reliable" });
    input.data.moveX = 100 as any;
    input.send();

    await room.waitForNextMessage();
    await room.waitForNextTimestep();

    // The room steps once per received input, so one input is exactly one step
    // of travel — at moveX clamped to 1, not the 100 the client asked for.
    assert.strictEqual(player.x, startX + PLAYER_SPEED * (1 / TICK_RATE));
  });

  it("shows two players each other's movement", async () => {
    const room = await colyseus.createRoom<MyRoomState>("my_room", {});
    const client1 = await colyseus.connectTo(room);
    const client2 = await colyseus.connectTo(room);
    await client2.waitForNextPatch();
    assert.strictEqual(client2.state.players.size, 2);

    const startX = client2.state.players.get(client1.sessionId)!.x;
    const input = client1.input<MoveInput>({ mode: "reliable" });
    input.data.moveX = 1;
    input.send();
    await room.waitForNextMessage();
    await room.waitForNextTimestep();

    // the next patch may have left the server before the step, so give the move a few
    const x = () => client2.state.players.get(client1.sessionId)!.x;
    for (let i = 0; i < 10 && x() === startX; i++) await client2.waitForNextPatch();
    assert.ok(x() > startX);
  });
});
