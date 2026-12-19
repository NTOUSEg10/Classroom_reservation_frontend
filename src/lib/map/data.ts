import { api } from "#lib/api.ts";
import type { Collection } from "#lib/types.ts";
import type { CampusData, FloorPlan } from "./campus";

// Both files change only with a new release or a plan edit: one request per
// page load is enough, shared by every map on the page.
let campus: Promise<CampusData> | undefined;
let plans: Promise<FloorPlan[]> | undefined;

export function loadCampus() {
  campus ??= fetch("/map/campus.json").then((response) => {
    if (!response.ok) throw new Error(`campus map ${response.status}`);
    return response.json() as Promise<CampusData>;
  });
  campus.catch(() => (campus = undefined));
  return campus;
}

/** Floor plans are a bonus: without them the campus map still works. */
export function loadPlans() {
  plans ??= api<Collection<FloorPlan>>("/floor-plans").then(
    (result) => result.items,
  );
  return plans.catch(() => {
    plans = undefined;
    return [] as FloorPlan[];
  });
}

/** After an admin saves or deletes a plan: the next map asks again. */
export function forgetPlans() {
  plans = undefined;
}
