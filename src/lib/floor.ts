/** How a floor is written everywhere: 2F, and basements as B1F (not -1F). */
export function floorLabel(floor: number | string) {
  const value = Number(floor);
  return value < 0 ? `B${-value}F` : `${value}F`;
}
