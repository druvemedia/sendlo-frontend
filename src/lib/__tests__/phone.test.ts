import { describe, it, expect } from "vitest";
import { checkIndianMobile, formatPhone, withoutCountryCode } from "@/lib/phone";

const NOT_INDIAN = "Only Indian (+91) mobile numbers are supported";
const INVALID = "Enter a valid 10-digit Indian mobile number";

describe("checkIndianMobile", () => {
  it.each([
    "9876543210",
    "98765 43210",
    "(98765) 432-10",
    "09876543210",
    "919876543210",
    "91 98765 43210",
    "+919876543210",
    "+91 98765-43210",
    "+91 098765 43210",
    "0091 9876543210",
    "  9876543210 ",
  ])("reads %j as +919876543210", (value) => {
    expect(checkIndianMobile(value)).toEqual({ e164: "+919876543210" });
  });

  it("keeps a 10-digit number that itself starts with 91", () => {
    expect(checkIndianMobile("9198765432")).toEqual({ e164: "+919198765432" });
  });

  it.each(["6000000000", "7000000000", "8000000000", "9000000000"])("accepts the mobile series of %s", (value) => {
    expect(checkIndianMobile(value)).toEqual({ e164: `+91${value}` });
  });

  it.each(["+14155552671", "+44 7911 123456", "00447911123456", "+9779812345678", "+", "+9"])(
    "refuses another country's number: %s",
    (value) => {
      expect(checkIndianMobile(value)).toEqual({ error: NOT_INDIAN });
    }
  );

  it.each([
    "987654321", // 9 digits
    "98765432101", // 11 digits
    "5876543210", // not a mobile series
    "+91 22 2345 6789", // landline
    "011 23456789",
    "14155552671",
    "asha@example.com",
    "98765x43210",
    "9876543210 ext 5",
  ])("refuses %j", (value) => {
    expect(checkIndianMobile(value)).toEqual({ error: INVALID });
  });

  it.each(["", "   ", "+91"])("asks for a number when there is none: %j", (value) => {
    expect(checkIndianMobile(value)).toEqual({ error: "Enter your mobile number" });
  });
});

describe("withoutCountryCode", () => {
  it("leaves a number alone while it is being typed", () => {
    for (const value of ["9", "91", "9198765432", "+", "+9", "+44 7911"]) expect(withoutCountryCode(value)).toBe(value);
  });
  it("drops the Indian code, written any way", () => {
    for (const value of ["+91 98765 43210", "0091 98765 43210", "91 98765 43210", "91-98765 43210"])
      expect(withoutCountryCode(value)).toBe("98765 43210");
  });
});

describe("formatPhone", () => {
  it("groups an Indian number and leaves an older foreign one as it is", () => {
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
    expect(formatPhone("+14155552671")).toBe("+14155552671");
  });
});
