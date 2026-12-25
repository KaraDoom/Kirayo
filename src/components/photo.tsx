type Props = { id: string; alt: string; sizes: string; className?: string; eager?: boolean };

/** Listing photos are already resized, so they skip the Next.js image service. */
export function Photo({ id, alt, sizes, className = "", eager }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/photos/${id}?size=large`}
      srcSet={`/photos/${id}?size=small 640w, /photos/${id}?size=large 1600w`}
      sizes={sizes}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={`photo object-cover ${className}`}
    />
  );
}
