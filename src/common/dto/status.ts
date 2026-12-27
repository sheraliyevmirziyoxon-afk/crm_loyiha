/**
 * Yozuv holati: active -> (DELETE) -> inactive, ya'ni arxiv -> (yana DELETE) -> delete.
 * Arxivdan tiklash mumkin. `delete` bazada faqat ma'lumot uchun qoladi, API'da ko'rinmaydi.
 */
export type VisibleStatus = 'active' | 'inactive';

/** API'da ko'rinadigan yozuvlar: faol va arxivdagilar. */
export const NOT_DELETED = { status: { not: 'delete' } } as const;

/** DELETE so'rovidan keyingi holat. */
export function removedStatus(current: string) {
    return current === 'inactive' ? ('delete' as const) : ('inactive' as const);
}

export function removedMessage(label: string, status: 'inactive' | 'delete') {
    return status === 'delete' ? `${label} deleted` : `${label} moved to archive`;
}

export function notFoundMessage(label: string, status?: VisibleStatus) {
    return status === 'inactive' ? `${label} not found in archive` : `${label} not found`;
}
