-- A login link can also add a store to the account of its owner.
ALTER TABLE "login_link" ADD COLUMN "storeId" UUID;
ALTER TABLE "login_link" ADD CONSTRAINT "login_link_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
