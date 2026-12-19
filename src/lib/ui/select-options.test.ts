import { expect, it } from "vitest";
import { filterSelectOptions, toggleSelectValue } from "./select-options";

it("keeps room selections when a new search hides them", () => {
  const options = [
    { value: "201", label: "INS201・討論室", keywords: "資訊工程學系館" },
    { value: "305", label: "HUM305・普通教室", hint: "人文大樓" },
  ];
  const [first] = filterSelectOptions(options, " INS201 ");
  const [second] = filterSelectOptions(options, "人文");
  const selected = toggleSelectValue([first.value], second.value);
  expect(filterSelectOptions(options, "資訊")).toEqual([first]);
  expect(selected).toEqual(["201", "305"]);
  expect(toggleSelectValue(selected, first.value)).toEqual(["305"]);
});
