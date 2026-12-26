import assert from "node:assert/strict";
import { test } from "node:test";
import { goalsSchema } from "../server/validation.ts";

const sample = {
  sports: 7,
  daily_steps_goal: 8000,
  daily_walk_km_goal: 5.35,
  daily_run_km_goal: 3,
  daily_cycle_km_goal: 10,
  weekly_total_km_goal: 40,
  target_morning_time: "00:00",
  target_night_time: "23:59",
};

test("All sport selections retain targets", () => {
  for (let sports = 0; sports <= 7; sports++) {
    const goals = { ...sample, sports };
    assert.deepEqual(goalsSchema.parse(goals), goals);
  }
});

for (const [name, min, max] of [
  ["daily_steps_goal", 500, 100000],
  ["daily_walk_km_goal", 0, 100],
  ["daily_run_km_goal", 0, 100],
  ["daily_cycle_km_goal", 0, 300],
  ["weekly_total_km_goal", 0, 1000],
  ["sports", 0, 7],
]) {
  test(name, () => {
    for (const value of [min, max])
      assert.ok(goalsSchema.safeParse({ ...sample, [name]: value }).success);
    for (const value of [
      min - 1,
      max + 1,
      min + 0.001,
      null,
      undefined,
      "",
      true,
      String(max),
      Infinity,
      NaN,
    ]) {
      assert.equal(
        goalsSchema.safeParse({ ...sample, [name]: value }).success,
        false,
      );
    }
  });
}

test("Reject invalid schedules and unexpected fields", () => {
  for (const value of ["", "24:00", "22:60", "08:00 PM", null]) {
    assert.equal(
      goalsSchema.safeParse({ ...sample, target_night_time: value }).success,
      false,
    );
  }
  assert.equal(goalsSchema.safeParse({ ...sample, extra: 1 }).success, false);
});
