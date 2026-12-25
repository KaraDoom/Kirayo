import { listingTypes } from "@/lib/listings/schema";
import { todayInIndia } from "@/lib/format";
import { AreaOptions } from "./area-options";

export type SearchValues = { type?: string; area?: string; date?: string; price?: string };

/** A plain GET form, so a search can be shared as a link and works without scripts. */
export function SearchForm({ values = {}, compact }: { values?: SearchValues; compact?: boolean }) {
  const types = { "": "Either", podcast: listingTypes.podcast, kitchen: listingTypes.kitchen };
  return (
    <form action="/search" className={`grid grid-cols-[3fr_2fr] gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 ${compact ? "lg:grid-cols-[auto_1fr_1fr_1fr_auto] lg:items-end" : ""}`}>
      <fieldset className={compact ? "col-span-2 sm:col-span-3 lg:col-span-1" : "col-span-2 sm:col-span-3"}>
        <legend className="mb-1.5 font-semibold">Space</legend>
        <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
          {Object.entries(types).map(([value, label]) => (
            <label key={value} className="choice">
              <input type="radio" name="type" value={value} defaultChecked={(values.type ?? "") === value} />
              <span className="leading-tight">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="col-span-2 min-w-0 sm:col-span-1">
        <span className="mb-1.5 block font-semibold">Area</span>
        <select name="area" className="input" defaultValue={values.area ?? ""}>
          <option value="">Any area</option>
          <AreaOptions />
        </select>
      </label>
      <label className="min-w-0">
        <span className="mb-1.5 block font-semibold">Date</span>
        <input type="date" name="date" min={todayInIndia()} className="input" defaultValue={values.date ?? ""} />
      </label>
      <label className="min-w-0">
        <span className="mb-1.5 block font-semibold">Price up to</span>
        <input type="text" name="price" inputMode="numeric" autoComplete="off" placeholder="₹ an hour" className="input" defaultValue={values.price ?? ""} />
      </label>
      <button type="submit" className={`btn btn-primary col-span-2 ${compact ? "sm:col-span-3 lg:col-span-1" : "sm:col-span-3"}`}>
        Find spaces
      </button>
    </form>
  );
}
