import { isShopDomain } from "@tadaboard/connectors";
import type { LoaderFunctionArgs } from "react-router";

// The page that a merchant sees inside Shopify. It only connects the store:
// the plan, the status and the dashboard button arrive with B1-4.

const texts = {
  en: { wait: "Connecting your store…", done: "Your store is connected.", failed: "The connection did not work. Please reload the page." },
  fr: { wait: "Connexion de votre boutique…", done: "Votre boutique est connectée.", failed: "La connexion a échoué. Rechargez la page." },
};

export function loader({ request }: Pick<LoaderFunctionArgs, "request">) {
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  if (!clientId || !/^\w+$/.test(clientId)) {
    console.error("Missing setting: SHOPIFY_CLIENT_ID. See .env.example");
    return new Response(null, { status: 500 });
  }
  const { searchParams } = new URL(request.url);
  const shop = searchParams.get("shop");
  if (!isShopDomain(shop)) return new Response("Open Tadaboard from your Shopify admin.", { status: 400 });
  const language = searchParams.get("locale")?.startsWith("fr") ? "fr" : "en";
  const text = texts[language];

  const html = `<!doctype html>
<html lang="${language}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="shopify-api-key" content="${clientId}" />
    <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
    <title>Tadaboard</title>
    <style>body { font: 16px system-ui, sans-serif; padding: 2rem; }</style>
  </head>
  <body>
    <h1>Tadaboard</h1>
    <p id="status" role="status">${text.wait}</p>
    <script type="module">
      const status = document.getElementById("status");
      try {
        const idToken = await shopify.idToken();
        const answer = await fetch("/shopify/connect", { method: "POST", headers: { Authorization: "Bearer " + idToken } });
        status.textContent = answer.ok ? ${JSON.stringify(text.done)} : ${JSON.stringify(text.failed)};
      } catch {
        status.textContent = ${JSON.stringify(text.failed)};
      }
    </script>
  </body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Only the Shopify admin may show this page in a frame. Shopify requires it.
      "Content-Security-Policy": `frame-ancestors https://${shop} https://admin.shopify.com;`,
    },
  });
}
