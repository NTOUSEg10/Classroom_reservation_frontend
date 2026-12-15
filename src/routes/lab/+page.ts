import { dev } from "$app/environment";
import { error } from "@sveltejs/kit";

// Component showcase for the redesign; never shipped in production builds.
export const load = () => {
  if (!dev) error(404, "Not found");
};
