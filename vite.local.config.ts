// Local preview in a normal browser, without Reddit: npm run local
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/client",
  plugins: [
    {
      name: "open-the-game",
      configureServer(server) {
        // The address without a file name shows the game.
        server.middlewares.use((req, res, next) => {
          if (req.url === "/" || req.url === "/index.html") req.url = "/game.html";
          // There is no Reddit server here. Say so politely, and the game keeps its save in the browser.
          if (req.url?.startsWith("/api/")) {
            res.setHeader("Content-Type", "application/json");
            res.end('{"type":"offline"}');
            return;
          }
          next();
        });
      },
    },
  ],
});
