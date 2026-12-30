// The texts of the website, in English and French.

export type Language = "en" | "fr";

/** The first language of the browser that we speak. */
export function readLanguage(request: Request): Language {
  const wanted = request.headers.get("Accept-Language")?.toLowerCase().split(",") ?? [];
  for (const language of wanted) {
    if (/^\s*fr\b/.test(language)) return "fr";
    if (/^\s*en\b/.test(language)) return "en";
  }
  return "en";
}

const en = {
  loginTitle: "Log in",
  email: "Your e-mail",
  sendLink: "Send me a link",
  linkSent: "If this address has an account, you will receive a link in a few minutes. It works for 15 minutes.",
  wrongEmail: "This is not an e-mail address.",
  newHere: "New here? Open Tadaboard in your Shopify admin.",
  confirm: (email: string) => `Log in as ${email}?`,
  oldLink: "This link was already used, or is too old.",
  newLink: "Get a new link",
  logout: "Log out",
  account: "Account",
  team: "Team",
  accountName: "Account name",
  timeZone: "Time zone",
  timeZoneHelp: "It decides when a new day starts. If you change it, all your past days are counted again.",
  currency: "Currency",
  save: "Save",
  saved: "Saved.",
  wrongName: "Write a name of 1 to 60 characters.",
  wrongTimeZone: "Choose a time zone from the list.",
  owner: "Owner",
  member: "Member",
  you: "you",
  invited: "Invited, not here yet",
  remove: "Remove",
  addPerson: "Add a person",
  theirEmail: "Their e-mail",
  sendInvitation: "Send an invitation",
  invitationSent: "The invitation is sent. It works for 7 days.",
  tooMany: "Too many e-mails. Wait 10 minutes, then try again.",
  onlyOwner: "Only the owner can add or remove a person.",
  failed: "Something went wrong. Please try again.",
};

const fr: typeof en = {
  loginTitle: "Connexion",
  email: "Votre e-mail",
  sendLink: "M’envoyer un lien",
  linkSent: "Si cette adresse a un compte, vous recevrez un lien dans quelques minutes. Il fonctionne pendant 15 minutes.",
  wrongEmail: "Ce n’est pas une adresse e-mail.",
  newHere: "Première visite ? Ouvrez Tadaboard dans votre interface Shopify.",
  confirm: (email) => `Se connecter avec ${email} ?`,
  oldLink: "Ce lien a déjà servi, ou il est trop ancien.",
  newLink: "Recevoir un nouveau lien",
  logout: "Se déconnecter",
  account: "Compte",
  team: "Équipe",
  accountName: "Nom du compte",
  timeZone: "Fuseau horaire",
  timeZoneHelp: "Il décide quand commence une nouvelle journée. Si vous le changez, tous les jours passés sont recalculés.",
  currency: "Devise",
  save: "Enregistrer",
  saved: "Enregistré.",
  wrongName: "Écrivez un nom de 1 à 60 caractères.",
  wrongTimeZone: "Choisissez un fuseau horaire dans la liste.",
  owner: "Propriétaire",
  member: "Membre",
  you: "vous",
  invited: "Invitation envoyée",
  remove: "Retirer",
  addPerson: "Ajouter une personne",
  theirEmail: "Son e-mail",
  sendInvitation: "Envoyer une invitation",
  invitationSent: "L’invitation est envoyée. Elle fonctionne pendant 7 jours.",
  tooMany: "Trop d’e-mails. Attendez 10 minutes, puis réessayez.",
  onlyOwner: "Seul le propriétaire peut ajouter ou retirer une personne.",
  failed: "Un problème est survenu. Réessayez.",
};

export const texts = { en, fr };
export type Texts = typeof en;
