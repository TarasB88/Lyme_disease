import { queryOptions } from "@tanstack/react-query";
import { getIndicators } from "./cases.functions";

export const indicatorsQuery = queryOptions({
  queryKey: ["indicators"], queryFn: () => getIndicators(),
  staleTime: 60_000, refetchInterval: 60_000, refetchOnWindowFocus: "always",
});