// apps/internal-dashboard/src/pages/news/scheduleTime.ts

export type LocalScheduleResolution =
  | { kind: "invalid"; message: string }
  | { kind: "gap"; message: string }
  | { kind: "ambiguous"; choices: string[]; message: string }
  | { kind: "unique"; scheduledFor: string };

const MINUTE_MS = 60_000;

function makeFormatter(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function partsAt(instant: number, formatter: Intl.DateTimeFormat) {
  const parts = formatter.formatToParts(new Date(instant));

  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );

  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
  };
}

function sameLocal(
  a: ReturnType<typeof partsAt>,
  b: { year: number; month: number; day: number; hour: number; minute: number },
) {
  return a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute;
}

/** Resolve a wall-clock minute only when it maps to exactly one UTC instant. */
export function resolveLocalSchedule(
  local: string,
  timeZone: string,
  now = new Date(),
): LocalScheduleResolution {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match) return { kind: "invalid", message: "Enter a valid local date and time." };

  const target = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };

  const wallClockAsUtc = Date.UTC(
    target.year,
    target.month - 1,
    target.day,
    target.hour,
    target.minute,
  );

  if (
    new Date(wallClockAsUtc).getUTCFullYear() !== target.year ||
    new Date(wallClockAsUtc).getUTCMonth() + 1 !== target.month ||
    new Date(wallClockAsUtc).getUTCDate() !== target.day ||
    target.hour > 23 ||
    target.minute > 59
  ) {
    return { kind: "invalid", message: "Enter a valid local date and time." };
  }

  let formatter: Intl.DateTimeFormat;
  try {
    if (!timeZone || /^[+-]/.test(timeZone)) throw new Error("Invalid zone");
    formatter = makeFormatter(timeZone);
  } catch {
    return { kind: "invalid", message: "Choose a valid IANA time zone." };
  }

  // Search a broad offset window in minute increments. This handles non-hour
  // offsets, date rollover, and DST changes without guessing an offset.
  const candidates: number[] = [];
  const start = wallClockAsUtc - 16 * 60 * MINUTE_MS;
  const end = wallClockAsUtc + 16 * 60 * MINUTE_MS;

  for (let instant = start; instant <= end; instant += MINUTE_MS) {
    if (sameLocal(partsAt(instant, formatter), target)) candidates.push(instant);
  }

  const unique = [...new Set(candidates)].sort((a, b) => a - b);

  if (unique.length === 0) {
    return {
      kind: "gap",
      message: "That local time does not exist because the clock changes. Choose another time.",
    };
  }

  if (unique.length > 1) {
    return {
      kind: "ambiguous",
      choices: unique.map((ms) => new Date(ms).toISOString()),
      message: "That local time occurs twice because the clock changes. Choose a different time.",
    };
  }

  if (unique[0] <= now.getTime()) {
    return { kind: "invalid", message: "Choose a future time." };
  }

  return { kind: "unique", scheduledFor: new Date(unique[0]).toISOString() };
}

export function schedulePreview(resolution: LocalScheduleResolution) {
  return resolution.kind === "unique"
    ? `Release instant: ${resolution.scheduledFor}`
    : null;
}

