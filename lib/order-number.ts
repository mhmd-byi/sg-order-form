import { CounterModel } from "./models/counter";

async function getNextNumber(counterId: string): Promise<number> {
  const counter = await CounterModel.findByIdAndUpdate(
    counterId,
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return counter.seq;
}

export function getNextOrderNumber(): Promise<number> {
  return getNextNumber("order");
}

// Repairs count separately from orders, starting again at 1.
export function getNextRepairNumber(): Promise<number> {
  return getNextNumber("repair");
}
