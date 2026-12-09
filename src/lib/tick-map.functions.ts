import { createServerFn } from "@tanstack/react-start";
import { loadTickMapData } from "./tick-map.server";

export const getTickMapData = createServerFn({ method: "GET" }).handler(async () => loadTickMapData());
