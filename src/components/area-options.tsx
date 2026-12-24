import { areas, cities } from "@/config/areas";

export function AreaOptions() {
  return cities.map((city) => (
    <optgroup key={city} label={city}>
      {areas
        .filter((area) => area.city === city)
        .map((area) => (
          <option key={area.slug} value={area.slug}>
            {area.name}
          </option>
        ))}
    </optgroup>
  ));
}
