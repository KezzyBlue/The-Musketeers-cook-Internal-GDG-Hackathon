-- A purchased jar stays visible as closed; its deposit history remains intact.
ALTER TABLE public."goals"
  ADD COLUMN IF NOT EXISTS "isClosed" BOOLEAN NOT NULL DEFAULT FALSE;
