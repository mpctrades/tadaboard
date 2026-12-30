import { isShopDomain } from "@tadaboard/connectors";
import type { LoaderFunctionArgs } from "react-router";

// The page that a merchant sees inside Shopify. It connects the store, shows the plan
// and the TVs, adds a TV, and opens the dashboard on our website.

const texts = {
  en: {
    wait: "Connecting your store…",
    done: "● Your store is connected.",
    plan: "Plan",
    screens: "TVs",
    noScreens: "No TV yet",
    online: "{online} of {screens} connected",
    dashboard: "Open my dashboard",
    dashboardHelp: "See your TVs, stores, account and team. You are not in the team? Ask the owner to add you.",
    failed: "The connection did not work. Please reload the page.",
    add: "Add a TV",
    code: "Code on the TV",
    button: "Add",
    added: "Done! Your TV starts in a few seconds.",
    wrong: "This code is wrong or too old. Check the code on the TV.",
    blocked: "Too many wrong codes. Wait 10 minutes, then try again.",
    retry: "It did not work. Please try again.",
    site: "Create your login",
    siteHelp: "Your dashboard is on our website. You already have a Tadaboard account? Type its e-mail, and this store joins it.",
    email: "Your e-mail",
    send: "Send me a login link",
    sent: "Look at your e-mails: the link works for 15 minutes.",
    askOwner: "This account already has an owner. Ask them to add you to the team.",
    notEmail: "This is not an e-mail address.",
    tooMany: "Too many e-mails. Wait 10 minutes, then try again.",
  },
  fr: {
    wait: "Connexion de votre boutique…",
    done: "● Votre boutique est connectée.",
    plan: "Formule",
    screens: "TV",
    noScreens: "Pas encore de TV",
    online: "{online} sur {screens} connectée(s)",
    dashboard: "Ouvrir mon tableau de bord",
    dashboardHelp: "Voyez vos TV, vos boutiques, votre compte et votre équipe. Vous n’êtes pas dans l’équipe ? Demandez au propriétaire de vous ajouter.",
    failed: "La connexion a échoué. Rechargez la page.",
    add: "Ajouter une TV",
    code: "Code affiché sur la TV",
    button: "Ajouter",
    added: "C’est fait ! Votre TV démarre dans quelques secondes.",
    wrong: "Ce code est faux ou trop ancien. Vérifiez le code sur la TV.",
    blocked: "Trop de codes faux. Attendez 10 minutes, puis réessayez.",
    retry: "Cela n’a pas fonctionné. Réessayez.",
    site: "Créer votre accès",
    siteHelp: "Votre tableau de bord est sur notre site. Vous avez déjà un compte Tadaboard ? Écrivez son e-mail, et cette boutique le rejoint.",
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
    <style>
      body { font: 16px/1.5 system-ui, sans-serif; color: #11231d; max-width: 40rem; margin: 0 auto; padding: 1.5rem; }
      section, form { background: #fff; border: 1px solid #d5dad7; border-radius: 12px; padding: 1rem 1.25rem; margin: 1rem 0; }
      [hidden] { display: none; }
      h2 { font-size: 1.1rem; margin: 0 0 0.5rem; }
      dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1.5rem; margin: 0.5rem 0 0; }
      dt { color: #55625c; }
      dd { margin: 0; }
      input, button, .button { font: inherit; padding: 0.5rem 0.75rem; border: 1px solid #6d7a74; border-radius: 8px; }
      button, .button { display: inline-block; background: #ffc83d; border-color: #ffc83d; color: #11231d; font-weight: 600; text-decoration: none; cursor: pointer; }
      #code { width: 8ch; text-transform: uppercase; }
    </style>
  </head>
  <body>
    <h1>Tadaboard</h1>
    <section>
      <p id="status" role="status" style="margin: 0">${text.wait}</p>
      <dl id="facts" hidden>
        <dt>${text.plan}</dt>
        <dd id="plan"></dd>
        <dt>${text.screens}</dt>
        <dd id="screens"></dd>
      </dl>
    </section>
    <section id="dashboard" hidden>
      <a class="button" href="/screens" target="_blank" rel="noopener">${text.dashboard}</a>
      <p style="margin-bottom: 0">${text.dashboardHelp}</p>
    </section>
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
      const [status, facts, plan, screens, dashboard, add, code, login, email] = ["status", "facts", "plan", "screens", "dashboard", "add", "code", "login", "email"].map((id) => document.getElementById(id));
      const post = async (path, body) => {
        const headers = { Authorization: "Bearer " + (await shopify.idToken()), "Content-Type": "application/json" };
        return fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
      };
      const plans = { SOLO: "Solo", MULTI: "Multi", PRO: "Pro" };
      const showSummary = async () => {
        const answer = await post("/shopify/summary", {});
        if (!answer.ok) return;
        const summary = await answer.json();
        plan.textContent = plans[summary.plan];
        screens.textContent = summary.screens
          ? text.online.replace("{online}", summary.online).replace("{screens}", summary.screens)
          : text.noScreens;
        facts.hidden = false;
        // The first person makes the login here. Then everybody uses the website.
        dashboard.hidden = !summary.hasOwner;
        login.hidden = summary.hasOwner;
      };
      // A TV connects, or the owner opens the link, while this page is open.
      const refresh = () => document.visibilityState === "visible" && showSummary().catch(() => {});
      const onSubmit = (form, path, body, done, problems) =>
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const [button, result] = [form.querySelector("button"), form.querySelector("[role=status]")];
          button.disabled = true;
          result.textContent = "";
          try {
            const answer = await post(path, body());
            result.textContent = answer.ok ? done : problems[answer.status] ?? text.retry;
            if (answer.ok) {
              form.reset();
              refresh();
            }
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
        add.hidden = !answer.ok;
        if (answer.ok) {
          setInterval(refresh, 5000);
          document.addEventListener("visibilitychange", refresh);
          await showSummary().catch(() => {});
        }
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
