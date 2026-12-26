import { expect, it } from "vitest";
import { weekOf } from "@/app/app/home-data";

it("gives Monday to Sunday of the week a day falls in", () => {
  expect(weekOf("2026-12-26")).toEqual([
    "2026-12-21",
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
    "2026-12-25",
    "2026-12-26",
    "2026-12-27",
  ]);
  expect(weekOf("2026-12-28")[0]).toBe("2026-12-28");
  expect(weekOf("2027-01-03")[0]).toBe("2026-12-28");
});
