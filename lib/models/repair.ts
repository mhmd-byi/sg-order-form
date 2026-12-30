import { Schema, model, models, type InferSchemaType, type Query } from "mongoose";
import {
  ITEM_TYPES,
  METALS,
  ORDER_STATUSES,
  CITIES,
  ARTISAN_STAGES,
  HANDLER_STAGES,
} from "../constants";
import { orderCommentSchema } from "./order";

// One piece being repaired. Photos and the voice note belong to the item.
const repairItemSchema = new Schema(
  {
    itemType: { type: String, enum: ITEM_TYPES, required: true },
    metal: { type: String, enum: METALS, required: true },
    weightGrams: { type: Number, min: 0 },
    repairDetails: { type: String, required: true, trim: true },
    photoUrls: { type: [String], default: [] },
    // Estimate photos. Only admin and staff see them: select: false leaves them out of
    // every query (artisan and handler pages, API replies) unless it asks for
    // "+items.estimateUrls".
    estimateUrls: { type: [String], default: [], select: false },
    voiceNoteUrl: { type: String },
  },
  { _id: false },
);

// A repair follows the same workflow as an order (status, handler, artisan,
// stages, comments) but with fewer fields per item.
const repairSchema = new Schema(
  {
    repairNumber: { type: Number, required: true, unique: true },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, trim: true, default: "" },
    },
    // Repairs saved before multi-item support kept one item's fields at the top
    // level (itemType, metal, …); toRepairView still reads those.
    items: {
      type: [repairItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "A repair needs at least one item.",
      },
    },
    // The customer's drawn signature, as an inline data: URL (see the order model).
    signatureUrl: { type: String },
    deliveryDate: { type: Date, required: true },
    labDetails: { type: String, trim: true, default: "" },
    // One advance amount in rupees, and when it was received.
    advancePayment: {
      amount: { type: Number, min: 0 },
      date: { type: Date },
    },
    city: { type: String, enum: CITIES, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: "Pending" },
    // When it was handed to the customer: the board shows only the latest deliveries.
    deliveredAt: { type: Date, default: null },
    // The handler takes the repair to an artisan (or elsewhere) and brings it back.
    assignedHandler: { type: Schema.Types.ObjectId, ref: "Staff", default: null },
    handlerStage: { type: String, enum: HANDLER_STAGES, default: null },
    // Optional: the handler may hand it to an artisan, who then has their own stages.
    assignedArtisan: { type: Schema.Types.ObjectId, ref: "Staff", default: null },
    artisanStage: { type: String, enum: ARTISAN_STAGES, default: null },
    comments: { type: [orderCommentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "Staff", required: true },
    // Soft delete: a deleted repair stays in the database but is hidden everywhere.
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: "Staff" },
  },
  { timestamps: true },
);

// Every find, findOne and findOneAndUpdate skips deleted repairs (null also
// matches documents that have no deletedAt field).
repairSchema.pre<Query<unknown, unknown>>(/^find/, function () {
  this.where({ deletedAt: null });
});

export type RepairDoc = InferSchemaType<typeof repairSchema>;

// Lists never show the signature (a large inline image) or comments, which grow
// per repair — see ORDER_LIST_PROJECTION.
export const REPAIR_LIST_PROJECTION = "-signatureUrl -comments";

export const RepairModel = models.Repair ?? model("Repair", repairSchema);
