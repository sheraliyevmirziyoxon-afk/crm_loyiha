-- Bu migratsiya ikki xil holatdagi bazada ham ishlaydi:
--   1) faqat oldingi migratsiyalar qo'llangan baza,
--   2) schema `prisma db push` bilan yangilangan baza.
-- Shu sabab har bir qadam avval joriy holatni tekshiradi va mavjud ma'lumot saqlanadi.

CREATE FUNCTION pg_temp.rename_column(tbl TEXT, old_name TEXT, new_name TEXT) RETURNS VOID AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = tbl AND column_name = old_name
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = tbl AND column_name = new_name
    ) THEN
        EXECUTE format('ALTER TABLE %I RENAME COLUMN %I TO %I', tbl, old_name, new_name);
    END IF;
END $$ LANGUAGE plpgsql;

-- 1. Ustun nomlarini to'g'rilash
SELECT pg_temp.rename_column('centers', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Creators', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Branches', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Staff', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Rooms', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Courses', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Teachers', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Groups', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('TeachersGroup', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Students', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('GroupStudents', 'update_at', 'updated_at');
SELECT pg_temp.rename_column('Branches', 'adress', 'address');
SELECT pg_temp.rename_column('Teachers', 'birthdata', 'birthdate');
SELECT pg_temp.rename_column('Students', 'birthdata', 'birthdate');

-- 2. Dars davomiyligi endi daqiqada. Eski ustundagi 24 gacha bo'lgan qiymat soat deb olinadi. Dars 24 soatdan
--    uzun bo'lolmaydi, demak undan kattasi daqiqada yozilgan (masalan 90). Ustun allaqachon daqiqada bo'lsa, tegilmaydi.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'Courses' AND column_name = 'duration_hours'
    ) THEN
        ALTER TABLE "Courses" RENAME COLUMN "duration_hours" TO "duration_minutes";
        UPDATE "Courses" SET "duration_minutes" = "duration_minutes" * 60 WHERE "duration_minutes" <= 24;
    END IF;
END $$;

-- 3. Yetishmayotgan ustunlar
ALTER TABLE "Teachers" ADD COLUMN IF NOT EXISTS "fullname" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Teachers" ALTER COLUMN "fullname" DROP DEFAULT;
ALTER TABLE "Students" ADD COLUMN IF NOT EXISTS "fullname" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Students" ALTER COLUMN "fullname" DROP DEFAULT;

-- 4. Kim yaratgani: xodim uchun created_by, creator uchun created_by_creator.
--    Eski Teachers.created_by Creators jadvaliga bog'langan edi, uni ko'chiramiz.
ALTER TABLE "Teachers" DROP CONSTRAINT IF EXISTS "Teachers_created_by_fkey";
SELECT pg_temp.rename_column('Teachers', 'created_by', 'created_by_creator');

