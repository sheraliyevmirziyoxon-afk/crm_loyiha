-- Eski API telefonni yozilganicha saqlagan ("+998 90 123 45 67", "901234567"). Endi hammasi +998901234567 ko'rinishida
-- qidiriladi, shuning uchun eski yozuvlar ham shu ko'rinishga keltiriladi (qoida: normalizePhone).
CREATE FUNCTION pg_temp.normalize_phone(phone TEXT) RETURNS TEXT AS $$
    SELECT CASE
        WHEN digits ~ '^[0-9]{9}$' THEN '+998' || digits
        WHEN digits ~ '^998[0-9]{9}$' THEN '+' || digits
        ELSE phone
    END
    FROM (SELECT regexp_replace(phone, '[[:space:]()+-]', '', 'g') AS digits) d
$$ LANGUAGE sql;

DO $$
DECLARE
    tbl TEXT;
    duplicates TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['Creators', 'Staff', 'Teachers', 'Students'] LOOP
        EXECUTE format(
            'SELECT string_agg(phone, '', '') FROM (
                SELECT pg_temp.normalize_phone(phone) AS phone FROM %I WHERE status <> ''delete'' GROUP BY 1 HAVING count(*) > 1
            ) d', tbl) INTO duplicates;
        IF duplicates IS NOT NULL THEN
            RAISE EXCEPTION '% jadvalida bitta telefon har xil ko''rinishda takrorlangan, avval ularni o''zgartiring: %', tbl, duplicates;
        END IF;
    END LOOP;
    FOREACH tbl IN ARRAY ARRAY['Creators', 'Branches', 'Staff', 'Teachers', 'Students'] LOOP
        EXECUTE format('UPDATE %I SET phone = pg_temp.normalize_phone(phone) WHERE phone <> pg_temp.normalize_phone(phone)', tbl);
    END LOOP;
END $$;
