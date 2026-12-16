// The last answer each list got, shown at once when the list is opened
// again while a fresh one is fetched. Memory only, never storage, and for
// one signed-in user: SPEC asks that the previous user's local data go as
// soon as the account changes or signs out (clearPrivateState → forget).
// Eligibility and suspension are never kept here (SPEC: no cache).

let owner: string | undefined;
const answers = new Map<string, unknown>();

export function remember(
  user: string | undefined,
  key: string,
  value: unknown,
) {
  if (!user) return;
  if (user !== owner) forget();
  owner = user;
  answers.set(key, value);
}

export function recall<T>(user: string | undefined, key: string) {
  return user && user === owner
    ? (answers.get(key) as T | undefined)
    : undefined;
}

export function forget() {
  answers.clear();
  owner = undefined;
}
