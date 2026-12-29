import { describe, expect, it } from "vitest";
import { to24HourTime } from "../timeFormat";

describe("to24HourTime", () => {
  it("converts midnight 12:00:00 AM to 00:00:00", () => {
    expect(to24HourTime(12, 0, 0, "AM")).toBe("00:00:00");
    expect(to24HourTime("12", "00", "00", "AM")).toBe("00:00:00");
  });

  it("converts noon 12:00:00 PM to 12:00:00", () => {
    expect(to24HourTime(12, 0, 0, "PM")).toBe("12:00:00");
    expect(to24HourTime("12", "00", "00", "PM")).toBe("12:00:00");
  });

  it("converts evening 09:30:00 PM to 21:30:00", () => {
    expect(to24HourTime(9, 30, 0, "PM")).toBe("21:30:00");
    expect(to24HourTime("09", "30", "00", "PM")).toBe("21:30:00");
  });

  it("zero-pads morning 01:05:09 AM to 01:05:09", () => {
    expect(to24HourTime(1, 5, 9, "AM")).toBe("01:05:09");
    expect(to24HourTime("01", "05", "09", "AM")).toBe("01:05:09");
  });

  it("handles boundary minutes and seconds deterministically", () => {
    expect(to24HourTime(11, 59, 59, "PM")).toBe("23:59:59");
    expect(to24HourTime(12, 59, 59, "AM")).toBe("00:59:59");
    expect(to24HourTime(1, 0, 0, "PM")).toBe("13:00:00");
  });

  it("rejects out-of-range or non-integer time parts", () => {
    expect(() => to24HourTime(0, 0, 0, "AM")).toThrow(RangeError);
    expect(() => to24HourTime(13, 0, 0, "PM")).toThrow(RangeError);
    expect(() => to24HourTime(9, 60, 0, "AM")).toThrow(RangeError);
    expect(() => to24HourTime(9, 30, 60, "PM")).toThrow(RangeError);
    expect(() => to24HourTime(-1, 0, 0, "AM")).toThrow(RangeError);
    expect(() => to24HourTime("9.5", "00", "00", "AM")).toThrow(RangeError);
    expect(() => to24HourTime("ab", "00", "00", "AM")).toThrow(RangeError);
  });
});
