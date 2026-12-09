import { queryOptions } from "@tanstack/react-query";
import { getTickData } from "./cases.functions";

export const tickDataQuery = queryOptions({
  queryKey: ["tick-data"],
  queryFn: () => getTickData(),
  staleTime: 60_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: "always",
});
