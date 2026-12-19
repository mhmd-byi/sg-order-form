"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { ITEM_TYPES, METALS, type ItemType, type Metal } from "@/lib/constants";
import { repairCreateSchema } from "@/lib/validation/repair";
import type { RepairView } from "@/lib/types";
import { compressVideo, MAX_VIDEO_SIZE_BYTES } from "@/app/orders/new/compress-video";

interface RepairFormValues {
  customer: { name: string; phone: string; address: string };
  itemType: ItemType;
  metal: Metal;
  weightGrams: number | "";
  repairDetails: string;
  deliveryDate: string;
}

// Empty form for a new repair, or the saved repair's values when editing.
function toFormValues(repair?: RepairView): RepairFormValues {
  return {
    customer: repair?.customer ?? { name: "", phone: "", address: "" },
    itemType: repair?.itemType ?? "Ring",
    metal: repair?.metal ?? "Gold",
    weightGrams: repair?.weightGrams ?? "",
    repairDetails: repair?.repairDetails ?? "",
    // Date inputs want YYYY-MM-DD.
    deliveryDate: repair?.deliveryDate.slice(0, 10) ?? "",
  };
}

const MAX_PHOTO_SIZE_BYTES = 1024 * 1024; // 1MB

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";
const pickerClass =
  "cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900";

type MediaStatus = "compressing" | "uploading" | undefined;

