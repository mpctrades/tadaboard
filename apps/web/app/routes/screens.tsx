import { useEffect, useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { requireUser } from "../login.server.ts";
import { addByCode } from "../pairing.server.ts";
import { useTexts } from "../root.tsx";
import { readScreens, removeScreen, renameScreen } from "../screens.server.ts";

export const meta = () => [{ title: "Tadaboard" }];

export const loader = async ({ request }: LoaderFunctionArgs) => ({ screens: await readScreens((await requireUser(request)).accountId) });

export async function action({ request }: ActionFunctionArgs) {
  const { accountId } = await requireUser(request);
  const form = await request.formData();
  switch (form.get("do")) {
    case "add":
      return addByCode(accountId, form.get("code"));
    case "rename":
      return (await renameScreen(accountId, form.get("id"), form.get("name"))) ? "saved" : "wrongScreenName";
    case "remove":
      await removeScreen(accountId, form.get("id"));
      return null;
  }
  return null;
}

export default function Screens() {
  const t = useTexts();
  const { screens } = useLoaderData<typeof loader>();
  const answer = useActionData<typeof action>();
  // The refresh below forgets the answer of the last form: keep it on the page.
  const [result, setResult] = useState(answer);
  useEffect(() => {
    if (answer !== undefined) setResult(answer);
  }, [answer]);
  const busy = useNavigation().state !== "idle";

  // A TV connects or stops while the page is open.
  const { revalidate } = useRevalidator();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && revalidate(), 5000);
    return () => clearInterval(timer);
  }, [revalidate]);

  return (
    <>
      <h1>{t.screens}</h1>
      <p role="status">{!busy && result && t[result]}</p>
      {screens.length === 0 && <p>{t.noScreens}</p>}
      <ul className="screens">
        {screens.map(({ id, name, online }) => (
          // The name is in the key, so the form closes after a change.
          <li key={`${id} ${name}`}>
            <span>
              {name}
              <br />
              <span className={online ? "quiet online" : "quiet"}>{online ? `● ${t.online}` : `○ ${t.offline}`}</span>
            </span>
            <details>
              <summary aria-label={`${t.rename}, ${t.remove}: ${name}`}>
                {t.rename} / {t.remove}
              </summary>
              <Form method="post">
                <input type="hidden" name="id" value={id} />
                <label htmlFor={`name-${id}`}>{t.screenName}</label>
                <input id={`name-${id}`} name="name" defaultValue={name} maxLength={40} required />
                <button name="do" value="rename" disabled={busy}>
                  {t.rename}
                </button>
              </Form>
              <Form method="post">
                <input type="hidden" name="id" value={id} />
                <p className="quiet">{t.removeScreen}</p>
                <button className="plain" name="do" value="remove" disabled={busy}>
                  {t.remove}
                </button>
              </Form>
            </details>
          </li>
        ))}
      </ul>
      {/* A new key empties the field once the TV is in the list. */}
      <Form method="post" key={screens.length}>
        <h2>{t.addScreen}</h2>
        <p className="quiet">{t.addScreenHelp}</p>
        <label htmlFor="code">{t.code}</label>
        <input id="code" name="code" maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
        <button name="do" value="add" disabled={busy}>
          {t.add}
        </button>
      </Form>
    </>
  );
}
