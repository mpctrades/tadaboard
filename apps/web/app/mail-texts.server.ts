// The texts of our e-mails, in English and French.
export const mailTexts = {
  en: {
    login: {
      subject: "Your Tadaboard login link",
      text: (link: string) => `Click this link to log in. It works once, for 15 minutes:\n${link}\n\nYou did not ask for it? Then do nothing.`,
    },
    invitation: {
      subject: "Join your team on Tadaboard",
      text: (link: string) => `You are invited to a team on Tadaboard. This link works once, for 7 days:\n${link}`,
    },
    addStore: {
      subject: "Add a store to your Tadaboard account",
      text: (link: string) => `Click this link to add the store to your account. It works once, for 15 minutes:\n${link}\n\nYou did not ask for it? Then do nothing.`,
    },
    otherAccount: {
      subject: "Your Tadaboard account",
      text: "This e-mail address is already in the team of another Tadaboard account. Ask its owner to add this store, or choose another address.",
    },
  },
  fr: {
    login: {
      subject: "Votre lien de connexion Tadaboard",
      text: (link: string) => `Cliquez sur ce lien pour vous connecter. Il fonctionne une fois, pendant 15 minutes :\n${link}\n\nVous n’avez rien demandé ? Alors ne faites rien.`,
    },
    invitation: {
      subject: "Rejoignez votre équipe sur Tadaboard",
      text: (link: string) => `Vous êtes invité dans une équipe sur Tadaboard. Ce lien fonctionne une fois, pendant 7 jours :\n${link}`,
    },
    addStore: {
      subject: "Ajouter une boutique à votre compte Tadaboard",
      text: (link: string) => `Cliquez sur ce lien pour ajouter la boutique à votre compte. Il fonctionne une fois, pendant 15 minutes :\n${link}\n\nVous n’avez rien demandé ? Alors ne faites rien.`,
    },
    otherAccount: {
      subject: "Votre compte Tadaboard",
      text: "Cette adresse e-mail est déjà dans l’équipe d’un autre compte Tadaboard. Demandez à son propriétaire d’ajouter cette boutique, ou choisissez une autre adresse.",
    },
  },
};
