import { z } from "zod";
export const point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export const mode = z.enum(["walk", "run", "cycle"]);
const common = {
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  mode,
  km: z.number().positive().max(5000),
  minutes: z.number().positive().max(30000),
  date: z.iso.datetime(),
};
export const journal = z.object({
  name: z.string().trim().max(40),
  weight: z.number().min(20).max(400),
  routes: z
    .array(
      z.object({
        ...common,
        climb: z.number().nonnegative(),
        manual: z.boolean(),
        points: z.array(point).min(2).max(20000),
      }),
    )
    .max(100),
  logs: z.array(z.object({ ...common, gps: z.boolean() })).max(1000),
});
export type Journal = z.infer<typeof journal>;
export type Saved = Journal["routes"][number];
export const empty: Journal = { name: "", weight: 70, routes: [], logs: [] };
export function kmBetween(a: z.infer<typeof point>, b: z.infer<typeof point>) {
  const r = Math.PI / 180;
  const v =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(b.lat * r) *
      Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, v)));
}
