import type { Vehicle } from "@/lib/api";

export interface MakeSummary {
  name: string;
  slug: string;
  models: { name: string; yearFrom: number; yearTo: number }[];
}

export function makeSlug(make: string): string {
  return make.toLowerCase().trim().replace(/\s+/g, "-");
}

// Group fitment vehicles by make, merging year ranges of the same model.
export function groupMakes(vehicles: Vehicle[]): MakeSummary[] {
  const byMake = new Map<string, Map<string, { yearFrom: number; yearTo: number }>>();
  for (const v of vehicles) {
    const models = byMake.get(v.make) ?? new Map();
    const cur = models.get(v.model);
    models.set(v.model, {
      yearFrom: cur ? Math.min(cur.yearFrom, v.year_from) : v.year_from,
      yearTo: cur ? Math.max(cur.yearTo, v.year_to) : v.year_to,
    });
    byMake.set(v.make, models);
  }
  return Array.from(byMake.entries())
    .map(([name, models]) => ({
      name,
      slug: makeSlug(name),
      models: Array.from(models.entries())
        .map(([m, y]) => ({ name: m, ...y }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
