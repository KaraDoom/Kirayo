export const cities = ["Gurugram", "South Delhi"] as const;
export type City = (typeof cities)[number];

const names: Record<City, readonly string[]> = {
  Gurugram: [
    "Cyber City",
    "DLF Phase 1",
    "DLF Phase 2",
    "DLF Phase 3",
    "DLF Phase 4",
    "DLF Phase 5",
    "Golf Course Extension Road",
    "Golf Course Road",
    "MG Road",
    "Palam Vihar",
    "Sector 14",
    "Sector 29",
    "Sohna Road",
    "South City",
    "Sushant Lok",
    "Udyog Vihar",
  ],
  "South Delhi": [
    "Chhatarpur",
    "Defence Colony",
    "Green Park",
    "Greater Kailash",
    "Hauz Khas",
    "Kalkaji",
    "Lajpat Nagar",
    "Malviya Nagar",
    "Mehrauli",
    "Nehru Place",
    "Okhla",
    "Saket",
    "Vasant Kunj",
    "Vasant Vihar",
  ],
};

export type Area = { slug: string; name: string; city: City };

export const areas: Area[] = cities.flatMap((city) =>
  names[city].map((name) => ({ slug: name.toLowerCase().replaceAll(" ", "-"), name, city })),
);

const bySlug = new Map(areas.map((area) => [area.slug, area]));

export const isArea = (slug: string) => bySlug.has(slug);

export function areaLabel(slug: string): string {
  const area = bySlug.get(slug);
  return area ? `${area.name}, ${area.city}` : slug;
}
