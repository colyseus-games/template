import { endpoint } from "./endpoint.js";

/** The game was opened inside Discord, as an activity. */
export const inDiscord = location.hostname.endsWith(".discordsays.com");

const server = new URL(endpoint);
/** False in development: only the published game can sign people in. */
export const canUseDiscord = inDiscord || server.origin !== location.origin;

/**
 * Asks Discord who the player is, for the server to check with `readDiscordTicket`. A ticket works once, for two minutes.
 * Inside Discord it can be called at any time, and only the first time shows a question. Elsewhere it opens a pop-up,
 * so call it right in a click. Rejects with an `Error` to show the player.
 */
export function discordTicket(): Promise<string> {
  if (!canUseDiscord) { return Promise.reject(new Error("Discord sign-in only works in the published game")); }
  const from = inDiscord ? location.origin : server.origin;
  const popup = inDiscord ? null
    : window.open(`${server.origin}/discord-login/start?game=${server.pathname.split("/")[1]}`, "discord-login", "popup,width=520,height=780");
  if (!inDiscord && !popup) { return Promise.reject(new Error("Your browser blocked the Discord window")); }

  return new Promise((resolve, reject) => {
    const done = (error?: string, ticket?: string) => {
      removeEventListener("message", onMessage);
      clearInterval(watch);
      if (ticket) { resolve(ticket); } else { reject(new Error(error)); }
    };
    const onMessage = ({ origin, source, data }: MessageEvent) => {
      if (origin !== from || source !== (popup ?? parent) || data?.type !== "discord-login") { return; }
      done(data.error ?? "Discord sign-in didn't work. Try again", data.ticket);
    };
    // the answer can arrive just after the window closes
    const watch = setInterval(() => {
      if (popup?.closed) { clearInterval(watch); setTimeout(done, 1000, "The Discord window was closed. Try again"); }
    }, 500);
    addEventListener("message", onMessage);
    if (inDiscord) { parent.postMessage({ type: "discord-login" }, location.origin); }
  });
}
