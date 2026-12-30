import { Schema, model, models, type InferSchemaType, type Query } from "mongoose";
import {
  ITEM_TYPES,
  METALS,
  ORDER_STATUSES,
  LABOUR_TYPES,
  SIZE_UNITS,
  RATE_STATUSES,
  CITIES,
  ARTISAN_STAGES,
  DISPATCH_METHODS,
  STAFF_ROLES,
} from "../constants";

const orderItemSchema = new Schema(
  {
    itemType: { type: String, enum: ITEM_TYPES, required: true },
    metal: { type: String, enum: METALS, required: true },
    purity: { type: String, required: true, trim: true },
    weightGrams: { type: Number, required: true, min: 0 },
    size: { type: String, trim: true, default: "" },
    sizeUnit: { type: String, enum: SIZE_UNITS },
    designDetails: { type: String, trim: true, default: "" },
    // `photoUrl` (singular) is kept, unused by new writes, so older orders
    // created before multi-photo support still have a photo to show.
    photoUrl: { type: String },
    photoUrls: { type: [String], default: [] },
    // Estimate photos. Only admin and staff see them: select: false leaves them out of
    // every query (artisan and handler pages, API replies) unless it asks for
    // "+items.estimateUrls".
    estimateUrls: { type: [String], default: [], select: false },
    videoUrl: { type: String },
    voiceNoteUrl: { type: String },
    labourType: { type: String, enum: LABOUR_TYPES },
    labourValue: { type: Number, min: 0 },
  },
  { _id: false },
);

export const orderCommentSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "Staff", required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, enum: STAFF_ROLES, required: true },
    text: { type: String, trim: true },
    voiceNoteUrl: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: { type: Number, required: true, unique: true },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "An order needs at least one item.",
      },
    },
    deliveryDate: { type: Date, required: true },
    labDetails: { type: String, trim: true, default: "" },
    // Only set when the order includes a gold item — see orderCreateSchema.
    rateStatus: { type: String, enum: RATE_STATUSES },
    rateValue: { type: Number, min: 0 },
    ratePurity: { type: String, trim: true },
    city: { type: String, enum: CITIES, required: true },
    signatureUrl: { type: String },
    advancePayment: {
      cashAmount: { type: Number, min: 0 },
      upiAmount: { type: Number, min: 0 },
      goldGrams: { type: Number, min: 0 },
      date: { type: Date },
    },
    status: { type: String, enum: ORDER_STATUSES, default: "Pending" },
    // When it was handed to the customer: the board shows only the latest deliveries.
    deliveredAt: { type: Date, default: null },
    assignedArtisan: { type: Schema.Types.ObjectId, ref: "Staff", default: null },
    artisanStage: { type: String, enum: ARTISAN_STAGES, default: null },
    dispatchMethod: { type: String, enum: DISPATCH_METHODS },
    dispatchedByName: { type: String, trim: true },
    comments: { type: [orderCommentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "Staff", required: true },
    // Soft delete: a deleted order stays in the database but is hidden everywhere.
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: "Staff" },
  },
  { timestamps: true },
);

// Every find, findOne and findOneAndUpdate skips deleted orders, so no screen or
// API can show or change one by accident. (null also matches older orders that
// have no deletedAt field.)
orderSchema.pre<Query<unknown, unknown>>(/^find/, function () {
  this.where({ deletedAt: null });
});

export type OrderDoc = InferSchemaType<typeof orderSchema>;

// Order lists never display the signature (a large inline image) or comments,
// and both grow per order — leaving them out keeps the list light on mobile data.
export const ORDER_LIST_PROJECTION = "-signatureUrl -comments";

export const OrderModel = models.Order ?? model("Order", orderSchema);
