-- Fields collected by the account and onboarding screens.
ALTER TABLE public."users"
  ADD COLUMN IF NOT EXISTS "phone_number" TEXT,
  ADD COLUMN IF NOT EXISTS "onboarded" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS "expectedIncomes" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "fixedExpenseItems" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- These receipt fields are optional in the API contract and manual-entry forms.
ALTER TABLE public."expense"
  ADD COLUMN IF NOT EXISTS "merchant" TEXT,
  ALTER COLUMN "transactionTime" DROP NOT NULL;

ALTER TABLE public."income"
  ALTER COLUMN "sender" DROP NOT NULL,
  ALTER COLUMN "transactionTime" DROP NOT NULL;
