import { chat } from "@tanstack/ai";
import { openaiText } from "@tanstack/ai-openai";
import { z } from "zod";

export type CoachingIssue =
  | "heavy_braking"
  | "low_throttle"
  | "tyre_overheat"
  | "inconsistency"
  | "none";

export interface CoachingInput {
  issue: CoachingIssue;
  problemSector: number;
  bestLap: number;
  worstLap: number;
  lapDelta: number;
}

const CoachingSchema = z.object({
  lines: z.array(z.string().min(1).max(500)).min(1),
});

const fallbackMessages: Record<CoachingIssue, (i: number) => string> = {
  heavy_braking: (i: number) =>
    `You are braking too deep into the ${i} sector. Get the car slowed earlier.`,
  low_throttle: (i: number) =>
    `You are giving away exit speed in the ${i} sector. Commit to throttle earlier.`,
  tyre_overheat: (i: number) =>
    `You are overheating the fronts in the ${i} sector. Smooth the steering and throttle.`,
  inconsistency: (i: number) =>
    `Your inputs are too inconsistent in the ${i} sector. Clean up the line and repeat it.`,
  none: (i: number) => "No clear issue found.",
};

export const generateCoachingMessage = async (input: CoachingInput) => {
  const apiKey = Bun.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    console.error("OPENAI_API_KEY is not configured");
    return fallbackMessages[input.issue](input.problemSector);
  }

  try {
    const result = await chat({
      adapter: openaiText("gpt-5.2"),
      outputSchema: CoachingSchema,
      systemPrompts: [
        "You are a race engineer on the radio. Use direct, short sentences. Mention the sector. Name one main problem. Give one correction. No markdown. No emojis. No filler. Limit output by 400 characters. Example - Sector 2 is killing your lap — you're overheating the fronts and the throttle trace shows it. Smooth inputs on exit",
      ],
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            sector: input.problemSector,
            issue: input.issue,
            bestLap: input.bestLap.toFixed(3),
            worstLap: input.worstLap.toFixed(3),
            lapDelta: input.lapDelta.toFixed(3),
          }),
        },
      ],
    });

    return result.lines.join(" ");
  } catch {
    return fallbackMessages[input.issue](input.problemSector);
  }
};
