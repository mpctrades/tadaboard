import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.ts"),
  route("login", "routes/login.tsx"),
  route("login/link", "routes/login-link.tsx"),
  route("logout", "routes/logout.ts"),
  layout("routes/dashboard.tsx", [route("account", "routes/account.tsx"), route("team", "routes/team.tsx"), route("screens", "routes/screens.tsx"), route("stores", "routes/stores.tsx")]),
  route("api/tv/pair", "routes/tv-pair.ts"),
  route("api/tv/pair/status", "routes/tv-pair-status.ts"),
  route("api/tv/stream", "routes/tv-stream.ts"),
  route("shopify", "routes/shopify-app.ts"),
  route("shopify/connect", "routes/shopify-connect.ts"),
  route("shopify/login", "routes/shopify-login.ts"),
  route("shopify/pair", "routes/shopify-pair.ts"),
  route("shopify/summary", "routes/shopify-summary.ts"),
  route("webhooks/shopify/app-uninstalled", "routes/shopify-app-uninstalled.ts"),
  route("webhooks/shopify/orders-cancelled", "routes/shopify-orders-cancelled.ts"),
  route("webhooks/shopify/orders-create", "routes/shopify-orders-create.ts"),
  route("webhooks/shopify/refunds-create", "routes/shopify-refunds-create.ts"),
] satisfies RouteConfig;
