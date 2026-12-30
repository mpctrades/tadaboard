-- Login by e-mail link: the links we sent, and the browsers that are logged in.
CREATE TABLE "login_link" (
    "tokenHash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "accountId" UUID,
    "role" "Role",
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "login_link_pkey" PRIMARY KEY ("tokenHash")
);
CREATE INDEX "login_link_accountId_idx" ON "login_link"("accountId");
CREATE INDEX "login_link_email_idx" ON "login_link"("email");
ALTER TABLE "login_link" ADD CONSTRAINT "login_link_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "session" (
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "session_pkey" PRIMARY KEY ("tokenHash")
);
CREATE INDEX "session_userId_idx" ON "session"("userId");
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
