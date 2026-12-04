import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // The repository-root .env holds the database and auth settings for every app.
  Object.assign(process.env, loadEnv(mode, "../..", ""));
  return {
    plugins: [tailwindcss(), tanstackStart(), viteReact()],
    ssr: { external: ["pg", "stripe"] },
  };
});
