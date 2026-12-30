import { Form, Link, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { linkEmail, openLink } from "../login.server.ts";
import { useTexts } from "../root.tsx";

// The page of the link in the e-mail. The link is used only when the person
// clicks the button: some e-mail programs open every link to check it.

export const meta = () => [{ title: "Tadaboard" }];

const readToken = (request: Request) => new URL(request.url).searchParams.get("token") ?? "";

export const loader = async ({ request }: LoaderFunctionArgs) => ({ email: await linkEmail(readToken(request)) });

export async function action({ request }: ActionFunctionArgs) {
  const cookie = await openLink(readToken(request));
  if (!cookie) return { old: true };
  return redirect("/account", { headers: { "Set-Cookie": cookie } });
}

export default function LoginLink() {
  const t = useTexts();
  const { email } = useLoaderData<typeof loader>();
  const old = useActionData<typeof action>()?.old || !email;
  return (
    <main className="narrow">
      <h1>{t.loginTitle}</h1>
      {old ? (
        <>
          <p>{t.oldLink}</p>
          <Link to="/login">{t.newLink}</Link>
        </>
      ) : (
        <Form method="post">
          <p>{t.confirm(email)}</p>
          <button>{t.loginTitle}</button>
        </Form>
      )}
    </main>
  );
}
