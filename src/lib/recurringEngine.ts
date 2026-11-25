import { PendingOccurrence, RecurringItem } from '../types';

export function formatOrdinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function startOfLocalDay(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function toCycleKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return startOfLocalDay();
  return new Date(y, m - 1, d);
}

export function getClampedDate(year: number, monthIndex: number, day: number): Date {
  const lastDayOfMonth = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(Math.max(1, day), lastDayOfMonth));
}

export function diffCalendarDays(later: Date, earlier: Date): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  const a = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());
  const b = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  return Math.round((a - b) / msPerDay);
}

export function isItemCompleted(item: RecurringItem, today: Date = startOfLocalDay()): boolean {
  if (!item.isActive) return true;
  if (
    item.durationType === 'fixed_count' &&
    item.totalOccurrences &&
    item.completedOccurrences >= item.totalOccurrences
  ) {
    return true;
  }
  if (item.recurrence === 'one_time' && item.paidCycles.length > 0) {
    return true;
  }
  if (item.durationType === 'until_date' && item.endDate) {
    const end = parseLocalDate(item.endDate);
    if (diffCalendarDays(today, end) > 31 && getDueOccurrencesForItem(item, today).length === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Generates occurrence dates around the current cycle for an item so we can
 * accurately detect overdue, due-today, and upcoming dates.
 */
function getCandidateOccurrences(item: RecurringItem, today: Date): Date[] {
  const start = parseLocalDate(item.startDate || toCycleKey(today));
  const end =
    item.durationType === 'until_date' && item.endDate
      ? parseLocalDate(item.endDate)
      : null;

  const results: Date[] = [];
  const withinBounds = (d: Date) => {
    if (diffCalendarDays(d, start) < 0) return false;
    if (end && diffCalendarDays(d, end) > 0) return false;
    return true;
  };

  if (item.recurrence === 'one_time') {
    results.push(start);
    return results;
  }

  if (item.recurrence === 'monthly' || item.recurrence === 'semi_monthly') {
    const days =
      item.recurrence === 'semi_monthly' && item.secondDueDay
        ? Array.from(new Set([item.dueDay, item.secondDueDay])).sort((a, b) => a - b)
        : [item.dueDay];

    // Check previous month, current month, and next month
    for (let offset = -1; offset <= 1; offset++) {
      const targetYear = today.getFullYear();
      const targetMonth = today.getMonth() + offset;
      const base = new Date(targetYear, targetMonth, 1);
      for (const day of days) {
        const occ = getClampedDate(base.getFullYear(), base.getMonth(), day);
        if (withinBounds(occ)) {
          results.push(occ);
        }
      }
    }
    return results.sort((a, b) => a.getTime() - b.getTime());
  }

  if (item.recurrence === 'weekly') {
    // Walk up to last 4 weeks + next week anchored on start's day of week
    const startDow = start.getDay();
    const todayDow = today.getDay();
    const deltaToThisWeek = startDow - todayDow;
    const thisWeekDate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + deltaToThisWeek
    );
    for (let w = -2; w <= 1; w++) {
      const occ = new Date(
        thisWeekDate.getFullYear(),
        thisWeekDate.getMonth(),
        thisWeekDate.getDate() + w * 7
      );
      if (withinBounds(occ)) results.push(occ);
    }
    return results.sort((a, b) => a.getTime() - b.getTime());
  }

  if (item.recurrence === 'quarterly') {
    // Step 3 months from startDate until after today + 3 months
    let cursorMonth = start.getMonth();
    let cursorYear = start.getFullYear();
    for (let i = 0; i < 60; i++) {
      const occ = getClampedDate(cursorYear, cursorMonth, item.dueDay);
      const diff = diffCalendarDays(occ, today);
      if (diff >= -90 && diff <= 95 && withinBounds(occ)) {
        results.push(occ);
      }
      if (diff > 95) break;
      cursorMonth += 3;
    }
    return results;
  }

  if (item.recurrence === 'yearly') {
    for (let yr = today.getFullYear() - 1; yr <= today.getFullYear() + 1; yr++) {
      const occ = getClampedDate(yr, start.getMonth(), item.dueDay);
      if (withinBounds(occ)) results.push(occ);
    }
    return results;
  }

  return results;
}

/**
 * Returns unconfirmed occurrences for a single item whose due date is today or has passed.
 */
export function getDueOccurrencesForItem(
  item: RecurringItem,
  today: Date = startOfLocalDay()
): PendingOccurrence[] {
  if (!item.isActive) return [];
  if (
    item.durationType === 'fixed_count' &&
    item.totalOccurrences &&
    item.completedOccurrences >= item.totalOccurrences
  ) {
    return [];
  }

  const paidSet = new Set(item.paidCycles || []);
  const skippedSet = new Set(item.skippedCycles || []);
  const candidates = getCandidateOccurrences(item, today);

  // Only consider due dates that are <= today and within the last 45 days (avoids ancient clutter)
  const pending: PendingOccurrence[] = [];
  for (const dueDate of candidates) {
    const daysPastDue = diffCalendarDays(today, dueDate);
    if (daysPastDue < 0 || daysPastDue > 45) continue;
    const key = toCycleKey(dueDate);
    if (paidSet.has(key) || skippedSet.has(key)) continue;
    pending.push({
      item,
      cycleKey: key,
      dueDate,
      daysPastDue,
    });
  }

  return pending;
}

/**
 * Returns ALL due-today or overdue unconfirmed occurrences across all recurring items.
 */
export function getAllPendingOccurrences(
  items: RecurringItem[],
  today: Date = startOfLocalDay()
): PendingOccurrence[] {
  const all: PendingOccurrence[] = [];
  for (const item of items) {
    all.push(...getDueOccurrencesForItem(item, today));
  }
  // Expenses first, then most overdue first
  return all.sort((a, b) => {
    if (a.item.kind !== b.item.kind) {
      return a.item.kind === 'expense' ? -1 : 1;
    }
    return b.daysPastDue - a.daysPastDue;
  });
}

export interface CycleDisplayStatus {
  state: 'completed' | 'paid' | 'overdue' | 'due_today' | 'upcoming' | 'skipped';
  label: string;
  activeCycleKey: string;
  activeDueDate: Date | null;
}

export function getCycleDisplayStatus(
  item: RecurringItem,
  today: Date = startOfLocalDay()
): CycleDisplayStatus {
  if (isItemCompleted(item, today)) {
    return {
      state: 'completed',
      label: 'Completed',
      activeCycleKey: item.paidCycles[item.paidCycles.length - 1] || item.startDate,
      activeDueDate: null,
    };
  }

  // First check if there is an unconfirmed due/overdue occurrence
  const dueList = getDueOccurrencesForItem(item, today);
  if (dueList.length > 0) {
    const latest = dueList[dueList.length - 1];
    if (latest.daysPastDue === 0) {
      return {
        state: 'due_today',
        label: 'Due Today',
        activeCycleKey: latest.cycleKey,
        activeDueDate: latest.dueDate,
      };
    }
    return {
      state: 'overdue',
      label: `Overdue ${latest.daysPastDue}d`,
      activeCycleKey: latest.cycleKey,
      activeDueDate: latest.dueDate,
    };
  }

  // Check current month's cycle status (paid/skipped/upcoming)
  const candidates = getCandidateOccurrences(item, today);
  const paidSet = new Set(item.paidCycles || []);
  const skippedSet = new Set(item.skippedCycles || []);

  // Look for current month's paid cycle first
  const currentMonthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const thisMonthCandidates = candidates.filter((d) => toCycleKey(d).startsWith(currentMonthStr));

  // If there's an upcoming date in this month, show upcoming unless earlier ones in this month are all paid
  const nextUpcoming = candidates.find((d) => diffCalendarDays(d, today) > 0);
  const paidThisMonth = thisMonthCandidates.find((d) => paidSet.has(toCycleKey(d)));
  const skippedThisMonth = thisMonthCandidates.find((d) => skippedSet.has(toCycleKey(d)));

  // If all occurrences in this month are paid
  if (
    thisMonthCandidates.length > 0 &&
    thisMonthCandidates.every((d) => paidSet.has(toCycleKey(d)))
  ) {
    const lastPaid = thisMonthCandidates[thisMonthCandidates.length - 1];
    return {
      state: 'paid',
      label: item.kind === 'income' ? 'Received' : 'Paid',
      activeCycleKey: toCycleKey(lastPaid),
      activeDueDate: lastPaid,
    };
  }

  if (nextUpcoming) {
    const daysUntil = diffCalendarDays(nextUpcoming, today);
    return {
      state: 'upcoming',
      label: daysUntil === 1 ? 'Due Tomorrow' : `In ${daysUntil} days`,
      activeCycleKey: toCycleKey(nextUpcoming),
      activeDueDate: nextUpcoming,
    };
  }

  if (paidThisMonth) {
    return {
      state: 'paid',
      label: item.kind === 'income' ? 'Received' : 'Paid',
      activeCycleKey: toCycleKey(paidThisMonth),
      activeDueDate: paidThisMonth,
    };
  }

  if (skippedThisMonth) {
    return {
      state: 'skipped',
      label: 'Skipped',
      activeCycleKey: toCycleKey(skippedThisMonth),
      activeDueDate: skippedThisMonth,
    };
  }

  return {
    state: 'upcoming',
    label: 'Scheduled',
    activeCycleKey: item.startDate,
    activeDueDate: parseLocalDate(item.startDate),
  };
}

export function describeDueSchedule(item: RecurringItem): string {
  const shortMonthDay = (d: Date) =>
    new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);

  if (item.recurrence === 'one_time') {
    const d = parseLocalDate(item.startDate);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d);
  }

  // If fixed_count is 2 or 3 on monthly schedule (like "Dec 28 and Jan 28"), display exact dates!
  if (
    item.recurrence === 'monthly' &&
    item.durationType === 'fixed_count' &&
    item.totalOccurrences &&
    item.totalOccurrences >= 2 &&
    item.totalOccurrences <= 3
  ) {
    const start = parseLocalDate(item.startDate);
    const dates: string[] = [];
    for (let i = 0; i < item.totalOccurrences; i++) {
      const occ = getClampedDate(start.getFullYear(), start.getMonth() + i, item.dueDay);
      dates.push(shortMonthDay(occ));
    }
    return dates.join(' & ');
  }

  if (item.recurrence === 'semi_monthly' && item.secondDueDay) {
    const [d1, d2] = [item.dueDay, item.secondDueDay].sort((a, b) => a - b);
    return `${formatOrdinal(d1)} & ${formatOrdinal(d2)} of the month`;
  }

  if (item.recurrence === 'weekly') {
    const d = parseLocalDate(item.startDate);
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(d);
    return `Every ${weekday}`;
  }

  if (item.recurrence === 'quarterly') {
    return `${formatOrdinal(item.dueDay)} (Quarterly)`;
  }

  if (item.recurrence === 'yearly') {
    const d = parseLocalDate(item.startDate);
    return `${shortMonthDay(d)} (Yearly)`;
  }

  return `${formatOrdinal(item.dueDay)} of the month`;
}

