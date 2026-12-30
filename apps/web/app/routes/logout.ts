import { redirect, type ActionFunctionArgs } from "react-router";
import { logOut } from "../login.server.ts";

export const loader = () => redirect("/login");

export const action = async ({ request }: ActionFunctionArgs) =>
  redirect("/login", { headers: { "Set-Cookie": await logOut(request) } });
