import { endDate, endsAfterMidnight, overlaps, type Schedule } from './schedule.js';

const base: Schedule = {
    week_days: ['monday', 'wednesday'],
    start_time: '10:00',
    start_date: new Date('2030-01-07'),
    duration_minutes: 120,
    duration_month: 3,
};

describe('overlaps', () => {
    it.each<[string, Partial<Schedule>, boolean]>([
        ['xuddi shu vaqt', {}, true],
        ['dars ichida boshlansa', { start_time: '11:59' }, true],
        ['oldinroq boshlanib, ustiga tushsa', { start_time: '08:01' }, true],
        ['tugashi bilan boshlansa', { start_time: '12:00' }, false],
        ['boshlanishiga tugasa', { start_time: '08:00' }, false],
        ['boshqa kunlar', { week_days: ['tuesday'] }, false],
        ['bitta umumiy kun', { week_days: ['wednesday', 'friday'] }, true],
        ['birinchi guruh tugagach boshlansa', { start_date: new Date('2030-04-07') }, false],
        ['oxirgi umumiy dars kunida boshlansa', { start_date: new Date('2030-04-03') }, true],
        ["davrlar kesishsa ham, unda dars kuni bo'lmasa", { start_date: new Date('2030-04-06') }, false],
    ])('%s', (_name, change, expected) => {
        const other = { ...base, ...change };
        expect(overlaps(base, other)).toBe(expected);
        expect(overlaps(other, base)).toBe(expected);
    });
});

it('oy oxiri keyingi oyga surilmaydi', () => {
    const end = endDate({ start_date: new Date('2030-01-31'), duration_month: 1 });
    expect(end.toISOString()).toBe('2030-02-28T00:00:00.000Z');
});

it('yarim tundan keyin tugaydigan dars aniqlanadi', () => {
    expect(endsAfterMidnight({ start_time: '22:00', duration_minutes: 120 })).toBe(false);
    expect(endsAfterMidnight({ start_time: '22:01', duration_minutes: 120 })).toBe(true);
});
