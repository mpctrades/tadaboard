import { isShopDomain } from "@tadaboard/connectors";
import type { LoaderFunctionArgs } from "react-router";

// The page that a merchant sees inside Shopify. It connects the store,
// adds TVs, and gives a login to the website. The plan, the status and the dashboard button arrive with B1-4.

const texts = {
  en: {
    wait: "Connecting your store…",
    done: "Your store is connected.",
    failed: "The connection did not work. Please reload the page.",
    add: "Add a TV",
    code: "Code on the TV",
    button: "Add",
    added: "Done! Your TV starts in a few seconds.",
    wrong: "This code is wrong or too old. Check the code on the TV.",
    blocked: "Too many wrong codes. Wait 10 minutes, then try again.",
    retry: "It did not work. Please try again.",
    site: "Open the website",
    siteHelp: "Change your account name, time zone and team.",
    email: "Your e-mail",
    send: "Send me a login link",
    sent: "Look at your e-mails: the link works for 15 minutes.",
    askOwner: "This account already has an owner. Ask them to add you to the team.",
    notEmail: "This is not an e-mail address.",
    tooMany: "Too many e-mails. Wait 10 minutes, then try again.",
  },
  fr: {
    wait: "Connexion de votre boutique…",
    done: "Votre boutique est connectée.",
    failed: "La connexion a échoué. Rechargez la page.",
    add: "Ajouter une TV",
    code: "Code affiché sur la TV",
    button: "Ajouter",
    added: "C’est fait ! Votre TV démarre dans quelques secondes.",
    wrong: "Ce code est faux ou trop ancien. Vérifiez le code sur la TV.",
    blocked: "Trop de codes faux. Attendez 10 minutes, puis réessayez.",
    retry: "Cela n’a pas fonctionné. Réessayez.",
    site: "Ouvrir le site",
    siteHelp: "Changez le nom du compte, le fuseau horaire et l’équipe.",
    email: "Votre e-mail",
    send: "M’envoyer un lien de connexion",
    sent: "Regardez vos e-mails : le lien fonctionne pendant 15 minutes.",
    askOwner: "Ce compte a déjà un propriétaire. Demandez-lui de vous ajouter à l’équipe.",
    notEmail: "Ce n’est pas une adresse e-mail.",
    tooMany: "Trop d’e-mails. Attendez 10 minutes, puis réessayez.",
  },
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
    <style>body { font: 16px system-ui, sans-serif; padding: 2rem; } input, button { font: inherit; padding: 0.5rem 0.75rem; } #code { width: 8ch; text-transform: uppercase; }</style>
  </head>
  <body>
    <h1>Tadaboard</h1>
    <p id="status" role="status">${text.wait}</p>
    <form id="add" hidden>
      <h2>${text.add}</h2>
      <label>${text.code} <input id="code" required maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" /></label>
      <button>${text.button}</button>
      <p role="status"></p>
    </form>
    <form id="login" hidden>
      <h2>${text.site}</h2>
      <p>${text.siteHelp}</p>
      <label>${text.email} <input id="email" type="email" required maxlength="254" autocomplete="email" /></label>
      <button>${text.send}</button>
      <p role="status"></p>
    </form>
    <script type="module">
      const text = ${JSON.stringify(text)};
      const [status, add, code, login, email] = ["status", "add", "code", "login", "email"].map((id) => document.getElementById(id));
      const post = async (path, body) => {
        const headers = { Authorization: "Bearer " + (await shopify.idToken()), "Content-Type": "application/json" };
        return fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
      };
      const onSubmit = (form, path, body, done, problems) =>
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const [button, result] = [form.querySelector("button"), form.querySelector("[role=status]")];
          button.disabled = true;
          result.textContent = "";
          try {
            const answer = await post(path, body());
            result.textContent = answer.ok ? done : problems[answer.status] ?? text.retry;
            if (answer.ok) form.reset();
          } catch {
            result.textContent = text.retry;
          }
          button.disabled = false;
        });
      onSubmit(add, "/shopify/pair", () => ({ code: code.value }), text.added, { 404: text.wrong, 429: text.blocked });
      onSubmit(login, "/shopify/login", () => ({ email: email.value }), text.sent, { 400: text.notEmail, 403: text.askOwner, 429: text.tooMany });
      try {
        const answer = await post("/shopify/connect", {});
        status.textContent = answer.ok ? text.done : text.failed;
        add.hidden = login.hidden = !answer.ok;
      } catch {
        status.textContent = text.failed;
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
