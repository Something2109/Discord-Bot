import type { Offer, Offers, Part } from "./PcBuilder";

/** The shops are Vietnamese, and so are their prices. */
export const money = (price: number) => `${price.toLocaleString("vi-VN")} ₫`;

/** The cheapest offer of a part in stock. */
export function bestOffer(offers: Offer[] = []): Offer | undefined {
  return offers.filter(({ inStock }) => inStock).sort((a, b) => a.price - b.price)[0];
}

/**
 * Add up the cheapest offers in stock, a part used several times as many times.
 * @returns The total, and how many parts it leaves out as no shop has them.
 */
export function totalPrice(parts: Part[], offers: Offers): { total: number; without: number } {
  let total = 0;
  let without = 0;
  for (const { id } of parts) {
    const best = bestOffer(offers[id]);
    if (best) total += best.price;
    else without++;
  }
  return { total, without };
}
