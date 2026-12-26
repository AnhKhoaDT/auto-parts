export interface CarFilterMeta {
  year: string;
  make: string;
  model: string;
  engine: string;
}

const CAR_FILTER_KEY = "kv_active_car_filter";
const CAR_META_KEY = "kv_active_car_meta";

export function parseCarFilterString(carString: string): CarFilterMeta | null {
  const match = carString.trim().match(/^([^\s]+)\s+(.+?)\s+\((\d{4})\)\s*(.*)$/);
  if (!match) return null;
  return {
    make: match[1],
    model: match[2],
    year: match[3],
    engine: match[4] || "",
  };
}

// Validate stored meta against the active filter string so stale dropdown values never linger.
export function readActiveCarFilter(): { filter: string; meta: CarFilterMeta | null } {
  const filter = localStorage.getItem(CAR_FILTER_KEY) || "";
  if (!filter) return { filter: "", meta: null };

  const rawMeta = localStorage.getItem(CAR_META_KEY);
  if (rawMeta) {
    try {
      const parsed = JSON.parse(rawMeta) as Partial<CarFilterMeta>;
      const lcFilter = filter.toLowerCase();
      if (
        parsed.make &&
        parsed.model &&
        lcFilter.includes(parsed.make.toLowerCase()) &&
        lcFilter.includes(parsed.model.toLowerCase())
      ) {
        return {
          filter,
          meta: {
            year: parsed.year || "",
            make: parsed.make,
            model: parsed.model,
            engine: parsed.engine || "",
          },
        };
      }
    } catch {
      // Ignore malformed JSON and fall back to string parsing.
    }
  }

  return { filter, meta: parseCarFilterString(filter) };
}

export function saveActiveCarFilter(carString: string, meta?: Partial<CarFilterMeta>): void {
  localStorage.setItem(CAR_FILTER_KEY, carString);

  const resolvedMeta =
    meta?.make && meta?.model
      ? {
          year: meta.year || "",
          make: meta.make,
          model: meta.model,
          engine: meta.engine || "",
        }
      : parseCarFilterString(carString);

  if (resolvedMeta) {
    localStorage.setItem(CAR_META_KEY, JSON.stringify(resolvedMeta));
  } else {
    localStorage.removeItem(CAR_META_KEY);
  }

  window.dispatchEvent(new Event("kv-car-filter-changed"));
}

export function clearActiveCarFilter(): void {
  localStorage.removeItem(CAR_FILTER_KEY);
  localStorage.removeItem(CAR_META_KEY);
  window.dispatchEvent(new Event("kv-car-filter-changed"));
}

interface Fitment {
  make: string;
  model: string;
  year_from?: number;
  year_to?: number;
  engine?: string;
}

const litres = (text: string): string[] => text.match(/\d\.\d(?=\s*L)/gi) ?? [];

// fitsCar matches make and model, then year and engine size wherever both sides have them.
export function fitsCar(list: Fitment[], filter: string): boolean {
  const car = filter.toLowerCase();
  const year = Number(car.match(/\((\d{4})\)/)?.[1]) || 0;
  const carLitres = litres(car);
  return list.some((c) => {
    if (!car.includes(c.make.toLowerCase()) || !car.includes(c.model.toLowerCase())) return false;
    if (year && ((c.year_from && year < c.year_from) || (c.year_to && year > c.year_to))) return false;
    const partLitres = litres(c.engine ?? "");
    return !carLitres.length || !partLitres.length || partLitres.some((l) => carLitres.includes(l));
  });
}
