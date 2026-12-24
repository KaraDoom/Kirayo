/** The heading and width shared by every page that isn't the home page. */
export function Page({ title, intro, narrow, children }: { title: string; intro?: React.ReactNode; narrow?: boolean; children: React.ReactNode }) {
  return (
    <div className="container-page pt-10 pb-20 md:pt-14 md:pb-28">
      <div className={narrow ? "max-w-xl" : ""}>
        <h1 className="max-w-[24ch] text-page">{title}</h1>
        {intro && <div className="mt-3 max-w-[60ch] text-lead text-ink-2">{intro}</div>}
        <div className="mt-8 md:mt-10">{children}</div>
      </div>
    </div>
  );
}
