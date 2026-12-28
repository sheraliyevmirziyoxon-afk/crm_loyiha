-- Yangi hisoblarda email va jins API'da majburiy. Eski yozuvlarda bu ma'lumot yo'q,
-- shuning uchun ustunlar bo'sh qolishi mumkin: egasi profilida to'ldiradi.
ALTER TABLE "Creators" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "Creators" ADD COLUMN IF NOT EXISTS "gender" "Gender";
ALTER TABLE "Creators" ADD COLUMN IF NOT EXISTS "photo" TEXT;
ALTER TABLE "Staff" ADD COLUMN IF NOT EXISTS "gender" "Gender";
