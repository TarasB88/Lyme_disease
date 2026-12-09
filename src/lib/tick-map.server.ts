import { loadBiotopeRecords } from "./ticks.server";
import type { TickMapData } from "./tick-map";

export async function loadTickMapData(): Promise<TickMapData> {
  try {
    return {
      biotopes: await loadBiotopeRecords(),
      biotopesUnavailable: false,
    };
  } catch {
    return {
      biotopes: [],
      biotopesUnavailable: true,
    };
  }
}
