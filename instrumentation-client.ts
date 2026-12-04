import { initBotId } from "botid/client/core";

// Requests BotID attaches challenge headers to; checked with checkBotId() on the server.
initBotId({
  protect: [
    { path: "/api/photos/*/comments", method: "POST" },
    { path: "/api/g/*/photos/*/comments", method: "POST" },
  ],
});
