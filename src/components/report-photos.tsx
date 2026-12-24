export function ReportPhotos({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-3">
      {ids.map((id, index) => (
        <li key={id}>
          <a href={`/report-photos/${id}`} target="_blank" rel="noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/report-photos/${id}?size=small`} alt={`Report photo ${index + 1}, open full size`} className="photo h-24 w-32 object-cover" />
          </a>
        </li>
      ))}
    </ul>
  );
}
