import type { ShiftScenario } from "./engine";
import { SHIFT_1 } from "./shift-1";

/** Every NOC shift, in the order students should take them. */
export const NOC_SHIFTS: ShiftScenario[] = [SHIFT_1];

export const findShift = (id: string) => NOC_SHIFTS.find((shift) => shift.id === id) ?? null;
