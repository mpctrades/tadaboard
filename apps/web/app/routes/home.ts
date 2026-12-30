import { redirect } from "react-router";

// Until the landing page exists, the home page opens the dashboard.
export const loader = () => redirect("/account");
