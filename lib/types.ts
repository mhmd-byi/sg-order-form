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

export interface OrderCommentView {
  authorName: string;
  authorRole: StaffRole;
  text?: string;
  voiceNoteUrl?: string;
  createdAt: string;
}

export interface OrderItemView {
  itemType: ItemType;
  metal: Metal;
  purity: string;
  weightGrams: number;
  size: string;
  sizeUnit?: SizeUnit;
  designDetails: string;
  photoUrls: string[];
  estimateUrls: string[]; // empty for anyone but admin and staff
  videoUrl?: string;
  voiceNoteUrl?: string;
  labourType?: LabourType;
  labourValue?: number;
}

export interface AdvancePaymentView {
  cashAmount?: number;
  upiAmount?: number;
  goldGrams?: number;
  date: string;
}

// A repair takes a single advance amount, unlike an order.
export interface RepairAdvanceView {
  amount: number;
  date: string;
}

export interface RepairItemView {
  itemType: ItemType;
  metal: Metal;
  weightGrams?: number;
  repairDetails: string;
  photoUrls: string[];
  estimateUrls: string[]; // empty for anyone but admin and staff
  voiceNoteUrl?: string;
}

export interface RepairView {
  repairNumber: number;
  customer: { name: string; phone: string; address: string };
  items: RepairItemView[];
  status: OrderStatus;
  createdAt: string;
  deliveredAt?: string; // only while Delivered
  deliveryDate: string;
  labDetails: string;
  advancePayment?: RepairAdvanceView;
  city: City;
  signatureUrl?: string;
  assignedHandler?: string;
  handlerStage?: HandlerStage;
  assignedArtisan?: string;
  artisanStage?: ArtisanStage;
  comments: OrderCommentView[];
}

export interface OrderView {
  orderNumber: number;
  customer: { name: string; phone: string; address: string };
  items: OrderItemView[];
  status: OrderStatus;
  createdAt: string;
  deliveredAt?: string; // only while Delivered
  deliveryDate: string;
  labDetails: string;
  rateStatus?: RateStatus;
  rateValue?: number;
  ratePurity?: string;
  city: City;
  advancePayment?: AdvancePaymentView;
  assignedArtisan?: string;
  artisanStage?: ArtisanStage;
  dispatchMethod?: DispatchMethod;
  dispatchedByName?: string;
  signatureUrl?: string;
  comments: OrderCommentView[];
}
