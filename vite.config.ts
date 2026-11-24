import { defineConfig } from "vite";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  ssr: { external: ["@app-builder/core", "@app-builder/core/react", "@app-builder/core/ssr", "@app-builder/core/schema"] },
  // The fonts go inside the stylesheet: Bloom's view in an assistant takes this CSS and can't load files.
  build: { assetsInlineLimit: (file) => file.endsWith(".woff2") ? true : undefined },
});
