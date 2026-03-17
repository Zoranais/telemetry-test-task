import { TelemetryFrame } from "../types/TelemetryFrame";
import { generateCoachingMessage } from "./coaching-service";
import { getStandardDeviation } from "../utils/stdDev";

interface Lap {
  lapNumber: number;
  lapTime: number;
  sectors: { sector: number; time: number }[];
  avgSpeed: number;
  maxSpeed: number;
  frames?: TelemetryFrame[];
}

const sectorCount = 3;

let telemetryStore = [] as Lap[];

const getLaps = (frames: TelemetryFrame[]) => {
  let result = [] as Lap[];
  for (let i = 0; frames.some((frame) => frame.lap >= i); i++) {
    const lap = {
      lapNumber: i,
      frames: frames.filter((frame) => frame.lap === i),
    } as Lap;

    // skip unfinished laps
    if (
      lap.frames &&
      lap.frames[0]?.pos < 0.01 &&
      lap.frames[lap.frames.length - 1]?.pos > 0.99
    ) {
      lap.lapTime = lap.frames[lap.frames.length - 1].ts - lap.frames[0].ts;
      lap.avgSpeed =
        lap.frames.reduce((sum, frame) => sum + frame.spd, 0) /
        lap.frames.length;
      lap.maxSpeed = Math.max(...lap.frames.map((f) => f.spd));

      const sectorBoundaries = Array.from(
        { length: sectorCount },
        (_, index) => (index + 1) / sectorCount,
      );
      const sectorCompletionTimes = sectorBoundaries.map((boundary) => {
        for (
          let frameIndex = 1;
          lap.frames && frameIndex < lap.frames.length;
          frameIndex++
        ) {
          const previousFrame = lap.frames[frameIndex - 1];
          const currentFrame = lap.frames[frameIndex];

          if (previousFrame.pos <= boundary && currentFrame.pos >= boundary) {
            const positionDelta = currentFrame.pos - previousFrame.pos;

            if (positionDelta === 0) {
              return currentFrame.ts;
            }

            const progressToBoundary =
              (boundary - previousFrame.pos) / positionDelta;

            return (
              previousFrame.ts +
              (currentFrame.ts - previousFrame.ts) * progressToBoundary
            );
          }
        }

        return lap.frames?.[lap.frames.length - 1].ts ?? 0;
      });

      lap.sectors = sectorCompletionTimes.map((completionTime, index) => {
        const previousCompletionTime =
          index === 0 ? lap.frames?.[0].ts : sectorCompletionTimes[index - 1];

        return {
          sector: index + 1,
          time: completionTime - (previousCompletionTime ?? 0),
        };
      });

      result.push(lap);
    }
  }

  return result;
};

const saveTelemetry = (frames: TelemetryFrame[]) => {
  // remove stationary frames
  const filteredFrames = frames.filter(
    (frame, i) =>
      frame.spd > 5 && (i === 0 || frame.pos !== frames[i - 1]?.pos),
  );

  telemetryStore = getLaps(filteredFrames);

  const totalFrames = telemetryStore.reduce(
    (count, lap) => (count += lap.frames?.length ?? 0),
    0,
  );
  const totalLaps = telemetryStore.length;

  return { laps: totalLaps, frames: totalFrames };
};

const getTelemetry = () => {
  return telemetryStore.map((lap) => ({
    ...lap,
    sectors: lap.sectors.map((sector) => ({ ...sector })),
    frames: lap.frames?.map((frame) => ({
      ...frame,
      tyres: { ...frame.tyres },
    })),
  }));
};

const analyzeTelemetry = async () => {
  if (telemetryStore.length === 0) {
    return {
      bestLap: 0,
      worstLap: 0,
      problemSector: 0,
      issue: "none",
      coachingMessage: "No telemetry data available",
    };
  }

  const sorted = telemetryStore.toSorted((a, b) => a.lapTime - b.lapTime);

  const bestLap = sorted[0];
  const worstLap = sorted[sorted.length - 1];
  const problemSector = worstLap.sectors.reduce(
    (worst, sector) =>
      sector.time > worst.time
        ? { sector: sector.sector, time: sector.time }
        : worst,
    { sector: 0, time: 0 },
  );
  const sectorStart = (problemSector.sector - 1) / sectorCount;
  const sectorEnd = problemSector.sector / sectorCount;

  const problemFrames =
    worstLap.frames?.filter(
      (frame) => frame.pos >= sectorStart && frame.pos <= sectorEnd,
    ) ?? [];

  const averageThrottle =
    problemFrames?.reduce((sum, frame) => sum + frame.thr, 0) /
    problemFrames?.length;

  const analysis = {
    heavy_braking:
      problemFrames?.some((f) => f.brk > 0.8 && f.spd > 200) ?? false,
    low_throttle: averageThrottle < 0.6,
    tyre_overheat: problemFrames.some((f) =>
      Object.values(f.tyres).some((temp) => temp > 110),
    ),
    inconsistency: getStandardDeviation(problemFrames.map((f) => f.spd)) > 40,
  };

  console.log(analysis, problemFrames);

  const issue =
    Object.keys(analysis).filter(
      (key) => !!analysis[key as keyof typeof analysis],
    )[0] || "none";
  const coachingMessage = await generateCoachingMessage({
    issue: issue as
      | "heavy_braking"
      | "low_throttle"
      | "tyre_overheat"
      | "inconsistency"
      | "none",
    problemSector: problemSector.sector,
    bestLap: bestLap.lapTime,
    worstLap: worstLap.lapTime,
    lapDelta: worstLap.lapTime - bestLap.lapTime,
  });

  return {
    bestLap: bestLap.lapTime,
    worstLap: worstLap.lapTime,
    problemSector: problemSector.sector,
    issue,
    coachingMessage,
  };
};

export default {
  saveTelemetry,
  getTelemetry,
  analyzeTelemetry,
};
