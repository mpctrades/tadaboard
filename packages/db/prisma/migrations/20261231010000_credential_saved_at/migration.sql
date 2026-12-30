-- When the store was last connected. An older "uninstalled" message is then ignored.
ALTER TABLE "credential" ADD COLUMN "savedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
