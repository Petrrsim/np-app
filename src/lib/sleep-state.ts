import type { SleepQuality } from "@/types/db";

export interface SleepSelection {
  sleep: SleepQuality | null;
  nightmares: boolean;
}

/** A nightmare is a detail of poor sleep; clearing or changing the quality clears the detail. */
export function changeSleepQuality(sleep: SleepQuality | null, nightmares: unknown): SleepSelection {
  return { sleep, nightmares: sleep === 1 && nightmares === true };
}
