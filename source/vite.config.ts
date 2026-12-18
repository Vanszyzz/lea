// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    // Also emit the home page as a static document so it can be deployed with
    // Netlify Drop, without relying on a stale hand-assembled export.
    pages: [{ path: "/chloe.mrt" }, { path: "/chloe.mrt/inscription" }],
    prerender: { enabled: true },
  },
  // Compile for older browsers too (iPhone/Safari 14+), otherwise the page shows but buttons don't react.
  vite: { build: { target: ["es2020", "safari14", "chrome87", "firefox78", "edge88"] } },
});
