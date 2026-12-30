import { z } from "zod";
import { ITEM_TYPES, METALS, HANDLER_STAGES } from "../constants";

const repairAdvanceSchema = z.object({
  amount: z.coerce.number().positive("Advance amount must be greater than 0"),
  date: z.coerce.date("Enter the advance date"),
});

const repairItemSchema = z.object({
  itemType: z.enum(ITEM_TYPES),
  metal: z.enum(METALS),
  weightGrams: z.coerce.number().positive("Weight must be greater than 0").optional(),
  repairDetails: z.string().trim().min(1, "Describe what needs to be repaired"),
  photoUrls: z.array(z.url()).optional().default([]),
  estimateUrls: z.array(z.url()).optional().default([]),
  voiceNoteUrl: z.url().optional(),
});

export const repairCreateSchema = z.object({
  customer: z.object({
    name: z.string().min(1, "Customer name is required"),
    phone: z.string().min(1, "Phone number is required"),
    address: z.string().optional().default(""),
  }),
  items: z.array(repairItemSchema).min(1, "Add at least one item"),
  deliveryDate: z.coerce.date("Delivery date is required"),
  labDetails: z.string().optional().default(""),
  advancePayment: repairAdvanceSchema.optional(),
  // A data: URL (inline PNG from the signature pad), not an http(s) URL.
  signatureUrl: z.string().min(1).optional(),
});

export type RepairCreateInput = z.infer<typeof repairCreateSchema>;

export const repairAssignHandlerSchema = z.object({
  assignedHandler: z.string().min(1, "Select a handler"),
});

export const repairHandlerStageSchema = z.object({
  handlerStage: z.enum(HANDLER_STAGES),
});

// "Accepted" happens automatically when the repair is handed to the artisan.
export const repairArtisanStageSchema = z.object({
  artisanStage: z.enum(["Started", "Completed"]),
});
