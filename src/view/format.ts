/** Labels and dates as the screens show them. Dates are local calendar values, never converted between time zones. */
export const label = <T extends Record<string, string>>(labels: T, key: string) => labels[key as keyof T] ?? key;
export const message = (error: unknown) => error instanceof Error ? error.message : "Please try again.";

export const readableDate = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/** Today, Yesterday, or the date: the year only when it isn't this year. */
export function dayLabel(date: string, today = new Date()) {
  const local = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (date === local(today)) return "Today";
  if (date === local(yesterday)) return "Yesterday";
  const day = new Date(date + "T12:00:00");
  return day.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(day.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}) });
}

/** A 24-hour HH:MM as the device's locale writes times. */
export function timeLabel(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  const value = new Date(2000, 0, 1, hours, minutes);
  return value.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** The hosted Bloom's reaction faces. A reaction is what the person saw, not a diagnosis. */
export const reactionFaces: Record<string, string> = { liked: "😊", neutral: "😐", disliked: "😞", allergy: "🚨" };
