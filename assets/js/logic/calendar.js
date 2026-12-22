// A tiny calendar. Days count from the first Monday; times are half-hour slots.

export const SLOTS = 16; // 09:00 to 17:00
export const WORKDAYS = 5;

/** Does the event happen on this day? `every` is the interval in days, 0 for once. */
export function occursOn(event, day) {
  if (event.skipped.includes(day)) return false;
  if (!event.every) return day === event.day;
  return day >= event.day && (day - event.day) % event.every === 0;
}

/** Every occurrence between Monday and Friday of the given week. */
export function inWeek(events, week) {
  const found = [];
  for (const event of events) {
    for (let weekday = 0; weekday < WORKDAYS; weekday++) {
      const day = week * 7 + weekday;
      if (occursOn(event, day)) found.push({ event, day, weekday });
    }
  }
  return found;
}

const overlap = (a, b) => a.start < b.start + b.length && b.start < a.start + a.length;

/** Every {other, day} in the week where another event overlaps this one. */
export function clashesFor(event, events, week) {
  return inWeek([event], week).flatMap(({ day }) =>
    events
      .filter((other) => other.id !== event.id && overlap(event, other) && occursOn(other, day))
      .map((other) => ({ other, day })),
  );
}

/** Adds `lane` and `lanes` to a week's occurrences, so overlapping ones fit side by side. */
export function sideBySide(occurrences) {
  const sorted = [...occurrences].sort((a, b) => a.day - b.day || a.event.start - b.event.start);
  const placed = [];
  let group = [];
  let end = 0;
  for (const { event, ...rest } of sorted) {
    if (rest.day !== group[0]?.day || event.start >= end) {
      group = [];
      end = 0;
    }
    let lane = 0;
    while (group.some((o) => o.lane === lane && overlap(o.event, event))) lane++;
    const item = { event, ...rest, lane, lanes: 1 };
    group.push(item);
    placed.push(item);
    end = Math.max(end, event.start + event.length);
    const lanes = Math.max(...group.map((o) => o.lane)) + 1;
    for (const o of group) o.lanes = lanes;
  }
  return placed;
}

/** Removes a single date from a series. */
export const skip = (event, day) => ({ ...event, skipped: [...event.skipped, day] });

/** Changes how often it repeats, bringing back any removed dates. */
export const repeat = (event, every) => ({ ...event, every, skipped: [] });

/** The weekdays that were taken out of the series in the given week. */
export const goneIn = (event, week) =>
  event.skipped.filter((day) => Math.floor(day / 7) === week).map((day) => day % 7);