export function describeDuration(item: RecurringItem): string {
  const freqLabel: Record<RecurringItem['recurrence'], string> = {
    monthly: 'Monthly',
    semi_monthly: 'Semi-Monthly',
    weekly: 'Weekly',
    quarterly: 'Quarterly',
    yearly: 'Yearly',
    one_time: 'One-Time',
  };

  const base = freqLabel[item.recurrence];
  if (item.recurrence === 'one_time') return base;

  if (item.durationType === 'fixed_count' && item.totalOccurrences) {
    return `${base} • ${item.completedOccurrences}/${item.totalOccurrences} paid`;
  }

  if (item.durationType === 'until_date' && item.endDate) {
    const end = parseLocalDate(item.endDate);
    const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(end);
    return `${base} • Until ${fmt}`;
  }

  return `${base} • Ongoing`;
}

export function formatRecurringAmount(item: RecurringItem): string {
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(n);

  if (item.amountMax && item.amountMax > item.amount) {
    return `${fmt(item.amount)} – ${fmt(item.amountMax)}`;
  }
  return fmt(item.amount);
}

export interface ProjectedOccurrence {
  item: RecurringItem;
  cycleKey: string; // YYYY-MM-DD
  dueDate: Date;
  occurrenceNumber: number; // 1-based installment index
  state: 'paid' | 'skipped' | 'overdue' | 'due_today' | 'upcoming';
  statusLabel: string;
  daysPastDue: number;
}

