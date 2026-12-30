import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("api/tv/pair", "routes/tv-pair.ts"),
  route("api/tv/pair/status", "routes/tv-pair-status.ts"),
  route("api/tv/stream", "routes/tv-stream.ts"),
  route("shopify", "routes/shopify-app.ts"),
  route("shopify/connect", "routes/shopify-connect.ts"),
  route("shopify/pair", "routes/shopify-pair.ts"),
  route("webhooks/shopify/app-uninstalled", "routes/shopify-app-uninstalled.ts"),
  route("webhooks/shopify/orders-create", "routes/shopify-orders-create.ts"),
  route("webhooks/shopify/refunds-create", "routes/shopify-refunds-create.ts"),
] satisfies RouteConfig;
