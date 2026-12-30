import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("webhooks/shopify/orders-create", "routes/shopify-orders-create.ts"),
] satisfies RouteConfig;
