import { later, today, type State } from "./shared";

export const timeZone = "Australia/Melbourne";
export const dailyQueries = 8;
export const braveQueries = 4;
export const mornings = 31;
export const campaignQueries = dailyQueries * mornings;
export const morningCron = "0 6 * * *";
const hour = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hourCycle: "h23",
  timeZone,
});
type Plan = NonNullable<State["discovery"]>;

// Leave room for today's scheduled run when a manual scan starts before it.
export function braveLimit(
  plan: Plan | undefined,
  morning: boolean,
  now = new Date(),
) {
  const day = today(now);
  const pending =
    plan &&
    day >= plan.start &&
    !hasEnded(plan, now) &&
    plan.lastMorning !== day;
  return !morning && pending ? 25 - braveQueries : 25;
}

// Persist this once. A restart or deployment must never extend the window.
export function newSchedule(now = new Date()): Plan {
  const start = later(Number(hour.format(now)) >= 6 ? 1 : 0, today(now));
  return { start, end: later(mornings - 1, start), used: 0, dayUsed: 0 };
}

export function hasEnded(plan: Plan, now = new Date()) {
  return today(now) > plan.end || plan.lastMorning === plan.end;
}

export function morningDue(plan: Plan, now = new Date()) {
  const day = today(now);
  return (
    day >= plan.start &&
    !hasEnded(plan, now) &&
    Number(hour.format(now)) >= 6 &&
    plan.lastMorning !== day &&
    (!plan.claimedAt || now.getTime() - plan.claimedAt >= 1600_000)
  );
}

// Cron and startup catch-up can race. Call this under the workspace database lock.
export function claimMorning(plan: Plan, now = new Date()) {
  if (!morningDue(plan, now)) return false;
  plan.claimedAt = now.getTime();
  const day = today(now);
  if (plan.day !== day) {
    plan.day = day;
    plan.dayUsed = 0;
  }
  return true;
}

export function finishMorning(plan: Plan, claim: number) {
  if (plan.claimedAt === claim) {
    plan.lastMorning = today(new Date(claim));
    delete plan.claimedAt;
  }
}
