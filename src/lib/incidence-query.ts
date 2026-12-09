import { queryOptions } from "@tanstack/react-query";
import { getIncidenceData } from "./cases.functions";

export const incidenceQuery = queryOptions({
  queryKey: ["incidence-data"],
  queryFn: () => getIncidenceData(),
  staleTime: 60_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: "always",
});
