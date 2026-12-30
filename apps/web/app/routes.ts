import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("webhooks/shopify/orders-create", "routes/shopify-orders-create.ts"),
  route("webhooks/shopify/refunds-create", "routes/shopify-refunds-create.ts"),
] satisfies RouteConfig;
