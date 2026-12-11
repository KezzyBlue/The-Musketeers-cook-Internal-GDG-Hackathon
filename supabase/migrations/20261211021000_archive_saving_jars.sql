-- Keep deposit history when a user removes a jar from their active list.
ALTER TABLE public."goals"
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT FALSE;
