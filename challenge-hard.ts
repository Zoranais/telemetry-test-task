import { createApp } from "./src/app";

const port = Number(Bun.env.PORT ?? 3000);
const app = createApp();

Bun.serve({
  port,
  fetch: app.fetch,
});

console.log(`Hono server running on http://localhost:${port}`);
