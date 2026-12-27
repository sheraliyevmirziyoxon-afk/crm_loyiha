import type { Weekdays } from '../../generated/prisma/enums.js';

const MINUTES_IN_DAY = 24 * 60;

export interface Schedule {
    week_days: Weekdays[];
    /** "HH:mm" */
    start_time: string;
    start_date: Date;
    duration_minutes: number;
    duration_month: number;
}

export function toMinutes(time: string) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
}

/** Guruh tugaydigan sana (shu kunning o'zi kirmaydi). Oy oxiri keyingi oyga surilmaydi: 31-yanvar + 1 oy = 28-fevral. */
export function endDate({ start_date, duration_month }: Pick<Schedule, 'start_date' | 'duration_month'>) {
    const end = new Date(start_date);
    const day = end.getUTCDate();
    end.setUTCMonth(end.getUTCMonth() + duration_month);
    if (end.getUTCDate() !== day) {
        end.setUTCDate(0);
    }
    return end;
}

export function endsAfterMidnight({ start_time, duration_minutes }: Pick<Schedule, 'start_time' | 'duration_minutes'>) {
    return toMinutes(start_time) + duration_minutes > MINUTES_IN_DAY;
}

/** Ikki guruh bir vaqtga tushadimi: umumiy kun, kesishgan soat va kesishgan davr bo'lsa. Ketma-ket darslar to'qnashmaydi. */
export function overlaps(a: Schedule, b: Schedule) {
    const sameDay = a.week_days.some((day) => b.week_days.includes(day));
    const startA = toMinutes(a.start_time);
    const startB = toMinutes(b.start_time);
    const sameTime = startA < startB + b.duration_minutes && startB < startA + a.duration_minutes;
    const samePeriod = a.start_date < endDate(b) && b.start_date < endDate(a);
    return sameDay && sameTime && samePeriod;
}
