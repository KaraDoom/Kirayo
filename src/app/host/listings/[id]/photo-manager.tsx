"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { changePhoto } from "@/app/host/actions";
import { Photo } from "@/components/photo";
import { settings } from "@/config/settings";

const { minPhotos, maxPhotos } = settings.listing;
const MAX_EDGE = 2000;

/** Shrinks big phone photos first, so uploads are quick on mobile data. */
async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? file;
  } catch {
    return file; // The server says so if it can't read the file either.
  }
}

type Props = { listingId: string; title: string; photos: { id: string }[] };

export function PhotoManager({ listingId, title, photos }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [changing, startChange] = useTransition();
  const room = maxPhotos - photos.length;

  async function upload(files: File[]) {
    setError("");
    const problems: string[] = [];
    if (files.length > room) problems.push(`Only the first ${room} were added. A listing can have ${maxPhotos} photos.`);
    const chosen = files.slice(0, room);
    for (const [index, file] of chosen.entries()) {
      setProgress(`Adding photo ${index + 1} of ${chosen.length}…`);
      try {
        const body = await shrink(file);
        const response = await fetch(`/api/listings/${listingId}/photos`, {
          method: "POST",
          headers: { "Content-Type": body.type || "application/octet-stream" },
          body,
        });
        if (!response.ok) {
          const reply = await response.json().catch(() => null);
          problems.push(`${file.name}: ${reply?.error ?? (response.status === 413 ? "This photo is too large." : "The upload failed. Try again.")}`);
        }
      } catch {
        problems.push(`${file.name}: The upload failed. Check your connection and try again.`);
      }
    }
    setProgress("");
    setError(problems.join(" "));
    if (input.current) input.current.value = "";
    router.refresh();
  }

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
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose photos"
        onChange={(event) => upload([...(event.target.files ?? [])])}
      />
      <button
        type="button"
        className="btn mt-6"
        aria-describedby="photo-hint"
        disabled={!!progress || room <= 0}
        onClick={() => input.current?.click()}
      >
        {progress || (room > 0 ? "Add photos" : `All ${maxPhotos} photos added`)}
      </button>
      <p role="alert" className="mt-3 font-semibold text-error">
        {error}
      </p>
    </>
  );
}
