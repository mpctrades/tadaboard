-- An order in a currency we cannot convert yet is stored without a display amount, and does not count.
ALTER TABLE "order" ALTER COLUMN "displayAmount" DROP NOT NULL;
ALTER TABLE "refund" ALTER COLUMN "displayAmount" DROP NOT NULL;
