import type { IncomingCancel, IncomingOrder, IncomingRefund } from "@tadaboard/shared";
import { ask } from "./shopify-access.ts";
import { toMinor } from "./shopify.ts";

// Reads the recent orders again, for the messages that never arrived. Only the
// fields we use: never the name, e-mail, phone or street of a shopper.

type ShopifyMoney = { amount: string; currencyCode: string };
type Node = {
  id: string;
  createdAt: string;
  cancelledAt: string | null;
  test: boolean;
  sourceName: string | null;
  originalTotalPriceSet: { shopMoney: ShopifyMoney; presentmentMoney: ShopifyMoney };
  shippingAddress: { countryCodeV2: string | null } | null;
  refunds: {
    id: string;
    createdAt: string | null;
    transactions: { nodes: { kind: string; status: string; amountSet: { presentmentMoney: ShopifyMoney } }[] };
  }[];
};
type Page = { orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Node[] } };

const QUERY = `query ($search: String!, $after: String) {
  orders(first: 50, after: $after, query: $search, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id createdAt cancelledAt test sourceName
      originalTotalPriceSet { shopMoney { amount currencyCode } presentmentMoney { amount currencyCode } }
      shippingAddress { countryCodeV2 }
      refunds(first: 20) {
        id createdAt
        transactions(first: 5) { nodes { kind status amountSet { presentmentMoney { amount currencyCode } } } }
      }
    }
  }
}`;

export type RecentSales = { order: IncomingOrder; refunds: IncomingRefund[]; cancel: IncomingCancel | null };

const money = ({ amount, currencyCode }: ShopifyMoney) => ({ minor: toMinor(amount, currencyCode), currency: currencyCode });

function readRefunds({ id: orderExternalId, refunds }: Node): IncomingRefund[] {
  return refunds.flatMap(({ id, createdAt, transactions }) => {
    // Same rule as the message: "pending" counts.
    const paidBack = transactions.nodes
      .filter(({ kind, status }) => kind === "REFUND" && ["SUCCESS", "PENDING"].includes(status))
      .map(({ amountSet }) => money(amountSet.presentmentMoney));
    const minor = paidBack.reduce((sum, part) => sum + part.minor, 0);
    if (!createdAt || minor === 0) return [];
    return [{ externalId: id, orderExternalId, amount: { minor, currency: paidBack[0]!.currency }, createdAt }];
  });
}

/** The orders created or changed since this moment, with their refunds, one page at a time. */
export async function* readRecentSales(shop: string, accessToken: string, since: Date): AsyncGenerator<RecentSales[]> {
  let after: string | null = null;
  do {
    const { orders }: Page = await ask<Page>(shop, accessToken, QUERY, { search: `updated_at:>='${since.toISOString()}'`, after });
    yield orders.nodes.map((node) => {
      const { shopMoney, presentmentMoney } = node.originalTotalPriceSet;
      return {
        order: {
          externalId: node.id,
          // As in the message at the moment of the sale. The refunds come separately.
          amount: money(presentmentMoney),
          shopAmount: money(shopMoney),
          country: node.shippingAddress?.countryCodeV2 ?? null,
          channel: node.sourceName === "pos" ? "pos" : "online",
          test: node.test,
          items: [], // Only for the card on the TV: an order found here is too old to ring.
          createdAt: node.createdAt,
        },
        refunds: readRefunds(node),
        cancel: node.cancelledAt ? { externalId: node.id, cancelledAt: node.cancelledAt } : null,
      };
    });
    after = orders.pageInfo.hasNextPage ? orders.pageInfo.endCursor : null;
  } while (after);
}
