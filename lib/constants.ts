export const ITEM_TYPES = [
  "Ring",
  "Necklace",
  "Bangle",
  "Earrings",
  "Chain",
  "Bracelet",
  "Pendant",
  "Gents rings",
  "Silver ring",
  "Other",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const METALS = ["Gold", "Silver", "Platinum", "Silver + Gold"] as const;
export type Metal = (typeof METALS)[number];

export const PURITY_SUGGESTIONS: Record<Metal, string[]> = {
  Gold: ["24K", "23K", "22K", "21K", "20K", "18K", "14K"],
  Silver: ["999", "925"],
  Platinum: ["950"],
  "Silver + Gold": ["Others"],
};

export const ORDER_STATUSES = ["Pending", "InProgress", "Ready", "Delivered"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  Pending: "Pending",
  InProgress: "In Progress",
  Ready: "Ready",
  Delivered: "Delivered",
};

export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  Pending: "InProgress",
  InProgress: "Ready",
  Ready: "Delivered",
  Delivered: null,
};

// A handler takes repairs to an artisan (or elsewhere) and brings them back to
// the showroom. Handlers only work with repairs, never orders.
export const STAFF_ROLES = ["admin", "staff", "artisan", "handler"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const LABOUR_TYPES = ["Percentage", "Fixed"] as const;
export type LabourType = (typeof LABOUR_TYPES)[number];

export const RATE_STATUSES = ["Fixed", "Unfixed"] as const;
export type RateStatus = (typeof RATE_STATUSES)[number];

export const SIZE_UNITS = ["Number", "Inches", "Aana"] as const;
export type SizeUnit = (typeof SIZE_UNITS)[number];

export const CITIES = ["Indore", "Ratlam"] as const;
export type City = (typeof CITIES)[number];

// An artisan's sub-workflow while an order is InProgress. An order assigned to
// an artisan by admin starts at "WaitingToAccept" until they accept it; one an
// artisan picks themselves starts at "Accepted". Reaching "Dispatched" is what
// moves the order's top-level status from InProgress to Ready.
export const ARTISAN_STAGES = ["WaitingToAccept", "Accepted", "Started", "Completed", "Dispatched"] as const;
export type ArtisanStage = (typeof ARTISAN_STAGES)[number];

export const ARTISAN_STAGE_LABELS: Record<ArtisanStage, string> = {
  WaitingToAccept: "Waiting to be accepted",
  Accepted: "Accepted",
  Started: "Started",
  Completed: "Completed",
  Dispatched: "Dispatched",
};

export const NEXT_ARTISAN_STAGE: Record<ArtisanStage, ArtisanStage | null> = {
  WaitingToAccept: "Accepted",
  Accepted: "Started",
  Started: "Completed",
  Completed: "Dispatched",
  Dispatched: null,
};

// Captured when an artisan dispatches: did they personally deliver it to the
// showroom, or did someone else pick it up from them?
export const DISPATCH_METHODS = ["Self", "Pickup"] as const;
export type DispatchMethod = (typeof DISPATCH_METHODS)[number];

// A handler's sub-workflow on a repair while it is InProgress. Entered
// automatically at "Accepted" when a repair is assigned to them — reaching
// "AtShowroom" is what moves the repair's top-level status to Ready.
export const HANDLER_STAGES = ["Accepted", "OutForRepair", "CollectedBack", "AtShowroom"] as const;
export type HandlerStage = (typeof HANDLER_STAGES)[number];

export const HANDLER_STAGE_LABELS: Record<HandlerStage, string> = {
  Accepted: "Accepted",
  OutForRepair: "Out for repair",
  CollectedBack: "Collected back",
  AtShowroom: "Delivered to showroom",
};

export const NEXT_HANDLER_STAGE: Record<HandlerStage, HandlerStage | null> = {
  Accepted: "OutForRepair",
  OutForRepair: "CollectedBack",
  CollectedBack: "AtShowroom",
  AtShowroom: null,
};

// On a repair the artisan's steps stop at Completed: the handler brings it back,
// so there is no "Dispatched" step.
export const NEXT_REPAIR_ARTISAN_STAGE: Record<ArtisanStage, ArtisanStage | null> = {
  WaitingToAccept: null, // repairs go straight to Accepted when an artisan is assigned
  Accepted: "Started",
  Started: "Completed",
  Completed: null,
  Dispatched: null,
};
