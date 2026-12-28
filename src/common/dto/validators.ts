import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsEmail, IsEnum, IsInt, IsNotEmpty, IsPhoneNumber, IsPositive, IsString, Max, MaxLength, MinLength, ValidateBy } from 'class-validator';
import { Gender } from '../../generated/prisma/enums.js';

const MAX_INT = 2_147_483_647;

/** Faqat son yozilgan matnni songa aylantiradi: "" va false 0 bo'lib qolmaydi, validatsiyadan o'tmaydi. */
export const ToNumber = () =>
    Transform(({ value }) => (typeof value === 'string' && value.trim() ? Number(value) : value));

/** Bo'sh joylardan tozalangan, bo'sh bo'lmagan matn. */
export const Text = (max = 100, min = 1, example?: string) =>
    applyDecorators(
        ApiProperty({ example }),
        Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
        IsString(),
        IsNotEmpty(),
        MinLength(min),
        MaxLength(max),
    );

/** "901234567" va "+998 90 123-45-67" bitta ko'rinishga keladi, aks holda takroriy raqam o'tib ketadi. */
export function normalizePhone(value: unknown) {
    if (typeof value !== 'string') {
        return value;
    }
    const digits = value.replace(/[\s()+-]/g, '');
    if (/^\d{9}$/.test(digits)) {
        return `+998${digits}`;
    }
    return /^998\d{9}$/.test(digits) ? `+${digits}` : value;
}

export const UzPhone = () =>
    applyDecorators(
        ApiProperty({ example: '+998901234567' }),
        Transform(({ value }) => normalizePhone(value)),
        IsPhoneNumber('UZ'),
    );

export const Email = () =>
    applyDecorators(
        ApiProperty({ example: 'user@example.com' }),
        Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)),
        IsEmail(),
    );

export const GenderField = () => applyDecorators(ApiProperty({ enum: Gender }), IsEnum(Gender));

export const Password = () =>
    applyDecorators(ApiProperty({ minLength: 8 }), IsString(), MinLength(8), MaxLength(64));

export const Id = () =>
    applyDecorators(ApiProperty({ example: 1 }), ToNumber(), IsInt(), IsPositive(), Max(MAX_INT));

/** [1,2] ham, multipart'dagi "1,2" ham qabul qilinadi. */
export const IdList = () =>
    applyDecorators(
        ApiProperty({ type: [Number], example: [1, 2] }),
        Transform(({ value }) => {
            if (value === undefined || value === null || value === '') {
                return undefined;
            }
            const list = Array.isArray(value) ? value : String(value).split(',');
            return list.map((item) => (typeof item === 'string' && item.trim() ? Number(item) : item));
        }),
        IsArray(),
        ArrayUnique(),
        ArrayMaxSize(200),
        IsInt({ each: true }),
        IsPositive({ each: true }),
        Max(MAX_INT, { each: true }),
    );

function isCalendarDate(value: unknown) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(value);
    // 2000-02-31 kabi mavjud bo'lmagan sanalar boshqa kunga surilib ketadi
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export const CalendarDate = (example = '2027-01-15') =>
    applyDecorators(
        ApiProperty({ example, format: 'date', type: String }),
        ValidateBy({
            name: 'isCalendarDate',
            validator: {
                validate: isCalendarDate,
                defaultMessage: (args) => `${args?.property} must be a valid date in YYYY-MM-DD format`,
            },
        }),
    );

export const Birthdate = () =>
    applyDecorators(
        CalendarDate('2000-01-31'),
        ValidateBy({
            name: 'isBirthdate',
            validator: {
                validate: (value) =>
                    !isCalendarDate(value) || (value >= '1900-01-01' && new Date(value) < new Date()),
                defaultMessage: (args) => `${args?.property} must be a past date`,
            },
        }),
    );
