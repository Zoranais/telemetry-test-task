import { Hono } from "hono";

import { TelemetryFrame } from "./types/TelemetryFrame";
import telemetryStore from "./services/telemetry-service";

export function createTelemetryRoutes() {
  const hono = new Hono();

  hono.post("/ingest", async (c) => {
    const frames = await c.req.json<TelemetryFrame[]>();
    const result = telemetryStore.saveTelemetry(frames);

    return c.json(result);
  });

  hono.get("/laps", (c) => {
    const telemetry = telemetryStore.getTelemetry();

    const result = telemetry.map((lap) => {
      delete lap.frames;
      return lap;
    });

    return c.json(result);
  });

  hono.get("/analysis", async (c) => {
    const analysis = await telemetryStore.analyzeTelemetry();
    return c.json(analysis);
  });

  return hono;
}