/**
 * Projects all occurrences of a single RecurringItem (monthly, semi-monthly,
 * weekly, quarterly, yearly, or one-time) that fall within [rangeStart, rangeEnd],
 * strictly honoring startDate, fixed_count installment limits, and until_date end bounds.
 */
export function getItemOccurrencesInRange(
  item: RecurringItem,
  rangeStart: Date,
  rangeEnd: Date,
  today: Date = startOfLocalDay()
): ProjectedOccurrence[] {
  if (!item.isActive) return [];

  const start = parseLocalDate(item.startDate || toCycleKey(today));
  const endBound =
    item.durationType === 'until_date' && item.endDate
      ? parseLocalDate(item.endDate)
      : null;
  const maxCount =
    item.recurrence === 'one_time'
      ? 1
      : item.durationType === 'fixed_count' && item.totalOccurrences
      ? item.totalOccurrences
      : null;

  // Effective upper date we ever need to walk to
  const walkLimit =
    endBound && diffCalendarDays(endBound, rangeEnd) < 0 ? endBound : rangeEnd;

  if (diffCalendarDays(start, walkLimit) > 0) {
    return [];
  }

  const paidSet = new Set(item.paidCycles || []);
  const skippedSet = new Set(item.skippedCycles || []);
  const rawDates: Date[] = [];

  if (item.recurrence === 'one_time') {
    rawDates.push(start);
  } else if (item.recurrence === 'monthly' || item.recurrence === 'semi_monthly') {
    const days =
      item.recurrence === 'semi_monthly' && item.secondDueDay
        ? Array.from(new Set([item.dueDay, item.secondDueDay])).sort((a, b) => a - b)
        : [item.dueDay];

    // If fixed_count, we MUST count from startDate so we stop at exact totalOccurrences.
    // Otherwise (ongoing / until_date), we can jump straight to rangeStart's month for speed!
    let cursorYear = maxCount ? start.getFullYear() : Math.max(start.getFullYear(), rangeStart.getFullYear());
    let cursorMonth = maxCount
      ? start.getMonth()
      : cursorYear === start.getFullYear()
      ? Math.max(start.getMonth(), rangeStart.getMonth())
      : rangeStart.getMonth();

    // Ensure cursor is not after rangeStart if start was earlier in same year
    if (!maxCount) {
      const startYM = start.getFullYear() * 12 + start.getMonth();
      const rangeYM = rangeStart.getFullYear() * 12 + rangeStart.getMonth();
      const chosenYM = Math.max(startYM, rangeYM);
      cursorYear = Math.floor(chosenYM / 12);
      cursorMonth = chosenYM % 12;
    }

    let generatedCount = 0;
    for (let guard = 0; guard < 600; guard++) {
      const base = new Date(cursorYear, cursorMonth, 1);
      if (diffCalendarDays(base, walkLimit) > 31) break;

      for (const day of days) {
        const occ = getClampedDate(base.getFullYear(), base.getMonth(), day);
        if (diffCalendarDays(occ, start) < 0) continue;
        if (diffCalendarDays(occ, walkLimit) > 0) continue;

        generatedCount++;
        if (maxCount && generatedCount > maxCount) break;
        rawDates.push(occ);
      }

      if (maxCount && generatedCount >= maxCount) break;
      cursorMonth += 1;
    }
  } else if (item.recurrence === 'weekly') {
    let occ = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    let generatedCount = 0;

    if (!maxCount && diffCalendarDays(rangeStart, occ) > 7) {
      const weeksToSkip = Math.floor(diffCalendarDays(rangeStart, occ) / 7);
      occ = new Date(occ.getFullYear(), occ.getMonth(), occ.getDate() + weeksToSkip * 7);
    }

    for (let guard = 0; guard < 600; guard++) {
      if (diffCalendarDays(occ, walkLimit) > 0) break;
      generatedCount++;
      if (maxCount && generatedCount > maxCount) break;
      rawDates.push(occ);
      occ = new Date(occ.getFullYear(), occ.getMonth(), occ.getDate() + 7);
    }
  } else if (item.recurrence === 'quarterly') {
    let cursorYear = start.getFullYear();
    let cursorMonth = start.getMonth();
    let generatedCount = 0;

    for (let guard = 0; guard < 240; guard++) {
      const occ = getClampedDate(cursorYear, cursorMonth, item.dueDay);
      if (diffCalendarDays(occ, walkLimit) > 0) break;
      if (diffCalendarDays(occ, start) >= 0) {
        generatedCount++;
        if (maxCount && generatedCount > maxCount) break;
        rawDates.push(occ);
      }
      cursorMonth += 3;
    }
  } else if (item.recurrence === 'yearly') {
    let cursorYear = start.getFullYear();
    let generatedCount = 0;

    for (let guard = 0; guard < 80; guard++) {
      const occ = getClampedDate(cursorYear, start.getMonth(), item.dueDay);
      if (diffCalendarDays(occ, walkLimit) > 0) break;
      if (diffCalendarDays(occ, start) >= 0) {
        generatedCount++;
        if (maxCount && generatedCount > maxCount) break;
        rawDates.push(occ);
      }
      cursorYear += 1;
    }
  }

  const results: ProjectedOccurrence[] = [];
  rawDates.forEach((dueDate, idx) => {
    if (diffCalendarDays(dueDate, rangeStart) < 0 || diffCalendarDays(dueDate, rangeEnd) > 0) {
      return;
    }

    const cycleKey = toCycleKey(dueDate);
    const daysPastDue = diffCalendarDays(today, dueDate);

    let state: ProjectedOccurrence['state'];
    let statusLabel: string;

    if (paidSet.has(cycleKey)) {
      state = 'paid';
      statusLabel = item.kind === 'income' ? 'Received' : 'Paid';
    } else if (skippedSet.has(cycleKey)) {
      state = 'skipped';
      statusLabel = 'Skipped';
    } else if (daysPastDue === 0) {
      state = 'due_today';
      statusLabel = 'Due Today';
    } else if (daysPastDue > 0) {
      state = 'overdue';
      statusLabel = `Overdue ${daysPastDue}d`;
    } else {
      state = 'upcoming';
      const daysUntil = Math.abs(daysPastDue);
      statusLabel = daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`;
    }

    results.push({
      item,
      cycleKey,
      dueDate,
      occurrenceNumber: idx + 1,
      state,
      statusLabel,
      daysPastDue: Math.max(0, daysPastDue),
    });
  });

  return results;
}

/**
 * Projects all occurrences across a list of RecurringItems for [rangeStart, rangeEnd],
 * sorted chronologically by due date.
 */
export function getOccurrencesInDateRange(
  items: RecurringItem[],
  rangeStart: Date,
  rangeEnd: Date,
  today: Date = startOfLocalDay()
): ProjectedOccurrence[] {
  const all: ProjectedOccurrence[] = [];
  for (const item of items) {
    all.push(...getItemOccurrencesInRange(item, rangeStart, rangeEnd, today));
  }
  return all.sort((a, b) => {
    const timeDiff = a.dueDate.getTime() - b.dueDate.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.item.name.localeCompare(b.item.name);
  });
}

