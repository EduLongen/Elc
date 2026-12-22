// How many hours two people in different time zones are both at work.

/** Minutes ahead of UTC for a time zone at a given moment. */
export function offsetOf(timeZone, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(at);
  const n = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const local = Date.UTC(n.year, n.month - 1, n.day, n.hour, n.minute);
  return Math.round((local - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** Hours shared by two working days, each given as minutes ahead of UTC. */
export function sharedHours(visitor, host, from = 9, to = 18) {
  const shift = (visitor - host) / 60;
  const shared = (days) => {
    const start = from - shift + days * 24;
    return Math.min(to, start + to - from) - Math.max(from, start);
  };
  return Math.max(0, shared(-1), shared(0), shared(1));
}
