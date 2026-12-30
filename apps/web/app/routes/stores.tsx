import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { readTeam } from "../account.server.ts";
import { requireUser } from "../login.server.ts";
import { useTexts } from "../root.tsx";
import { readStores, saveStore } from "../stores.server.ts";

export const meta = () => [{ title: "Tadaboard" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const { accountId, email } = await requireUser(request);
  const [stores, team] = await Promise.all([readStores(accountId), readTeam(accountId)]);
  return { stores, owner: team.find(({ role }) => role === "OWNER")?.email ?? email };
}

export async function action({ request }: ActionFunctionArgs) {
  const { accountId } = await requireUser(request);
  const form = await request.formData();
  const saved = await saveStore(accountId, { id: form.get("id"), name: form.get("name"), colour: form.get("colour") });
  return saved ? "saved" : "wrongStore";
}

export default function Stores() {
  const t = useTexts();
  const { stores, owner } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1>{t.stores}</h1>
      <p role="status">{!busy && result && t[result]}</p>
      <ul className="forms">
        {stores.map(({ id, name, domain, colour, status }) => (
          // The values are in the key, so the form closes after a change.
          <li key={`${id} ${name} ${colour}`} className={status === "CONNECTED" ? "" : "problem"}>
            <span>
              <span className="dot" style={{ background: colour }} /> {name}
              <br />
              <span className="quiet">{domain}</span>
              <br />
              {status === "CONNECTED" ? (
                <span className="quiet online">● {t.connected}</span>
              ) : (
                <>
                  {status === "BROKEN" ? t.broken : t.disconnected}{" "}
                  <a href={`https://${domain}/admin`} target="_blank" rel="noreferrer">
                    {t.openShopify}
                  </a>
                </>
              )}
            </span>
            <details>
              <summary aria-label={`${t.edit}: ${name}`}>{t.edit}</summary>
              <Form method="post">
                <input type="hidden" name="id" value={id} />
                <label htmlFor={`name-${id}`}>{t.storeName}</label>
                <input id={`name-${id}`} name="name" defaultValue={name} maxLength={60} required />
                <label htmlFor={`colour-${id}`}>{t.colour}</label>
                <input id={`colour-${id}`} name="colour" type="color" defaultValue={colour} />
                <br />
                <button disabled={busy}>{t.save}</button>
              </Form>
            </details>
          </li>
        ))}
      </ul>
      <h2>{t.addStore}</h2>
      <p>{t.addStoreHelp(owner)}</p>
    </>
  );
}
