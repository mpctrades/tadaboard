export type Mail = { to: string; subject: string; text: string };

/** Sends an e-mail. We have no e-mail service yet: on a Mac, the e-mail appears in the terminal. */
export async function sendMail({ to, subject, text }: Mail): Promise<void> {
  // The text holds a login link: it must never reach the log of a real server.
  if (process.env.NODE_ENV === "production") throw new Error("There is no e-mail service yet");
  console.log(`\n--- E-mail to ${to}\n${subject}\n\n${text}\n---\n`);
}
