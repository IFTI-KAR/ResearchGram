export interface DayActivity {
  date: string;
  label: string;
  count: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  thisWeekCount: number;
  last7Days: DayActivity[];
}

export function localIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Compute current streak, longest streak, and 7-day reading counts from daily readDates map. */
export function computeReadingStats(
  readDates: Record<string, number>,
  todayIso = localIsoDate(),
): StreakStats {
  const activeDates = Object.entries(readDates)
    .filter(([, count]) => count > 0)
    .map(([iso]) => iso)
    .sort();
  const activeSet = new Set(activeDates);

  // Current streak: counts back from today (or yesterday if user hasn't read yet today)
  let currentStreak = 0;
  let cursor = activeSet.has(todayIso) ? todayIso : shiftIso(todayIso, -1);
  while (activeSet.has(cursor)) {
    currentStreak++;
    cursor = shiftIso(cursor, -1);
  }

  // Longest streak across all recorded dates
  let longestStreak = 0;
  let run = 0;
  let prev = '';
  for (const iso of activeDates) {
    if (prev && shiftIso(prev, 1) === iso) run++;
    else run = 1;
    if (run > longestStreak) longestStreak = run;
    prev = iso;
  }

  // Last 7 days ending today
  const last7Days: DayActivity[] = [];
  let thisWeekCount = 0;
  for (let i = -6; i <= 0; i++) {
    const date = shiftIso(todayIso, i);
    const [y, m, d] = date.split('-').map(Number);
    const label = WEEKDAYS[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
    const count = readDates[date] ?? 0;
    thisWeekCount += count;
    last7Days.push({ date, label, count });
  }

  return { currentStreak, longestStreak, thisWeekCount, last7Days };
}
