export function deterministicShuffle<T>(items: T[], seed: number) {
  const output = [...items];
  let state = seed || 1;
  for (let index = output.length - 1; index > 0; index--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const target = state % (index + 1);
    [output[index], output[target]] = [output[target], output[index]];
  }
  return output;
}
export function expiresAt(
  startedAt: Date,
  duration: number | null,
  close: Date | null = null,
) {
  const end = duration
    ? new Date(startedAt.getTime() + duration * 60_000)
    : null;
  return close && (!end || close < end) ? close : end;
}
export function secondsUntil(deadline: Date | string | number, now: number) {
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / 1000));
}
