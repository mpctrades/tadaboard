import { Form, NavLink, Outlet, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { requireUser } from "../login.server.ts";
import { useTexts } from "../root.tsx";

// The menu around the pages of the dashboard. Each page checks the login itself too.
export const loader = async ({ request }: LoaderFunctionArgs) => ({ email: (await requireUser(request)).email });

export default function Dashboard() {
  const t = useTexts();
  const { email } = useLoaderData<typeof loader>();
  return (
    <>
      <header>
        <strong>Tadaboard</strong>
        <nav>
          <NavLink to="/screens">{t.screens}</NavLink>
          <NavLink to="/stores">{t.stores}</NavLink>
          <NavLink to="/account">{t.account}</NavLink>
          <NavLink to="/team">{t.team}</NavLink>
        </nav>
        <span className="quiet">{email}</span>
        <Form method="post" action="/logout">
          <button className="plain">{t.logout}</button>
        </Form>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
