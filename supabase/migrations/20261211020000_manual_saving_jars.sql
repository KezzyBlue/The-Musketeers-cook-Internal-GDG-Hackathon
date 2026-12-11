-- Standalone jars have no associated BNPL purchase.
ALTER TABLE public."goals"
  ALTER COLUMN "bnplCartId" DROP NOT NULL;
