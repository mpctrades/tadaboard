import { Form, redirect, useActionData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { findUser, readEmail, requestLogin } from "../login.server.ts";
import { useTexts } from "../root.tsx";
import { readLanguage } from "../texts.ts";

export const meta = () => [{ title: "Tadaboard" }];

export async function loader({ request }: LoaderFunctionArgs) {
  if (await findUser(request)) throw redirect("/account");
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const email = readEmail((await request.formData()).get("email"));
  if (!email) return "wrongEmail";
  // Not awaited: a slower answer would tell that this address has an account.
  requestLogin(email, readLanguage(request)).catch((error: Error) => console.error("Login link not sent:", error.message));
  return "linkSent";
}

export default function Login() {
  const t = useTexts();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <main className="narrow">
      <h1>{t.loginTitle}</h1>
      <Form method="post">
        <label htmlFor="email">{t.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
        <button disabled={busy}>{t.sendLink}</button>
        <p role="status">{result && t[result]}</p>
      </Form>
      <p className="quiet">{t.newHere}</p>
    </main>
  );
}
