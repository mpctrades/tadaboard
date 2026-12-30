import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

// No other site may show our pages in a frame. The page inside Shopify sets its own rule.
export const headers = () => ({ "Content-Security-Policy": "frame-ancestors 'none';" });

export default function Root() {
  return (
    <html lang="en">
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
