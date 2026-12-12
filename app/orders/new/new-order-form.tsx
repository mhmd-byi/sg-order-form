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
  PURITY_SUGGESTIONS,
  LABOUR_TYPES,
  SIZE_UNITS,
  RATE_STATUSES,
  type ItemType,
  type Metal,
  type LabourType,
  type SizeUnit,
  type RateStatus,
} from "@/lib/constants";
import { orderCreateSchema } from "@/lib/validation/order";
import type { OrderView } from "@/lib/types";
import { SignaturePad } from "../_components/signature-pad";
import { compressVideo, MAX_VIDEO_SIZE_BYTES } from "./compress-video";

interface ItemFormValue {
  id: string;
  itemType: ItemType;
  metal: Metal;
  purity: string;
  weightGrams: number | "";
  size: string;
  sizeUnit: SizeUnit | "";
  designDetails: string;
  photoUrls: string[];
  videoUrl?: string;
  voiceNoteUrl?: string;
  labourType: LabourType | "None";
  labourValue: number | "";
}

interface OrderFormValues {
  customer: { name: string; phone: string; address: string };
  items: ItemFormValue[];
  deliveryDate: string;
  labDetails: string;
  rateStatus: RateStatus | "";
  rateValue: number | "";
  ratePurity: string;
  advanceCash: number | "";
  advanceUpi: number | "";
  advanceGold: number | "";
  advanceDate: string;
}

function createEmptyItem(): ItemFormValue {
  return {
    id: crypto.randomUUID(),
    itemType: "Ring",
    metal: "Gold",
    purity: "22K",
    weightGrams: "",
    size: "",
    sizeUnit: "",
    designDetails: "",
    photoUrls: [],
    videoUrl: undefined,
    voiceNoteUrl: undefined,
    labourType: "None",
    labourValue: "",
  };
}

// Empty form for a new order, or the saved order's values when editing.
function toFormValues(order?: OrderView): OrderFormValues {
  const advance = order?.advancePayment;
  return {
    customer: order?.customer ?? { name: "", phone: "", address: "" },
    items: order
      ? order.items.map((item) => ({
          ...item,
          id: crypto.randomUUID(),
          sizeUnit: item.sizeUnit ?? "",
          labourType: item.labourType ?? "None",
          labourValue: item.labourValue ?? "",
        }))
      : [createEmptyItem()],
    // Date inputs want YYYY-MM-DD.
    deliveryDate: order?.deliveryDate.slice(0, 10) ?? "",
    labDetails: order?.labDetails ?? "",
    rateStatus: order?.rateStatus ?? "Unfixed",
    rateValue: order?.rateValue ?? "",
    ratePurity: order?.ratePurity ?? "22K",
    advanceCash: advance?.cashAmount ?? "",
    advanceUpi: advance?.upiAmount ?? "",
    advanceGold: advance?.goldGrams ?? "",
    advanceDate: advance?.date.slice(0, 10) ?? "",
  };
}

const MAX_PHOTO_SIZE_BYTES = 1024 * 1024; // 1MB

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";

type MediaField = "videoUrl" | "voiceNoteUrl";

