import { queryOptions } from "@tanstack/react-query";
import { getTickMapData } from "./tick-map.functions";

export const tickMapQuery = queryOptions({
  queryKey: ["tick-map-data"],
  queryFn: () => getTickMapData(),
  staleTime: 5 * 60_000,
  refetchInterval: 5 * 60_000,
  refetchOnWindowFocus: "always",
});
