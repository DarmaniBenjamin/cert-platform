import type { ShiftScenario } from "./engine";
import { SHIFT_1 } from "./shift-1";
import { WEEK1_MON, WEEK1_THU, WEEK1_TUE, WEEK1_WED } from "./week-1";

/** Every NOC shift, in the order students should take them: week 1 builds up to Friday night. */
export const NOC_SHIFTS: ShiftScenario[] = [WEEK1_MON, WEEK1_TUE, WEEK1_WED, WEEK1_THU, SHIFT_1];

export const findShift = (id: string) => NOC_SHIFTS.find((shift) => shift.id === id) ?? null;

/** The shift after this one, if there is one. */
export const nextShift = (id: string) => NOC_SHIFTS[NOC_SHIFTS.findIndex((shift) => shift.id === id) + 1] ?? null;
