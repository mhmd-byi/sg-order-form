"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import {
  ITEM_TYPES,
  METALS,
  type ItemType,
  type Metal,
} from "@/lib/constants";
import { SignaturePad } from "@/app/orders/_components/signature-pad";
import { repairCreateSchema } from "@/lib/validation/repair";
import type { RepairView } from "@/lib/types";

interface ItemFormValue {
  // Only for React keys and upload status; never sent to the server.
  id: string;
  itemType: ItemType;
  metal: Metal;
  weightGrams: number | "";
  repairDetails: string;
  photoUrls: string[];
  voiceNoteUrl?: string;
}

interface RepairFormValues {
  customer: { name: string; phone: string; address: string };
  items: ItemFormValue[];
  deliveryDate: string;
  labDetails: string;
  advanceAmount: number | "";
  advanceDate: string;
}

function createEmptyItem(): ItemFormValue {
  return {
    id: crypto.randomUUID(),
    itemType: "Ring",
    metal: "Gold",
    weightGrams: "",
    repairDetails: "",
    photoUrls: [],
    voiceNoteUrl: undefined,
  };
}

// Empty form for a new repair, or the saved repair's values when editing.
function toFormValues(repair?: RepairView): RepairFormValues {
  const advance = repair?.advancePayment;
  return {
    customer: repair?.customer ?? { name: "", phone: "", address: "" },
    items: repair
      ? repair.items.map((item) => ({ ...item, id: crypto.randomUUID(), weightGrams: item.weightGrams ?? "" }))
      : [createEmptyItem()],
    // Date inputs want YYYY-MM-DD.
    deliveryDate: repair?.deliveryDate.slice(0, 10) ?? "",
    labDetails: repair?.labDetails ?? "",
    advanceAmount: advance?.amount ?? "",
    advanceDate: advance?.date.slice(0, 10) ?? "",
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
  // Built once, so the items keep the same ids across re-renders.
  const [defaultValues] = useState(() => toFormValues(repair));
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  // Per item and kind of file, keyed "<item id>:photoUrls" or "<item id>:voiceNoteUrl".
  const [mediaStatus, setMediaStatus] = useState<Record<string, MediaStatus>>({});
  // Saving while a file is still compressing or uploading would drop it.
  const isMediaBusy = Object.values(mediaStatus).some(Boolean);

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
        items: value.items.map((item) => ({
          itemType: item.itemType,
          metal: item.metal,
          weightGrams: item.weightGrams === "" ? undefined : item.weightGrams,
          repairDetails: item.repairDetails,
          photoUrls: item.photoUrls,
          voiceNoteUrl: item.voiceNoteUrl,
        })),
        signatureUrl: signatureDataUrl ?? undefined,
        deliveryDate: value.deliveryDate,
        labDetails: value.labDetails,
        // An amount without a date fails validation ("Enter the advance date"),
        // rather than the advance silently going missing.
        advancePayment:
          value.advanceAmount !== "" ? { amount: value.advanceAmount, date: value.advanceDate } : undefined,
      };
      const parsed = repairCreateSchema.safeParse(payload);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
        return;
      }
      await saveRepair.mutateAsync(parsed.data);
    },
  });

  // The item is looked up by id when an upload finishes, not captured when it
  // starts: the person may have edited, added or removed items in the meantime.
  function updateItem(itemId: string, change: (item: ItemFormValue) => ItemFormValue) {
    form.setFieldValue("items", (items) => items.map((item) => (item.id === itemId ? change(item) : item)));
  }

  function setStatus(key: string, status: MediaStatus) {
    setMediaStatus((prev) => ({ ...prev, [key]: status }));
  }

  async function handlePhotoFilesChange(itemId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    const statusKey = `${itemId}:photoUrls`;

    setStatus(statusKey, "uploading");
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        let fileToUpload = file;
        if (file.size > MAX_PHOTO_SIZE_BYTES) {
          setStatus(statusKey, "compressing");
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
          setStatus(statusKey, "uploading");
        }
        const blob = await upload(`repairs/${itemId}-photo-${Date.now()}-${fileToUpload.name}`, fileToUpload, {
          access: "public",
          handleUploadUrl: "/api/upload",
        });
        uploadedUrls.push(blob.url);
      }
      updateItem(itemId, (item) => ({ ...item, photoUrls: [...item.photoUrls, ...uploadedUrls] }));
    } catch {
      toast.error("Upload failed");
    } finally {
      setStatus(statusKey, undefined);
    }
  }

  async function handleVoiceNoteChange(itemId: string, file: File | undefined) {
    if (!file) return;
    const statusKey = `${itemId}:voiceNoteUrl`;

    setStatus(statusKey, "uploading");
    try {
      const blob = await upload(`repairs/${itemId}-voice-${Date.now()}-${file.name}`, file, {
        access: "public",
        handleUploadUrl: "/api/upload",
      });
      updateItem(itemId, (item) => ({ ...item, voiceNoteUrl: blob.url }));
    } catch {
      toast.error("Upload failed");
    } finally {
      setStatus(statusKey, undefined);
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
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Order Details</h2>
        <div className="grid grid-cols-2 gap-4">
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
          <form.Field name="labDetails">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Lab (hallmarking/assay)</label>
                <input
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="advanceAmount">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Advance amount (₹)</label>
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
          <form.Field name="advanceDate">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Advance date</label>
                <input
                  type="date"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  className={inputClass}
                />
              </div>
            )}
          </form.Field>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Items</h2>
        <form.Field name="items">
          {(itemsField) => (
            <div className="space-y-4">
              {itemsField.state.value.map((item, index) => (
                <div key={item.id} className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-medium text-zinc-500">Item {index + 1}</span>
                    {itemsField.state.value.length > 1 && (
                      <button
                        type="button"
                        onClick={() => itemsField.removeValue(index)}
                        className="text-sm text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium">Item type</label>
                      <select
                        value={item.itemType}
                        onChange={(e) =>
                          itemsField.replaceValue(index, { ...item, itemType: e.target.value as ItemType })
                        }
                        className={inputClass}
                      >
                        {ITEM_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">Metal</label>
                      <select
                        value={item.metal}
                        onChange={(e) => itemsField.replaceValue(index, { ...item, metal: e.target.value as Metal })}
                        className={inputClass}
                      >
                        {METALS.map((metal) => (
                          <option key={metal} value={metal}>
                            {metal}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">Weight (grams)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.weightGrams}
                        onChange={(e) =>
                          itemsField.replaceValue(index, {
                            ...item,
                            weightGrams: e.target.value === "" ? "" : Number(e.target.value),
                          })
                        }
                        placeholder="Optional"
                        className={inputClass}
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="mb-1 block text-sm font-medium">What needs to be repaired</label>
                      <textarea
                        value={item.repairDetails}
                        onChange={(e) => itemsField.replaceValue(index, { ...item, repairDetails: e.target.value })}
                        required
                        rows={3}
                        className={inputClass}
                      />
                    </div>

                    <div className="col-span-2">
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
                              handlePhotoFilesChange(item.id, e.target.files);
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
                              handlePhotoFilesChange(item.id, e.target.files);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                      {mediaStatus[`${item.id}:photoUrls`] === "compressing" && (
                        <p className="mt-1 text-xs text-zinc-500">Compressing…</p>
                      )}
                      {mediaStatus[`${item.id}:photoUrls`] === "uploading" && (
                        <p className="mt-1 text-xs text-zinc-500">Uploading…</p>
                      )}
                      {item.photoUrls.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {item.photoUrls.map((url, photoIndex) => (
                            <div key={photoIndex} className="relative">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={url} alt="" className="h-16 w-16 rounded-md object-cover" />
                              <button
                                type="button"
                                onClick={() =>
                                  itemsField.replaceValue(index, {
                                    ...item,
                                    photoUrls: item.photoUrls.filter((_, i) => i !== photoIndex),
                                  })
                                }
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

                    <div className="col-span-2">
                      <label className="mb-1 block text-sm font-medium">Voice note</label>
                      <input
                        type="file"
                        accept="audio/*"
                        capture="user"
                        onChange={(e) => {
                          handleVoiceNoteChange(item.id, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="text-sm"
                      />
                      {mediaStatus[`${item.id}:voiceNoteUrl`] === "uploading" && (
                        <p className="mt-1 text-xs text-zinc-500">Uploading…</p>
                      )}
                      {item.voiceNoteUrl && !mediaStatus[`${item.id}:voiceNoteUrl`] && (
                        <p className="mt-1 text-xs text-green-600">
                          Voice note attached{" "}
                          <button
                            type="button"
                            onClick={() => itemsField.replaceValue(index, { ...item, voiceNoteUrl: undefined })}
                            className="text-zinc-500 underline"
                          >
                            Remove
                          </button>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => itemsField.pushValue(createEmptyItem())}
                className="rounded-md border border-dashed border-zinc-300 px-4 py-2 text-sm text-zinc-600 hover:border-brand hover:text-brand dark:border-zinc-700"
              >
                + Add another item
              </button>
            </div>
          )}
        </form.Field>
      </section>

      <section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="mb-4 text-sm font-semibold text-zinc-500">Customer Signature</h2>
        {repair?.signatureUrl && (
          <div className="mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={repair.signatureUrl} alt="Saved signature" className="h-16 rounded-md bg-white" />
            <p className="mt-1 text-xs text-zinc-500">Saved signature. Draw below only to replace it.</p>
          </div>
        )}
        <SignaturePad onChange={setSignatureDataUrl} />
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
