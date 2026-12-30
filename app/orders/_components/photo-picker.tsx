"use client";

const pickerClass =
  "cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900";

// "Take photo" / "Upload photos" buttons, the upload status, and the photos
// picked so far, each removable. Used per item by the order and repair forms.
export function PhotoPicker({
  label,
  hint,
  urls,
  status,
  onFiles,
  onRemove,
}: {
  label: string;
  hint?: string;
  urls: string[];
  status?: "compressing" | "uploading";
  onFiles: (files: FileList | null) => void;
  onRemove: (photoIndex: number) => void;
}) {
  return (
    <div className="col-span-2">
      <label className="mb-1 block text-sm font-medium">{label}</label>
      {hint && <p className="mb-1.5 text-xs text-zinc-500">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        <label className={pickerClass}>
          Take photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <label className={pickerClass}>
          Upload photos
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {status === "compressing" && <p className="mt-1 text-xs text-zinc-500">Compressing…</p>}
      {status === "uploading" && <p className="mt-1 text-xs text-zinc-500">Uploading…</p>}
      {urls.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {urls.map((url, photoIndex) => (
            <div key={photoIndex} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-16 w-16 rounded-md object-cover" />
              <button
                type="button"
                onClick={() => onRemove(photoIndex)}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-xs text-white hover:bg-zinc-700"
                aria-label="Remove photo"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
