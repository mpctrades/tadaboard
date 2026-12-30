import { Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData, type LoaderFunctionArgs } from "react-router";
import "./app.css";
import { readLanguage, texts, type Language, type Texts } from "./texts.ts";

// No other site may show our pages in a frame. The page inside Shopify sets its own rule.
// The address of a login link stays with us, and no proxy keeps the pages of an account.
export const headers = () => ({
  "Content-Security-Policy": "frame-ancestors 'none';",
  "Referrer-Policy": "same-origin",
  "Cache-Control": "private, no-store",
});

export const loader = ({ request }: Pick<LoaderFunctionArgs, "request">) => ({ language: readLanguage(request) });

const useLanguage = (): Language => useRouteLoaderData<typeof loader>("root")?.language ?? "en";
export const useTexts = (): Texts => texts[useLanguage()];

export default function Root() {
  return (
    <html lang={useLanguage()}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
