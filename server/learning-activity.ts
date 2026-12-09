export const activityDate = (timestamp: string | number | Date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(timestamp));

export function learningActivityDays(timestamps: string[], today = activityDate(Date.now())) {
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 364);
  const counts = new Map<string, number>();
  for (const timestamp of timestamps) {
    const day = activityDate(timestamp);
    counts.set(day, (counts.get(day) || 0) + 1);
  }
  return Array.from({ length: 365 }, (_, offset) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + offset);
    const key = date.toISOString().slice(0, 10);
    return { date: key, count: counts.get(key) || 0 };
  });
}

export function userActivityDays(events: Array<{ timestamp: string; userId: number }>, today = activityDate(Date.now())) {
  const days = learningActivityDays([], today);
  const usersByDay = new Map(days.map(day => [day.date, new Set<number>()]));
  const uniqueUsers = new Set<number>();
  for (const event of events) {
    const users = usersByDay.get(activityDate(event.timestamp));
    if (!users) continue;
    users.add(event.userId);
    uniqueUsers.add(event.userId);
  }
  return { days: days.map(day => ({ ...day, count: usersByDay.get(day.date)!.size })), uniqueUsers: uniqueUsers.size };
}
