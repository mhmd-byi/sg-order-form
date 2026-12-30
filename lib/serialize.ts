import type {
  ItemType,
  Metal,
  OrderStatus,
  LabourType,
  SizeUnit,
  RateStatus,
  City,
  ArtisanStage,
  DispatchMethod,
  HandlerStage,
  StaffRole,
} from "./constants";
import type { AdvancePaymentView, OrderView, RepairItemView, RepairView } from "./types";

interface OrderDocLike {
  orderNumber: number;
  customer: { name: string; phone: string; address: string };
  items: Array<{
    itemType: ItemType;
    metal: Metal;
    purity: string;
    weightGrams: number;
    size?: string | null;
    sizeUnit?: SizeUnit | null;
    designDetails?: string | null;
    photoUrl?: string | null;
    photoUrls?: string[] | null;
    estimateUrls?: string[] | null;
    videoUrl?: string | null;
    voiceNoteUrl?: string | null;
    labourType?: LabourType | null;
    labourValue?: number | null;
  }>;
  status?: OrderStatus | null;
  createdAt: Date | string;
  updatedAt?: Date | string;
  deliveredAt?: Date | string | null;
  deliveryDate: Date | string;
  labDetails?: string | null;
  rateStatus?: RateStatus | null;
  rateValue?: number | null;
  ratePurity?: string | null;
  city: City;
  advancePayment?: {
    cashAmount?: number | null;
    upiAmount?: number | null;
    goldGrams?: number | null;
    date?: Date | string | null;
  } | null;
  assignedArtisan?: { toString(): string } | null;
  artisanStage?: ArtisanStage | null;
  dispatchMethod?: DispatchMethod | null;
  dispatchedByName?: string | null;
  signatureUrl?: string | null;
  comments?: Array<{
    authorName: string;
    authorRole: StaffRole;
    text?: string | null;
    voiceNoteUrl?: string | null;
    createdAt: Date | string;
  }> | null;
}

// Delivered before deliveredAt was recorded? Fall back to the last update.
function deliveredAtOf(doc: {
  status?: OrderStatus | null;
  createdAt: Date | string;
  updatedAt?: Date | string;
  deliveredAt?: Date | string | null;
}): string | undefined {
  if (doc.status !== "Delivered") return undefined;
  return new Date(doc.deliveredAt ?? doc.updatedAt ?? doc.createdAt).toISOString();
}

function toAdvancePaymentView(advance: OrderDocLike["advancePayment"]): AdvancePaymentView | undefined {
  return advance?.date != null && (advance.cashAmount != null || advance.upiAmount != null || advance.goldGrams != null)
    ? {
        cashAmount: advance.cashAmount ?? undefined,
        upiAmount: advance.upiAmount ?? undefined,
        goldGrams: advance.goldGrams ?? undefined,
        date: new Date(advance.date).toISOString(),
      }
    : undefined;
}

export function toOrderView(doc: OrderDocLike): OrderView {
  return {
    orderNumber: doc.orderNumber,
    customer: {
      name: doc.customer.name,
      phone: doc.customer.phone,
      address: doc.customer.address,
    },
    items: doc.items.map((item) => ({
      itemType: item.itemType,
      metal: item.metal,
      purity: item.purity,
      weightGrams: item.weightGrams,
      size: item.size ?? "",
      sizeUnit: item.sizeUnit ?? undefined,
      designDetails: item.designDetails ?? "",
      photoUrls: item.photoUrls && item.photoUrls.length > 0 ? item.photoUrls : item.photoUrl ? [item.photoUrl] : [],
      estimateUrls: item.estimateUrls ?? [],
      videoUrl: item.videoUrl ?? undefined,
      voiceNoteUrl: item.voiceNoteUrl ?? undefined,
      labourType: item.labourType ?? undefined,
      labourValue: item.labourValue ?? undefined,
    })),
    status: doc.status ?? "Pending",
    createdAt: new Date(doc.createdAt).toISOString(),
    deliveredAt: deliveredAtOf(doc),
    deliveryDate: new Date(doc.deliveryDate).toISOString(),
    labDetails: doc.labDetails ?? "",
    rateStatus: doc.rateStatus ?? undefined,
    rateValue: doc.rateValue ?? undefined,
    ratePurity: doc.ratePurity ?? undefined,
    city: doc.city,
    advancePayment: toAdvancePaymentView(doc.advancePayment),
    assignedArtisan: doc.assignedArtisan ? doc.assignedArtisan.toString() : undefined,
    artisanStage: doc.artisanStage ?? undefined,
    dispatchMethod: doc.dispatchMethod ?? undefined,
    dispatchedByName: doc.dispatchedByName ?? undefined,
    signatureUrl: doc.signatureUrl ?? undefined,
    comments: (doc.comments ?? []).map((comment) => ({
      authorName: comment.authorName,
      authorRole: comment.authorRole,
      text: comment.text ?? undefined,
      voiceNoteUrl: comment.voiceNoteUrl ?? undefined,
      createdAt: new Date(comment.createdAt).toISOString(),
    })),
  };
}

