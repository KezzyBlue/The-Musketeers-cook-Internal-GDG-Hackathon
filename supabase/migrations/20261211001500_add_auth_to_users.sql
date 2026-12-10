-- Thêm cột passwordHash và unique index cho email trên bảng users
ALTER TABLE public."users"
  ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "idxUsersEmailUnique"
  ON public."users" (LOWER("email"));
