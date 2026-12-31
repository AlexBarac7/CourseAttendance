export const documentTypes = ["application/pdf", "image/jpeg", "image/png", "image/heic"];
export const rejectionReasons = {
  unreadable: "Document ilizibil",
  incomplete: "Document incomplet",
  date_mismatch: "Documentul nu acoperă data absenței",
  unsuitable: "Document necorespunzător",
  other: "Alt motiv",
};
export type ItemStatus = "pending" | "approved" | "rejected" | "cancelled";

export function validDocument(value: unknown): value is { name: string; type: string; size: number } {
  if (!value || typeof value !== "object") return false;
  const { name, type, size } = value as Record<string, unknown>;
  return typeof name === "string" && name.trim().length > 0 && !/[\x00-\x1f]/.test(name) &&
    typeof type === "string" && documentTypes.includes(type) &&
    typeof size === "number" && Number.isSafeInteger(size) && size > 0 && size <= 10485760;
}

export function requestStatus(items: ItemStatus[]) {
  if (items.every(s => s === "approved")) return "approved";
  if (items.includes("approved")) return "partial";
  if (items.includes("pending")) return "pending";
  if (items.includes("rejected")) return "rejected";
  return "cancelled";
}

export function validRejection(reason: unknown, explanation: unknown) {
  return typeof reason === "string" && Object.hasOwn(rejectionReasons, reason) &&
    typeof explanation === "string" && (reason !== "other" || explanation.trim().length > 0);
}
