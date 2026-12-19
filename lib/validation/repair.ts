import { z } from "zod";
import { ITEM_TYPES, METALS } from "../constants";
import { advancePaymentSchema } from "./order";

export const repairCreateSchema = z.object({
  customer: z.object({
    name: z.string().min(1, "Customer name is required"),
    phone: z.string().min(1, "Phone number is required"),
    address: z.string().optional().default(""),
  }),
  itemType: z.enum(ITEM_TYPES),
  metal: z.enum(METALS),
  weightGrams: z.coerce.number().positive("Weight must be greater than 0").optional(),
  repairDetails: z.string().trim().min(1, "Describe what needs to be repaired"),
  photoUrls: z.array(z.url()).optional().default([]),
  voiceNoteUrl: z.url().optional(),
  deliveryDate: z.coerce.date("Delivery date is required"),
  labDetails: z.string().optional().default(""),
  advancePayment: advancePaymentSchema.optional(),
});

export type RepairCreateInput = z.infer<typeof repairCreateSchema>;
