import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { readTeam, removePerson } from "../account.server.ts";
import { invite, readEmail, requireUser } from "../login.server.ts";
import { useTexts } from "../root.tsx";
import { readLanguage } from "../texts.ts";

export const meta = () => [{ title: "Tadaboard" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const { accountId, email, role } = await requireUser(request);
  return { people: await readTeam(accountId), me: email, isOwner: role === "OWNER" };
}

export async function action({ request }: ActionFunctionArgs) {
  const { accountId, role } = await requireUser(request);
  if (role !== "OWNER") return "onlyOwner";
  const form = await request.formData();
  const email = readEmail(form.get("email"));
  if (!email) return "wrongEmail";
  if (form.get("do") === "remove") {
    await removePerson(accountId, email);
    return null;
  }
  return (await invite(accountId, email, readLanguage(request))) === "sent" ? "invitationSent" : "tooMany";
}

export default function Team() {
  const t = useTexts();
  const { people, me, isOwner } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const roles = { OWNER: t.owner, MEMBER: t.member, INVITED: t.invited };
  return (
    <>
      <h1>{t.team}</h1>
      <ul>
        {people.map(({ email, role }) => (
          <li key={email}>
            <span>
              {email} {email === me && `(${t.you})`}
              <br />
              <span className="quiet">{roles[role]}</span>
            </span>
            {isOwner && role !== "OWNER" && (
              <Form method="post">
                <input type="hidden" name="email" value={email} />
                <button className="plain" name="do" value="remove" disabled={busy} aria-label={`${t.remove}: ${email}`}>
                  {t.remove}
                </button>
              </Form>
            )}
          </li>
        ))}
      </ul>
      {isOwner ? (
        // A new key empties the field once the person is in the list.
        <Form method="post" key={people.length}>
          <h2>{t.addPerson}</h2>
          <label htmlFor="email">{t.theirEmail}</label>
          <input id="email" name="email" type="email" maxLength={254} required />
          <button name="do" value="invite" disabled={busy}>
            {t.sendInvitation}
          </button>
        </Form>
      ) : (
        <p className="quiet">{t.onlyOwner}</p>
      )}
      <p role="status">{!busy && result && t[result]}</p>
    </>
  );
}