ALTER TABLE "Courses" ADD COLUMN IF NOT EXISTS "created_by" INTEGER;
ALTER TABLE "Courses" ADD COLUMN IF NOT EXISTS "created_by_creator" INTEGER;
ALTER TABLE "Courses" ALTER COLUMN "created_by" DROP NOT NULL;
ALTER TABLE "Courses" ALTER COLUMN "created_by_creator" DROP NOT NULL;
ALTER TABLE "Courses" DROP CONSTRAINT IF EXISTS "Courses_created_by_fkey";
ALTER TABLE "Courses" ADD CONSTRAINT "Courses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Courses" DROP CONSTRAINT IF EXISTS "Courses_created_by_creator_fkey";
ALTER TABLE "Courses" ADD CONSTRAINT "Courses_created_by_creator_fkey" FOREIGN KEY ("created_by_creator") REFERENCES "Creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Teachers" ADD COLUMN IF NOT EXISTS "created_by" INTEGER;
ALTER TABLE "Teachers" ADD COLUMN IF NOT EXISTS "created_by_creator" INTEGER;
ALTER TABLE "Teachers" ALTER COLUMN "created_by" DROP NOT NULL;
ALTER TABLE "Teachers" ALTER COLUMN "created_by_creator" DROP NOT NULL;
ALTER TABLE "Teachers" DROP CONSTRAINT IF EXISTS "Teachers_created_by_fkey";
ALTER TABLE "Teachers" ADD CONSTRAINT "Teachers_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Teachers" DROP CONSTRAINT IF EXISTS "Teachers_created_by_creator_fkey";
ALTER TABLE "Teachers" ADD CONSTRAINT "Teachers_created_by_creator_fkey" FOREIGN KEY ("created_by_creator") REFERENCES "Creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Groups" ADD COLUMN IF NOT EXISTS "created_by" INTEGER;
ALTER TABLE "Groups" ADD COLUMN IF NOT EXISTS "created_by_creator" INTEGER;
ALTER TABLE "Groups" ALTER COLUMN "created_by" DROP NOT NULL;
ALTER TABLE "Groups" ALTER COLUMN "created_by_creator" DROP NOT NULL;
ALTER TABLE "Groups" DROP CONSTRAINT IF EXISTS "Groups_created_by_fkey";
ALTER TABLE "Groups" ADD CONSTRAINT "Groups_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Groups" DROP CONSTRAINT IF EXISTS "Groups_created_by_creator_fkey";
ALTER TABLE "Groups" ADD CONSTRAINT "Groups_created_by_creator_fkey" FOREIGN KEY ("created_by_creator") REFERENCES "Creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Students" ADD COLUMN IF NOT EXISTS "created_by" INTEGER;
ALTER TABLE "Students" ADD COLUMN IF NOT EXISTS "created_by_creator" INTEGER;
ALTER TABLE "Students" ALTER COLUMN "created_by" DROP NOT NULL;
ALTER TABLE "Students" ALTER COLUMN "created_by_creator" DROP NOT NULL;
ALTER TABLE "Students" DROP CONSTRAINT IF EXISTS "Students_created_by_fkey";
ALTER TABLE "Students" ADD CONSTRAINT "Students_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Students" DROP CONSTRAINT IF EXISTS "Students_created_by_creator_fkey";
ALTER TABLE "Students" ADD CONSTRAINT "Students_created_by_creator_fkey" FOREIGN KEY ("created_by_creator") REFERENCES "Creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Groups" DROP CONSTRAINT IF EXISTS "Groups_branch_id_fkey";
ALTER TABLE "Groups" ADD CONSTRAINT "Groups_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 5. Unikal indekslar
DROP INDEX IF EXISTS "Branches_name_key";
DROP INDEX IF EXISTS "Branches_phone_key";
DROP INDEX IF EXISTS "Staff_branch_id_phone_key";
DROP INDEX IF EXISTS "Courses_branch_id_id_key";
DROP INDEX IF EXISTS "Teachers_branch_id_phone_key";
DROP INDEX IF EXISTS "Students_branch_id_phone_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Branches_center_id_name_key" ON "Branches"("center_id", "name");
CREATE UNIQUE INDEX IF NOT EXISTS "Branches_name_phone_key" ON "Branches"("name", "phone");
DO $$
DECLARE duplicates TEXT;
BEGIN
    SELECT string_agg(phone, ', ') INTO duplicates FROM (SELECT phone FROM "Staff" GROUP BY phone HAVING count(*) > 1) d;
    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION 'Staff jadvalida takroriy telefonlar bor, avval ularni o''zgartiring: %', duplicates;
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "Staff_phone_key" ON "Staff"("phone");
-- Bitta filialdagi bir xil nomli kurslar: birinchisi qoladi, qolganlarining nomiga id qo'shiladi (guruhlari saqlanadi)
UPDATE "Courses" c SET "name" = c."name" || ' (' || c."id" || ')'
WHERE EXISTS (SELECT 1 FROM "Courses" o WHERE o."branch_id" = c."branch_id" AND o."name" = c."name" AND o."id" < c."id");
CREATE UNIQUE INDEX IF NOT EXISTS "Courses_branch_id_name_key" ON "Courses"("branch_id", "name");
