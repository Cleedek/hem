// Build for Reddit. The devvit plugin builds src/client (the game) and src/server together.
import { devvit } from "@devvit/start/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [devvit()],
});