// Creates a new order, or edits the given one.
export function OrderForm({ order }: { order?: OrderView }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Built once, so the items keep the same ids across re-renders.
  const [defaultValues] = useState(() => toFormValues(order));
  const [mediaStatus,setMediaStatus] = useState<Record<string, "compressing" | "uploading" | undefined>>({});
  const [videoProgress, setVideoProgress] = useState<Record<string, number>>({});
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  // Compressing a large video can take a minute; saving meanwhile would drop it.
  const isVideoBusy = Object.entries(mediaStatus).some(([key, status]) => key.endsWith(":videoUrl") && status);

  const saveOrder = useMutation({
    mutationFn: async (payload: unknown) => {
      const response = await fetch(order ? `/api/orders/${order.orderNumber}` : "/api/orders", {
        method: order ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? (order ? "Failed to save order" : "Failed to create order"));
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast.success(order ? "Order updated" : "Order created");
      queryClient.removeQueries({ queryKey: ["orders"] });
      // After an edit, "back" shouldn't return to the edit form.
      router[order ? "replace" : "push"](`/orders/${data.order.orderNumber}`);
      // Clears pages kept on the phone (staleTimes) so they show the saved order.
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const form = useForm({
    defaultValues,
    onSubmit:async ({ value }) => {
      const payload = {
        customer: value.customer,
        items: value.items.map((item) => ({
          itemType: item.itemType,
          metal: item.metal,
          purity: item.purity,
          weightGrams: item.weightGrams,
          size: item.size,
          sizeUnit: item.sizeUnit === "" ? undefined : item.sizeUnit,
          designDetails: item.designDetails,
          photoUrls: item.photoUrls,
          videoUrl: item.videoUrl,
          voiceNoteUrl: item.voiceNoteUrl,
          labourType: item.labourType === "None" ? undefined : item.labourType,
          labourValue: item.labourType === "None" ? undefined : item.labourValue,
        })),
        deliveryDate: value.deliveryDate,
        labDetails: value.labDetails,
        // Gold rate only applies when the order actually includes a gold
        // item — otherwise there's nothing to lock a rate against.
        ...(value.items.some((item) => item.metal === "Gold")
          ? {
              rateStatus: value.rateStatus === "" ? undefined : value.rateStatus,
              rateValue: value.rateValue,
              ratePurity: value.ratePurity,
            }
          : {}),
        advancePayment:
          (value.advanceCash !== "" || value.advanceUpi !== "" || value.advanceGold !== "") && value.advanceDate
            ? {
                cashAmount: value.advanceCash === "" ? undefined : value.advanceCash,
                upiAmount: value.advanceUpi === "" ? undefined : value.advanceUpi,
                goldGrams: value.advanceGold === "" ? undefined : value.advanceGold,
                date: value.advanceDate,
              }
            : undefined,
        signatureUrl: signatureDataUrl ?? undefined,
      };
      const parsed = orderCreateSchema.safeParse(payload);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
        return;
      }
      await saveOrder.mutateAsync(parsed.data);
    },
  });

  async function handleMediaChange(
    item: ItemFormValue,
    field: MediaField,
    file: File | undefined,
    onChange: (next: ItemFormValue) => void,
  ) {
    if (!file) return;
    const statusKey = `${item.id}:${field}`;

    let fileToUpload = file;
    if (field === "videoUrl" && file.size > MAX_VIDEO_SIZE_BYTES) {
      setMediaStatus((prev) => ({ ...prev, [statusKey]: "compressing" }));
      setVideoProgress((prev) => ({ ...prev, [statusKey]: 0 }));
      try {
        fileToUpload = await compressVideo(file, (progress) => {
          const percent = Math.round(progress * 100);
          setVideoProgress((prev) => (prev[statusKey] === percent ? prev : { ...prev, [statusKey]: percent }));
        });
      } catch {
        // Unsupported on this device — falls through to the size check below.
      }
      if (fileToUpload.size > MAX_VIDEO_SIZE_BYTES) {
        toast.error("Video is over 50 MB and couldn't be compressed enough. Please record a shorter video.");
        setMediaStatus((prev) => ({ ...prev, [statusKey]: undefined }));
        return;
      }
    }

    setMediaStatus((prev) => ({ ...prev, [statusKey]: "uploading" }));
    try {
      const blob = await upload(`orders/${item.id}-${field}-${fileToUpload.name}`, fileToUpload, {
        access: "public",
        handleUploadUrl: "/api/upload",
      });
      onChange({ ...item, [field]: blob.url });
    } catch {
      toast.error("Upload failed");
    } finally {
      setMediaStatus((prev) => ({ ...prev, [statusKey]: undefined }));
    }
  }

  async function handlePhotoFilesChange(
    item: ItemFormValue,
    files: FileList | null,
    onChange: (next: ItemFormValue) => void,
  ) {
    if (!files || files.length === 0) return;
    const statusKey = `${item.id}:photoUrl`;

    setMediaStatus((prev) => ({ ...prev, [statusKey]: "uploading" }));
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        let fileToUpload = file;
        if (file.size > MAX_PHOTO_SIZE_BYTES) {
          setMediaStatus((prev) => ({ ...prev, [statusKey]: "compressing" }));
          try {
            // Loaded only when a photo needs compressing, so the New Order page
            // itself downloads ~20 KB less.
            const { default: imageCompression } = await import("browser-image-compression");
            fileToUpload = await imageCompression(file, {
              maxSizeMB: 1,
              maxWidthOrHeight: 1920,
              useWebWorker: false,
            });
          } catch {
            toast.error("Couldn't compress photo, uploading original");
          }
          setMediaStatus((prev) => ({ ...prev, [statusKey]: "uploading" }));
        }
        const blob = await upload(`orders/${item.id}-photo-${Date.now()}-${fileToUpload.name}`, fileToUpload, {
          access: "public",
          handleUploadUrl: "/api/upload",
        });
        uploadedUrls.push(blob.url);
      }
      onChange({ ...item, photoUrls: [...item.photoUrls, ...uploadedUrls] });
    } catch {
      toast.error("Upload failed");
    } finally {
      setMediaStatus((prev) => ({ ...prev, [statusKey]: undefined }));
    }
  }

  function removePhoto(item: ItemFormValue, photoIndex: number, onChange: (next: ItemFormValue) => void) {
    onChange({ ...item, photoUrls: item.photoUrls.filter((_, i) => i !== photoIndex) });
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
                  required
                  rows={2}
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
          <form.Subscribe selector={(state) => state.values.items.some((item) => item.metal === "Gold")}>
            {(hasGoldItem) =>
              hasGoldItem && (
                <>
                  <form.Field name="rateStatus">
                    {(field) => (
                      <div>
                        <label className="mb-1 block text-sm font-medium">Gold rate (with GST)</label>
                        <select
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value as RateStatus)}
                          className={inputClass}
                        >
                          {RATE_STATUSES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </form.Field>
                  <form.Subscribe selector={(state) => state.values.rateStatus}>
                    {(rateStatus) =>
                      rateStatus !== "" && (
                        <>
                          <form.Field name="rateValue">
                            {(field) => (
                              <div>
                                <label className="mb-1 block text-sm font-medium">Rate (₹ per gram)</label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={field.state.value}
                                  onChange={(e) =>
                                    field.handleChange(e.target.value === "" ? "" : Number(e.target.value))
                                  }
                                  onBlur={field.handleBlur}
                                  required
                                  className={inputClass}
                                />
                              </div>
                            )}
                          </form.Field>
                          <form.Field name="ratePurity">
                            {(field) => (
                              <div>
                                <label className="mb-1 block text-sm font-medium">Rate purity</label>
                                <select
                                  value={field.state.value}
                                  onChange={(e) => field.handleChange(e.target.value)}
                                  className={inputClass}
                                >
                                  {PURITY_SUGGESTIONS.Gold.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </form.Field>
                        </>
                      )
                    }
                  </form.Subscribe>
                </>
              )
            }
          </form.Subscribe>
          <form.Field name="advanceCash">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Advance cash (₹)</label>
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
          <form.Field name="advanceUpi">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Advance UPI (₹)</label>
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
          <form.Field name="advanceGold">
            {(field) => (
              <div>
                <label className="mb-1 block text-sm font-medium">Advance gold (grams)</label>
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
                        onChange={(e) =>
                          itemsField.replaceValue(index, {
                            ...item,
                            metal: e.target.value as Metal,
                            purity: PURITY_SUGGESTIONS[e.target.value as Metal][0],
                          })
                        }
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
                      <label className="mb-1 block text-sm font-medium">Purity</label>
                      <select
                        value={PURITY_SUGGESTIONS[item.metal].includes(item.purity) ? item.purity : "Other"}
                        onChange={(e) =>
                          itemsField.replaceValue(index, {
                            ...item,
                            purity: e.target.value === "Other" ? "" : e.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        {PURITY_SUGGESTIONS[item.metal].map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                        <option value="Other">Other</option>
                      </select>
                      {!PURITY_SUGGESTIONS[item.metal].includes(item.purity) && (
                        <input
                          value={item.purity}
                          onChange={(e) => itemsField.replaceValue(index, { ...item, purity: e.target.value })}
                          placeholder="Enter purity"
                          required
                          className={`${inputClass} mt-2`}
                        />
                      )}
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
                        required
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">Size</label>
                      <div className="flex gap-2">
                        <input
                          value={item.size}
                          onChange={(e) => itemsField.replaceValue(index, { ...item, size: e.target.value })}
                          placeholder="If applicable"
                          className={inputClass}
                        />
                        <select
                          value={item.sizeUnit}
                          onChange={(e) =>
                            itemsField.replaceValue(index, { ...item, sizeUnit: e.target.value as SizeUnit | "" })
                          }
                          className={inputClass}
                        >
                          <option value="">Unit</option>
                          {SIZE_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="col-span-2">
                      <label className="mb-1 block text-sm font-medium">Labour</label>
                      <div className="flex gap-2">
                        <select
                          value={item.labourType}
                          onChange={(e) => {
                            const labourType = e.target.value as LabourType | "None";
                            itemsField.replaceValue(index, {
                              ...item,
                              labourType,
                              labourValue: labourType === "None" ? "" : item.labourValue,
                            });
                          }}
                          className={inputClass}
                        >
                          <option value="None">None</option>
                          {LABOUR_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        {item.labourType !== "None" && (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.labourValue}
                            onChange={(e) =>
                              itemsField.replaceValue(index, {
                                ...item,
                                labourValue: e.target.value === "" ? "" : Number(e.target.value),
                              })
                            }
                            placeholder={item.labourType === "Percentage" ? "%" : "₹"}
                            required
                            className={inputClass}
                          />
                        )}
                      </div>
                    </div>

                    <div className="col-span-2">
                      <label className="mb-1 block text-sm font-medium">Design details</label>
                      <textarea
                        value={item.designDetails}
                        onChange={(e) => itemsField.replaceValue(index, { ...item, designDetails: e.target.value })}
                        rows={2}
                        className={inputClass}
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="mb-1 block text-sm font-medium">Design reference photos</label>
                      <div className="flex flex-wrap gap-2">
                        <label className="cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                          Take photo
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              handlePhotoFilesChange(item, e.target.files, (next) =>
                                itemsField.replaceValue(index, next),
                              );
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <label className="cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                          Upload photos
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              handlePhotoFilesChange(item, e.target.files, (next) =>
                                itemsField.replaceValue(index, next),
                              );
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                      {mediaStatus[`${item.id}:photoUrl`] === "compressing" && (
                        <p className="mt-1 text-xs text-zinc-500">Compressing…</p>
                      )}
                      {mediaStatus[`${item.id}:photoUrl`] === "uploading" && (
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
                                onClick={() => removePhoto(item, photoIndex, (next) => itemsField.replaceValue(index, next))}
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
                      <label className="mb-1 block text-sm font-medium">Design reference video</label>
                      <div className="flex flex-wrap gap-2">
                        <label className="cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                          Record video
                          <input
                            type="file"
                            accept="video/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) =>
                              handleMediaChange(item, "videoUrl", e.target.files?.[0], (next) =>
                                itemsField.replaceValue(index, next),
                              )
                            }
                          />
                        </label>
                        <label className="cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                          Upload video
                          <input
                            type="file"
                            accept="video/*"
                            className="hidden"
                            onChange={(e) =>
                              handleMediaChange(item, "videoUrl", e.target.files?.[0], (next) =>
                                itemsField.replaceValue(index, next),
                              )
                            }
                          />
                        </label>
                      </div>
                      {mediaStatus[`${item.id}:videoUrl`] === "compressing" && (
                        <p className="mt-1 text-xs text-zinc-500">
                          Compressing video… {videoProgress[`${item.id}:videoUrl`] ?? 0}%
                        </p>
                      )}
                      {mediaStatus[`${item.id}:videoUrl`] === "uploading" && (
                        <p className="mt-1 text-xs text-zinc-500">Uploading…</p>
                      )}
                      {item.videoUrl && !mediaStatus[`${item.id}:videoUrl`] && (
                        <p className="mt-1 text-xs text-green-600">Video attached</p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">Voice note</label>
                      <input
                        type="file"
                        accept="audio/*"
                        capture="user"
                        onChange={(e) =>
                          handleMediaChange(item, "voiceNoteUrl", e.target.files?.[0], (next) =>
                            itemsField.replaceValue(index, next),
                          )
                        }
                        className="text-sm"
                      />
                      {mediaStatus[`${item.id}:voiceNoteUrl`] === "uploading" && (
                        <p className="mt-1 text-xs text-zinc-500">Uploading…</p>
                      )}
                      {item.voiceNoteUrl && !mediaStatus[`${item.id}:voiceNoteUrl`] && (
                        <p className="mt-1 text-xs text-green-600">Voice note attached</p>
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
        {order?.signatureUrl && (
          <div className="mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={order.signatureUrl} alt="Saved signature" className="h-16 rounded-md bg-white" />
            <p className="mt-1 text-xs text-zinc-500">Saved signature. Draw below only to replace it.</p>
          </div>
        )}
        <SignaturePad onChange={setSignatureDataUrl} />
      </section>

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <button
            type="submit"
            disabled={isSubmitting || saveOrder.isPending || isVideoBusy}
            className="rounded-md bg-brand px-6 py-2.5 text-sm font-medium text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isSubmitting || saveOrder.isPending
              ? order
                ? "Saving…"
                : "Creating…"
              : isVideoBusy
                ? "Processing video…"
                : order
                  ? "Save changes"
                  : "Create order"}
          </button>
        )}
      </form.Subscribe>
    </form>
  );
}
