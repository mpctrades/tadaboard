import { Form, Link, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { openLink, readLink } from "../login.server.ts";
import { useTexts } from "../root.tsx";

// The page of the link in the e-mail. The link is used only when the person
// clicks the button: some e-mail programs open every link to check it.

export const meta = () => [{ title: "Tadaboard" }];

const readToken = (request: Request) => new URL(request.url).searchParams.get("token") ?? "";

export const loader = async ({ request }: LoaderFunctionArgs) => ({ link: await readLink(readToken(request)) });

export async function action({ request }: ActionFunctionArgs) {
  const token = readToken(request);
  const link = await readLink(token);
  const cookie = link && !link.currencies ? await openLink(token) : null;
  if (!cookie) return { old: true };
  return redirect(link?.store ? "/stores" : "/screens", { headers: { "Set-Cookie": cookie } });
}

export default function LoginLink() {
  const t = useTexts();
  const { link } = useLoaderData<typeof loader>();
  const old = useActionData<typeof action>()?.old;
  return (
    <main className="narrow">
      <h1>{link?.store ? t.addStore : t.loginTitle}</h1>
      {old || !link ? (
        <>
          <p>{t.oldLink}</p>
          <Link to="/login">{t.newLink}</Link>
        </>
      ) : link.currencies ? (
        <p>{t.wrongCurrency(...link.currencies)}</p>
      ) : (
        <Form method="post">
          <p>{link.store ? t.confirmStore(link.store, link.email) : t.confirm(link.email)}</p>
          <button>{link.store ? t.addStore : t.loginTitle}</button>
        </Form>
      )}
    </main>
  );
}
