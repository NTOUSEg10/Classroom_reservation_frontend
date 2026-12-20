// The last day bar request that came back, kept whole: a new window on the
// same day draws its bars from it instead of asking again. It answers only
// for rooms it holds (an empty day counts); for any other room it answers
// nothing, so the page asks again rather than show an old, empty or failed
// bar. A request that fails drops it, so the next search asks.
export type DayCache<T> = { day: string; found: Record<string, T> } | null;

export function cacheDay<T>(day: string, found: Record<string, T> | null) {
  return found ? { day, found } : null;
}

/** The kept day when it holds every room listed, else null. */
export function cachedFor<T>(
  cache: DayCache<T>,
  day: string,
  rooms: { id: string }[],
) {
  return cache &&
    cache.day === day &&
    rooms.every((room) => Object.hasOwn(cache.found, room.id))
    ? cache.found
    : null;
}