interface RepairItemDocLike {
  itemType: ItemType;
  metal: Metal;
  weightGrams?: number | null;
  repairDetails: string;
  photoUrls?: string[] | null;
  estimateUrls?: string[] | null;
  voiceNoteUrl?: string | null;
}

// The item fields at the top level are how repairs were saved before they could
// have several items; see toRepairView.
interface RepairDocLike extends Partial<RepairItemDocLike> {
  repairNumber: number;
  customer: { name: string; phone: string; address?: string | null };
  items?: RepairItemDocLike[] | null;
  status?: OrderStatus | null;
  createdAt: Date | string;
  updatedAt?: Date | string;
  deliveredAt?: Date | string | null;
  deliveryDate: Date | string;
  labDetails?: string | null;
  advancePayment?: { amount?: number | null; date?: Date | string | null } | null;
  city: City;
  signatureUrl?: string | null;
  assignedHandler?: { toString(): string } | null;
  handlerStage?: HandlerStage | null;
  assignedArtisan?: { toString(): string } | null;
  artisanStage?: ArtisanStage | null;
  comments?: OrderDocLike["comments"];
}

function toRepairItemView(item: RepairItemDocLike): RepairItemView {
  return {
    itemType: item.itemType,
    metal: item.metal,
    weightGrams: item.weightGrams ?? undefined,
    repairDetails: item.repairDetails,
    photoUrls: item.photoUrls ?? [],
    estimateUrls: item.estimateUrls ?? [],
    voiceNoteUrl: item.voiceNoteUrl ?? undefined,
  };
}

export function toRepairView(doc: RepairDocLike): RepairView {
  // Older repairs have no items array: their one item sits on the document itself.
  const items: RepairItemDocLike[] =
    doc.items && doc.items.length > 0
      ? doc.items
      : doc.itemType && doc.metal && doc.repairDetails
        ? [
            {
              itemType: doc.itemType,
              metal: doc.metal,
              weightGrams: doc.weightGrams,
              repairDetails: doc.repairDetails,
              photoUrls: doc.photoUrls,
              voiceNoteUrl: doc.voiceNoteUrl,
            },
          ]
        : [];
  return {
    repairNumber: doc.repairNumber,
    customer: {
      name: doc.customer.name,
      phone: doc.customer.phone,
      address: doc.customer.address ?? "",
    },
    items: items.map(toRepairItemView),
    status: doc.status ?? "Pending",
    createdAt: new Date(doc.createdAt).toISOString(),
    deliveredAt: deliveredAtOf(doc),
    deliveryDate: new Date(doc.deliveryDate).toISOString(),
    labDetails: doc.labDetails ?? "",
    advancePayment:
      doc.advancePayment?.amount != null && doc.advancePayment.date != null
        ? { amount: doc.advancePayment.amount, date: new Date(doc.advancePayment.date).toISOString() }
        : undefined,
    city: doc.city,
    signatureUrl: doc.signatureUrl ?? undefined,
    assignedHandler: doc.assignedHandler ? doc.assignedHandler.toString() : undefined,
    handlerStage: doc.handlerStage ?? undefined,
    assignedArtisan: doc.assignedArtisan ? doc.assignedArtisan.toString() : undefined,
    artisanStage: doc.artisanStage ?? undefined,
    comments: (doc.comments ?? []).map((comment) => ({
      authorName: comment.authorName,
      authorRole: comment.authorRole,
      text: comment.text ?? undefined,
      voiceNoteUrl: comment.voiceNoteUrl ?? undefined,
      createdAt: new Date(comment.createdAt).toISOString(),
    })),
  };
}
