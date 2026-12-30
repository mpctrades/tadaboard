import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { saveAccount, timeZones } from "../account.server.ts";
import { database } from "../database.server.ts";
import { requireUser } from "../login.server.ts";
import { useTexts } from "../root.tsx";

export const meta = () => [{ title: "Tadaboard" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const { accountId } = await requireUser(request);
  const { name, timeZone, currency } = await database().account.findUniqueOrThrow({ where: { id: accountId } });
  return { name, timeZone, currency, zones: timeZones(timeZone) };
}

export async function action({ request }: ActionFunctionArgs) {
  const user = await requireUser(request);
  const form = await request.formData();
  return (await saveAccount(user, { name: form.get("name"), timeZone: form.get("timeZone") })) ?? "saved";
}

export default function Account() {
  const t = useTexts();
  const { name, timeZone, currency, zones } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1>{t.account}</h1>
      <Form method="post">
        <label htmlFor="name">{t.accountName}</label>
        <input id="name" name="name" defaultValue={name} maxLength={60} required />
        <label htmlFor="timeZone">{t.timeZone}</label>
        <select id="timeZone" name="timeZone" defaultValue={timeZone} aria-describedby="timeZoneHelp">
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <p id="timeZoneHelp" className="quiet">
          {t.timeZoneHelp}
        </p>
        <p>
          {t.currency}: {currency}
        </p>
        <button disabled={busy}>{t.save}</button>
        <p role="status">{!busy && result && t[result]}</p>
      </Form>
    </>
  );
}
