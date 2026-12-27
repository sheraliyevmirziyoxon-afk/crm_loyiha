import type { Roles } from '../../generated/prisma/enums.js';

export type AccountType = 'staff' | 'creator';

/** Token ichida saqlanadigan ma'lumot: parol yoki shaxsiy ma'lumot qo'shilmaydi. */
export interface TokenPayload {
    id: number;
    type: AccountType;
}

/** AuthGuard bazadan o'qib, so'rovga biriktiradigan foydalanuvchi. */
export interface AuthUser {
    id: number;
    type: AccountType;
    role: Roles;
    /** superadmin uchun null */
    center_id: number | null;
    /** creator va superadmin uchun null */
    branch_id: number | null;
}

/** Yozuvni kim yaratganini to'g'ri ustunga yozadi. */
export function createdBy(user: AuthUser) {
    return user.type === 'creator'
        ? { created_by_creator: user.id }
        : { created_by: user.id };
}
