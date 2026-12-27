import type { Weekdays } from '../../generated/prisma/enums.js';

const MINUTES_IN_DAY = 24 * 60;
/** Date.getUTCDay() tartibida */
const DAYS: Weekdays[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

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

/** Ikki guruh bir vaqtga tushadimi: soatlari kesishsa va ikkalasi ham davom etayotgan davrda umumiy dars kuni bo'lsa. */
export function overlaps(a: Schedule, b: Schedule) {
    const startA = toMinutes(a.start_time);
    const startB = toMinutes(b.start_time);
    const sameTime = startA < startB + b.duration_minutes && startB < startA + a.duration_minutes;
    return sameTime && hasSharedDay(a, b);
}

function hasSharedDay(a: Schedule, b: Schedule) {
    const day = new Date(Math.max(a.start_date.getTime(), b.start_date.getTime()));
    const end = Math.min(endDate(a).getTime(), endDate(b).getTime());
    for (let i = 0; i < 7 && day.getTime() < end; i++) {
        const name = DAYS[day.getUTCDay()];
        if (a.week_days.includes(name) && b.week_days.includes(name)) {
            return true;
        }
        day.setUTCDate(day.getUTCDate() + 1);
    }
    return false;
}
