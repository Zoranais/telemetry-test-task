import { Hono } from "hono";
import { z } from "zod";

import { TelemetryFrame } from "./types/TelemetryFrame";
import telemetryStore from "./services/telemetry-service";

const telemetryFrameSchema = z.object({
  ts: z.number(),
  lap: z.number().int(),
  pos: z.number(),
  spd: z.number(),
  thr: z.number(),
  brk: z.number(),
  str: z.number(),
  gear: z.number().int(),
  rpm: z.number(),
  tyres: z.object({
    fl: z.number(),
    fr: z.number(),
    rl: z.number(),
    rr: z.number(),
  }),
});

const telemetryPayloadSchema = z.array(telemetryFrameSchema);

export function createTelemetryRoutes() {
  const hono = new Hono();

  hono.post("/ingest", async (c) => {
    const payload = await c.req.json().catch(() => undefined);
    const parsed = telemetryPayloadSchema.safeParse(payload);

    if (!parsed.success) {
      return c.json(
        {
          error: "Invalid telemetry payload",
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
      );
    }

    const frames = parsed.data as TelemetryFrame[];
    const result = telemetryStore.saveTelemetry(frames);

    return c.json(result);
  });

  hono.get("/laps", (c) => {
    const telemetry = telemetryStore.getTelemetry();

    const result = telemetry.map(({ frames, ...lap }) => lap);

    return c.json(result);
  });

  hono.get("/analysis", async (c) => {
    const analysis = await telemetryStore.analyzeTelemetry();
    return c.json(analysis);
  });

  return hono;
}
