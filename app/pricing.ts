export type DiscountType = "percentage" | "fixed";

type PriceInput = {
  pricePiasters: number;
  discountType?: DiscountType | null;
  discountValue?: number;
  discountStartsAt?: Date | string | null;
  discountEndsAt?: Date | string | null;
};

export function calculatePrice(input: PriceInput, now = new Date()) {
  const originalPrice = Math.max(0, Math.round(input.pricePiasters));
  const discountValue = Math.max(0, Math.round(input.discountValue ?? 0));
  const startsAt = input.discountStartsAt
    ? new Date(input.discountStartsAt)
    : null;
  const endsAt = input.discountEndsAt ? new Date(input.discountEndsAt) : null;
  const discountActive = Boolean(
    input.discountType &&
      discountValue > 0 &&
      (!startsAt || startsAt <= now) &&
      (!endsAt || endsAt > now),
  );

  if (!discountActive) {
    return {
      originalPrice,
      finalPrice: originalPrice,
      discountAmount: 0,
      discountActive: false,
    };
  }

  const discountAmount =
    input.discountType === "percentage"
      ? Math.round((originalPrice * Math.min(discountValue, 100)) / 100)
      : Math.min(discountValue, originalPrice);
  return {
    originalPrice,
    finalPrice: Math.max(0, originalPrice - discountAmount),
    discountAmount,
    discountActive: true,
  };
}

export function poundsToPiasters(value: unknown) {
  const pounds = Number(value);
  return Number.isFinite(pounds) ? Math.max(0, Math.round(pounds * 100)) : 0;
}

export function formatEgp(pricePiasters: number) {
  return new Intl.NumberFormat("ar-EG", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 2,
  }).format(pricePiasters / 100);
}
