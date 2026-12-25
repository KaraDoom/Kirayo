"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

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

type Props = {
  /** Where each photo is sent. */
  url: string;
  max: number;
  count: number;
  describedBy?: string;
};

/** A button that adds photos one by one, then shows the page with them on it. */
export function PhotoUpload({ url, max, count, describedBy }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const room = max - count;

  async function upload(files: File[]) {
    setError("");
    const problems: string[] = [];
    if (files.length > room) problems.push(`Only the first ${room} were added. You can add up to ${max} photos.`);
    const chosen = files.slice(0, room);
    for (const [index, file] of chosen.entries()) {
      setProgress(`Adding photo ${index + 1} of ${chosen.length}…`);
      try {
        const body = await shrink(file);
        const response = await fetch(url, {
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

  return (
    <>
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
        aria-describedby={describedBy}
        disabled={!!progress || room <= 0}
        onClick={() => input.current?.click()}
      >
        {progress || (room > 0 ? "Add photos" : `All ${max} photos added`)}
      </button>
      <p role="alert" className="mt-3 font-semibold text-error">
        {error}
      </p>
    </>
  );
}
