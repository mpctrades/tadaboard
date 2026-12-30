-- When the safety check last read all the recent orders of this store.
ALTER TABLE "store" ADD COLUMN "checkedAt" TIMESTAMPTZ(3);
