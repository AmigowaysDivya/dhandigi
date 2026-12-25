import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  formatDateWithPattern,
  formatPhoneNumber,
  formatSystemDate,
  loadDateSettings,
} from "./commonfunctions";

describe("formatDateWithPattern", () => {
  const format = "DD/MM/YYYY hh:mm A";

  beforeAll(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            dateFormat: { format },
            timezone: { timezoneName: "Asia/Kolkata" },
          },
        }),
      }),
    );
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("loads date format and time zone from system settings", async () => {
    await expect(loadDateSettings()).resolves.toEqual({
      dateFormat: format,
      timeZone: "Asia/Kolkata",
    });

    expect(fetch).toHaveBeenCalledWith(
      "https://dhanbill.dhandigigold.com/api/?url=get-system-settings/6abdfadaed31cad3105d1ba5",
    );
    expect(formatSystemDate(new Date("2026-10-05T13:31:00.000Z"))).toBe(
      "05/10/2026 07:01 PM",
    );
  });

  it("uses the supplied pattern for date and time", () => {
    const date = new Date("2026-10-05T13:31:37.000Z");

    expect(formatDateWithPattern(date, format, "UTC")).toBe(
      "05/10/2026 01:31 PM",
    );
  });

  it("parses the existing subscriber API date in the configured time zone", () => {
    expect(
      formatDateWithPattern("05/10/2026, 13:31:37", format, "Asia/Kolkata"),
    ).toBe(
      "05/10/2026 01:31 PM",
    );
  });

  it("returns the caller's fallback for invalid dates", () => {
    expect(formatDateWithPattern("not a date", format, "UTC", "—")).toBe("—");
  });
});

describe("formatPhoneNumber", () => {
  it("adds the phone code from the record", () => {
    expect(
      formatPhoneNumber({ phoneNumber: "9876543210", phoneCode: "91" }),
    ).toBe("+91 9876543210");
  });

  it("does not duplicate a code already included in the number", () => {
    expect(
      formatPhoneNumber({ phone_number: "919876543210", phone_code: "91" }),
    ).toBe("+91 9876543210");
    expect(
      formatPhoneNumber({ phone_number: "+91 9876543210", phone_code: "91" }),
    ).toBe("+91 9876543210");
  });

  it("keeps preformatted display values and handles records without a code", () => {
    expect(
      formatPhoneNumber({
        phoneNumber: "9876543210",
        phoneCode: "91",
        phone_display: "+91 9876543210",
      }),
    ).toBe("+91 9876543210");
    expect(
      formatPhoneNumber({
        phoneNumber: "9876543210",
        phoneCode: "91",
        phone_display: "9876543210",
      }),
    ).toBe("+91 9876543210");
    expect(formatPhoneNumber({ phoneNumber: "9876543210" })).toBe("9876543210");
    expect(
      formatPhoneNumber({
        phone_display: "-",
        phoneNumber: "9876543210",
        phoneCode: "91",
      }),
    ).toBe("+91 9876543210");
    expect(formatPhoneNumber({ phoneNumber: "" }, "-")).toBe("-");
  });
});
