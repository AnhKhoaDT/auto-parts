export interface DecodedVehicle {
  vin: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  country: string;
  fuelType: string;
}

// SAMPLE_VINS provides quick 1-click test datasets representative of Vietnamese automotive market.
export const SAMPLE_VINS: { label: string; vin: string; desc: string }[] = [
  {
    label: "Toyota Vios 2021",
    vin: "RL4BA12E0M1234567",
    desc: "1.5L Xăng • Lắp ráp Việt Nam",
  },
  {
    label: "Honda City 2022",
    vin: "RLHGM6650N8123456",
    desc: "1.5L i-VTEC • Lắp ráp Việt Nam",
  },
  {
    label: "Ford Ranger 2023",
    vin: "MNBFF2500P8123456",
    desc: "2.0L Bi-Turbo Dầu • Nhập Thái Lan",
  },
  {
    label: "Mazda 3 2020",
    vin: "MM8BP2EA0L1234567",
    desc: "1.5L SkyActiv • Thaco Chu Lai",
  },
  {
    label: "Hyundai Tucson 2022",
    vin: "KM8JM81FPNU123456",
    desc: "2.0L MPI Xăng • TC Motor",
  },
];

// YEAR_MAP decodes ISO 3779 10th character model year.
const YEAR_MAP: Record<string, number> = {
  A: 2010, B: 2011, C: 2012, D: 2013, E: 2014, F: 2015,
  G: 2016, H: 2017, J: 2018, K: 2019, L: 2020, M: 2021,
  N: 2022, P: 2023, R: 2024, S: 2025, T: 2026,
};

// Only patterns that identify a model are listed; anything else needs a real VIN database.
const KNOWN_PATTERNS: Record<string, Omit<DecodedVehicle, "vin" | "year">> = {
  RL4BA: { make: "Toyota", model: "Vios", engine: "1.5L 2NR-FE (Xăng)", country: "Việt Nam (TMV)", fuelType: "Xăng" },
  RLHGM: { make: "Honda", model: "City", engine: "1.5L i-VTEC L15Z1", country: "Việt Nam (HVN)", fuelType: "Xăng" },
  MNBFF: { make: "Ford", model: "Ranger", engine: "2.0L Bi-Turbo EcoBlue", country: "Thái Lan", fuelType: "Dầu (Diesel)" },
  MM8BP: { make: "Mazda", model: "Mazda 3", engine: "1.5L SkyActiv-G", country: "Thái Lan / Thaco Chu Lai", fuelType: "Xăng" },
  KM8JM: { make: "Hyundai", model: "Tucson", engine: "2.0L Nu MPI", country: "Hàn Quốc / TC Motor", fuelType: "Xăng" },
};

// decodeVin returns null when the vehicle cannot be identified, never a guess.
export function decodeVin(rawVin: string): DecodedVehicle | null {
  const vin = rawVin.trim().toUpperCase();
  if (vin.length !== 17 || /[IOQ]/.test(vin)) return null;
  const known = KNOWN_PATTERNS[vin.slice(0, 5)];
  const year = YEAR_MAP[vin[9]];
  return known && year ? { vin, year, ...known } : null;
}
