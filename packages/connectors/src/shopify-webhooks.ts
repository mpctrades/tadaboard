import type { WebhookWish } from "./shopify-access.ts";

/** The messages we ask for, with only the fields we read. The full ones hold customer data. */
export function webhookWishes(publicUrl: string): WebhookWish[] {
  const to = (path: string) => new URL(`/webhooks/shopify/${path}`, publicUrl).href;
  return [
    {
      topic: "ORDERS_CREATE",
      uri: to("orders-create"),
      includeFields: ["admin_graphql_api_id", "created_at", "test", "source_name", "total_price_set", "shipping_address.country_code", "line_items.title", "line_items.quantity"],
    },
    { topic: "ORDERS_CANCELLED", uri: to("orders-cancelled"), includeFields: ["admin_graphql_api_id", "cancelled_at"] },
    {
      topic: "REFUNDS_CREATE",
      uri: to("refunds-create"),
      includeFields: [
        "admin_graphql_api_id",
        "order_id",
        "created_at",
        "transactions.kind",
        "transactions.status",
        "transactions.amount",
        "transactions.currency",
      ],
    },
    { topic: "APP_UNINSTALLED", uri: to("app-uninstalled"), includeFields: ["myshopify_domain"] },
  ];
}