// Creates a new repair, or edits the given one.
export function RepairForm({ repair }: { repair?: RepairView }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [defaultValues] = useState(() => toFormValues(repair));
  const [photoUrls, setPhotoUrls] = useState<string[]>(repair?.photoUrls ?? []);
  const [videoUrl, setVideoUrl] = useState<string | undefined>(repair?.videoUrl);
  const [voiceNoteUrl, setVoiceNoteUrl] = useState<string | undefined>(repair?.voiceNoteUrl);
  const [photoStatus, setPhotoStatus] = useState<MediaStatus>();
  const [videoStatus, setVideoStatus] = useState<MediaStatus>();
  const [videoProgress, setVideoProgress] = useState(0);
  const [voiceStatus, setVoiceStatus] = useState<MediaStatus>();
  // Saving while a file is still compressing or uploading would drop it.
  const isMediaBusy = !!(photoStatus || videoStatus || voiceStatus);

  const saveRepair = useMutation({
    mutationFn: async (payload: unknown) => {
      const response = await fetch(repair ? `/api/repairs/${repair.repairNumber}` : "/api/repairs", {
        method: repair ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? (repair ? "Failed to save repair" : "Failed to create repair"));
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast.success(repair ? "Repair updated" : "Repair created");
      queryClient.removeQueries({ queryKey: ["repairs"] });
      // After an edit, "back" shouldn't return to the edit form.
      router[repair ? "replace" : "push"](`/repairs/${data.repair.repairNumber}`);
      // Clears pages kept on the phone (staleTimes) so they show the saved repair.
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      const payload = {
        customer: value.customer,
        itemType: value.itemType,
        metal: value.metal,
        weightGrams: value.weightGrams === "" ? undefined : value.weightGrams,
        repairDetails: value.repairDetails,
        photoUrls,
        videoUrl,
        voiceNoteUrl,
        deliveryDate: value.deliveryDate,
      };
      const parsed = repairCreateSchema.safeParse(payload);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
        return;
      }
      await saveRepair.mutateAsync(parsed.data);
    },
  });

  async function handlePhotoFilesChange(files: FileList | null) {
    if (!files || files.length === 0) return;

    setPhotoStatus("uploading");
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        let fileToUpload = file;
        if (file.size > MAX_PHOTO_SIZE_BYTES) {
          setPhotoStatus("compressing");
          try {
            // Loaded only when a photo needs compressing.
            const { default: imageCompression } = await import("browser-image-compression");
            fileToUpload = await imageCompression(file, {
              maxSizeMB: 1,
              maxWidthOrHeight: 1920,
              useWebWorker: false,
            });
          } catch {
            toast.error("Couldn't compress photo, uploading original");
          }
          setPhotoStatus("uploading");
        }
        const blob = await upload(`repairs/photo-${Date.now()}-${fileToUpload.name}`, fileToUpload, {
          access: "public",
          handleUploadUrl: "/api/upload",
        });
        uploadedUrls.push(blob.url);
      }
      setPhotoUrls((prev) => [...prev, ...uploadedUrls]);
    } catch {
      toast.error("Upload failed");
    } finally {
      setPhotoStatus(undefined);
    }
  }

  async function handleVideoChange(file: File | undefined) {
    if (!file) return;

    let fileToUpload = file;
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      setVideoStatus("compressing");
      setVideoProgress(0);
      try {
        fileToUpload = await compressVideo(file, (progress) => setVideoProgress(Math.round(progress * 100)));
      } catch {
        // Unsupported on this device — falls through to the size check below.
      }
      if (fileToUpload.size > MAX_VIDEO_SIZE_BYTES) {
        toast.error("Video is over 50 MB and couldn't be compressed enough. Please record a shorter video.");
        setVideoStatus(undefined);
        return;
      }
    }

    setVideoStatus("uploading");
    try {
      const blob = await upload(`repairs/video-${Date.now()}-${fileToUpload.name}`, fileToUpload, {
        access: "public",
        handleUploadUrl: "/api/upload",
      });
      setVideoUrl(blob.url);
    } catch {
      toast.error("Upload failed");
    } finally {
      setVideoStatus(undefined);
    }
  }

  async function handleVoiceNoteChange(file: File | undefined) {
    if (!file) return;

    setVoiceStatus("uploading");
    try {
      const blob = await upload(`repairs/voice-${Date.now()}-${file.name}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload",
      });
      setVoiceNoteUrl(blob.url);
    } catch {
      toast.error("Upload failed");
    } finally {
      setVoiceStatus(undefined);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
      className="space-y-8"
    >
      <section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Customer</h2>
        <div className="space-y-4">
          <form.Field name="customer.name">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Name</label>
                <input
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="customer.phone">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Phone</label>
                <input
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="customer.address">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Address</label>
                <textarea
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  rows={2}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
        </div>
      </section>

      <section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Repair Details</h2>
        <div className="grid grid-cols-2 gap-4">
          <form.Field name="itemType">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Item type</label>
                <select
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value as ItemType)}
                  className={inputClass}
                >
                  {ITEM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </form.Field>
          <form.Field name="metal">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Metal</label>
                <select
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value as Metal)}
                  className={inputClass}
                >
                  {METALS.map((metal) => (
                    <option key={metal} value={metal}>
                      {metal}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </form.Field>
          <form.Field name="weightGrams">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Weight (grams)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value === "" ? "" : Number(e.target.value))}
                  onBlur={field.handleBlur}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="deliveryDate">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Delivery date</label>
                <input
                  type="date"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="repairDetails">
            {(field) => (
              <div className="col-span-2">
                <label className="mb-1 block text-sm font-medium">What needs to be repaired</label>
                <textarea
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  required
                  rows={3}
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
        </div>
      </section>

      <section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Photos, Video & Voice Note</h2>
        <div className="space-y-5">
          <div>
            <label className="mb-1 block text-sm font-medium">Photos</label>
            <div className="flex flex-wrap gap-2">
              <label className={pickerClass}>
                Take photo
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handlePhotoFilesChange(e.target.files);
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
                    handlePhotoFilesChange(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {photoStatus === "compressing" && <p className="mt-1 text-xs text-zinc-500">Compressing…</p>}
            {photoStatus === "uploading" && <p className="mt-1 text-xs text-zinc-500">Uploading…</p>}
            {photoUrls.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {photoUrls.map((url, photoIndex) => (
                  <div key={photoIndex} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-16 w-16 rounded-md object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== photoIndex))}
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

          <div>
            <label className="mb-1 block text-sm font-medium">Video</label>
            <div className="flex flex-wrap gap-2">
              <label className={pickerClass}>
                Record video
                <input
                  type="file"
                  accept="video/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleVideoChange(e.target.files?.[0])}
                />
              </label>
              <label className={pickerClass}>
                Upload video
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleVideoChange(e.target.files?.[0])}
                />
              </label>
            </div>
            {videoStatus === "compressing" && (
              <p className="mt-1 text-xs text-zinc-500">Compressing video… {videoProgress}%</p>
            )}
            {videoStatus === "uploading" && <p className="mt-1 text-xs text-zinc-500">Uploading…</p>}
            {videoUrl && !videoStatus && (
              <p className="mt-1 text-xs text-green-600">
                Video attached{" "}
                <button type="button" onClick={() => setVideoUrl(undefined)} className="text-zinc-500 underline">
                  Remove
                </button>
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Voice note</label>
            <input
              type="file"
              accept="audio/*"
              capture="user"
              onChange={(e) => handleVoiceNoteChange(e.target.files?.[0])}
              className="text-sm"
            />
            {voiceStatus === "uploading" && <p className="mt-1 text-xs text-zinc-500">Uploading…</p>}
            {voiceNoteUrl && !voiceStatus && (
              <p className="mt-1 text-xs text-green-600">
                Voice note attached{" "}
                <button type="button" onClick={() => setVoiceNoteUrl(undefined)} className="text-zinc-500 underline">
                  Remove
                </button>
              </p>
            )}
          </div>
        </div>
      </section>

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <button
            type="submit"
            disabled={isSubmitting || saveRepair.isPending || isMediaBusy}
            className="rounded-md bg-brand px-6 py-2.5 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isSubmitting || saveRepair.isPending
              ? repair
                ? "Saving…"
                : "Creating…"
              : isMediaBusy
                ? "Processing…"
                : repair
                  ? "Save changes"
                  : "Create repair order"}
          </button>
        )}
      </form.Subscribe>
    </form>
  );
}
