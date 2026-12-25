"use client";

import { useState, useTransition } from "react";
import { changePhoto } from "@/app/host/actions";
import { Photo } from "@/components/photo";
import { PhotoUpload } from "@/components/photo-upload";
import { settings } from "@/config/settings";

const { minPhotos, maxPhotos } = settings.listing;

type Props = { listingId: string; title: string; photos: { id: string }[] };

export function PhotoManager({ listingId, title, photos }: Props) {
  const [error, setError] = useState("");
  const [changing, startChange] = useTransition();

  const change = (photoId: string, kind: "remove" | "cover") =>
    startChange(async () => {
      setError("");
      const result = await changePhoto(listingId, photoId, kind);
      if (result.error) setError(result.error);
    });

  return (
    <>
      <p id="photo-hint" className="mt-3 max-w-[60ch]">
        Add {minPhotos} to {maxPhotos} photos of the space itself. The first one is the cover. Avoid signs or numbers that
        give away the exact address.
      </p>
      {photos.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <Photo id={photo.id} alt={`${title}, photo ${index + 1}`} sizes="(min-width: 40rem) 240px, 50vw" className="aspect-4/3 w-full" />
              <div className="mt-1 flex flex-wrap gap-x-4">
                {index === 0 ? (
                  <span className="inline-flex min-h-11 items-center">Cover</span>
                ) : (
                  <button type="button" className="link min-h-11" disabled={changing} onClick={() => change(photo.id, "cover")}>
                    Make cover<span className="sr-only">: photo {index + 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="link min-h-11"
                  disabled={changing}
                  onClick={() => window.confirm("Remove this photo?") && change(photo.id, "remove")}
                >
                  Remove<span className="sr-only"> photo {index + 1}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <PhotoUpload url={`/api/listings/${listingId}/photos`} max={maxPhotos} count={photos.length} describedBy="photo-hint" />
      <p role="alert" className="mt-3 font-semibold text-error">
        {error}
      </p>
    </>
  );
}
