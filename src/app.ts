import { Hono } from "hono";

import { createTelemetryRoutes } from "./routes";

export function createApp() {
  const app = new Hono();

  app.route("/", createTelemetryRoutes());

  return app;
}
