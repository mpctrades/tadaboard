import type { ActionFunctionArgs } from "react-router";
import { database } from "../database.server.ts";
import { readEmail, requestShopLogin } from "../login.server.ts";
import { readMerchant, readText } from "../merchant.server.ts";
import { readLanguage } from "../texts.ts";

// Called by the page inside Shopify: sends the merchant a login link to the website.
export async function action({ request }: Pick<ActionFunctionArgs, "request">) {
  const store = await readMerchant(request, database());
  if (store instanceof Response) return store;
  const email = readEmail(await readText(request, "email"));
  if (!email) return new Response(null, { status: 400 });
  const result = await requestShopLogin(store.accountId, email, readLanguage(request));
  return new Response(null, { status: { sent: 204, "ask-owner": 403, "too-many": 429 }[result] });
}
