/** A step that opens to show what it does before the person confirms it. */
export function Disclosure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="mt-6">
      <summary className="btn inline-flex cursor-pointer list-none [&::-webkit-details-marker]:hidden">{label}</summary>
      <div className="mt-4 border-l-2 border-ink pl-5">{children}</div>
    </details>
  );
}
