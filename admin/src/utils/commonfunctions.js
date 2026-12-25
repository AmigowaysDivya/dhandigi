import { useEffect, useState } from "react";

const SYSTEM_SETTINGS_URL =
  "https://dhanbill.dhandigigold.com/api/?url=get-system-settings/6abdfadaed31cad3105d1ba5";

let cachedDateSettings = null;
let fetchPromise = null;
let dateTimeFormatter = null;
let dateTimeFormatterTimeZone = null;

export const loadDateSettings = () => {
  if (cachedDateSettings) return Promise.resolve(cachedDateSettings);

  if (!fetchPromise) {
    fetchPromise = fetch(SYSTEM_SETTINGS_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`System settings request failed (${response.status}).`);
        }
        return response.json();
      })
      .then((json) => {
        const settings = json?.success ? json.data : null;
        const dateFormat = settings?.dateFormat?.format;
        const timeZone = settings?.timezone?.timezoneName;

        if (!dateFormat || !timeZone) {
          throw new Error(
            "System settings did not return a date format and time zone.",
          );
        }

        try {
          new Intl.DateTimeFormat("en-GB", { timeZone });
        } catch {
          throw new Error(`System settings returned an invalid time zone: ${timeZone}`);
        }

        cachedDateSettings = { dateFormat, timeZone };
        return cachedDateSettings;
      })
      .catch((error) => {
        fetchPromise = null;
        throw error;
      });
  }

  return fetchPromise;
};

const getDateTimeFormatter = (timeZone) => {
  if (dateTimeFormatterTimeZone !== timeZone) {
    dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    dateTimeFormatterTimeZone = timeZone;
  }

  return dateTimeFormatter;
};

const getDateParts = (date, timeZone) =>
  Object.fromEntries(
    getDateTimeFormatter(timeZone)
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );

const createDateInTimeZone = (parts, timeZone) => {
  const expectedTime = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  let timestamp = expectedTime;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const zonedParts = getDateParts(new Date(timestamp), timeZone);
    const actualTime = Date.UTC(
      zonedParts.year,
      zonedParts.month - 1,
      zonedParts.day,
      zonedParts.hour,
      zonedParts.minute,
      zonedParts.second,
    );
    const adjustedTimestamp = expectedTime - (actualTime - timestamp);

    if (adjustedTimestamp === timestamp) break;
    timestamp = adjustedTimestamp;
  }

  const date = new Date(timestamp);
  const actual = getDateParts(date, timeZone);
  if (
    actual.year !== parts.year ||
    actual.month !== parts.month ||
    actual.day !== parts.day ||
    actual.hour !== parts.hour ||
    actual.minute !== parts.minute ||
    actual.second !== parts.second
  ) {
    return null;
  }

  return date;
};

export const formatDateWithPattern = (
  value,
  formatPattern,
  timeZone,
  fallback = "-",
) => {
  if (!value || !formatPattern || !timeZone) return fallback;

  let date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string") {
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const formattedDateTime =
      /^(\d{2})\/(\d{2})\/(\d{4}),\s*(\d{2}):(\d{2}):(\d{2})$/.exec(value);

    if (isoDate) {
      date = createDateInTimeZone(
        {
          year: Number(isoDate[1]),
          month: Number(isoDate[2]),
          day: Number(isoDate[3]),
          hour: 0,
          minute: 0,
          second: 0,
        },
        timeZone,
      );
    } else if (formattedDateTime) {
      date = createDateInTimeZone(
        {
          year: Number(formattedDateTime[3]),
          month: Number(formattedDateTime[2]),
          day: Number(formattedDateTime[1]),
          hour: Number(formattedDateTime[4]),
          minute: Number(formattedDateTime[5]),
          second: Number(formattedDateTime[6]),
        },
        timeZone,
      );
    } else {
      date = new Date(value);
    }
  } else {
    date = new Date(value);
  }

  if (!date || Number.isNaN(date.getTime())) return fallback;

  const parts = getDateParts(date, timeZone);
  const hour12 = parts.hour % 12 || 12;
  const ampm = parts.hour >= 12 ? "PM" : "AM";
  const yearFull = String(parts.year);

  return formatPattern
    .replace(/YYYY/g, yearFull)
    .replace(/YY/g, yearFull.slice(-2))
    .replace(/MM/g, String(parts.month).padStart(2, "0"))
    .replace(/DD/g, String(parts.day).padStart(2, "0"))
    .replace(/HH/g, String(parts.hour).padStart(2, "0"))
    .replace(/hh/g, String(hour12).padStart(2, "0"))
    .replace(/mm/g, String(parts.minute).padStart(2, "0"))
    .replace(/ss/g, String(parts.second).padStart(2, "0"))
    .replace(/A/g, ampm)
    .replace(/a/g, ampm.toLowerCase());
};

export const useDateFormat = () => {
  const [settings, setSettings] = useState(cachedDateSettings);

  useEffect(() => {
    let active = true;

    loadDateSettings()
      .then((loadedSettings) => {
        if (active) setSettings(loadedSettings);
      })
      .catch((error) => {
        console.error("Failed to fetch system date settings:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  const formatDateTime = (date) =>
    formatDateWithPattern(
      date,
      settings?.dateFormat,
      settings?.timeZone,
    );

  return {
    formatDateTime,
    dateFormat: settings?.dateFormat,
    timeZone: settings?.timeZone,
  };
};

export const formatSystemDate = (date, fallback = "-") =>
  formatDateWithPattern(
    date,
    cachedDateSettings?.dateFormat,
    cachedDateSettings?.timeZone,
    fallback,
  );

export const formatPhoneNumber = (record, fallback = "") => {
  if (record == null) return fallback;

  if (typeof record !== "object") {
    const number = String(record).trim();
    return number || fallback;
  }

  const numberValue = [
    record.phone_display,
    record.phoneDisplay,
    record.mobile_display,
    record.mobileDisplay,
    record.phoneNumber,
    record.phone_number,
    record.mobileNumber,
    record.mobile_number,
    record.nominee_mobile_number,
    record.emergency_contact_phone,
    record.whatsappNumber,
    record.whatsapp_number,
    record.phone,
    record.mobile,
    record.contactNumber,
    record.contact_number,
  ].find((value) => {
    const text = String(value ?? "").trim();
    return text && text !== "-" && text !== "—";
  });
  const number = String(numberValue ?? "").trim();
  if (!number) return fallback;

  const phoneCodeValue = [
    record.phoneCode,
    record.phone_code,
    record.phonecode,
    record.nominee_phone_code,
    record.emergency_contact_phone_code,
    record.whatsapp_phone_code,
    record.countryCode,
    record.country_code,
  ].find((value) => String(value ?? "").trim());
  const phoneCode = String(phoneCodeValue ?? "")
    .replace(/[^\d]/g, "")
    .trim();

  if (!phoneCode || number.startsWith("+")) return number;

  const numberDigits = number.replace(/\D/g, "");
  const isInternational =
    numberDigits.length > 10 && numberDigits.startsWith(phoneCode);
  const nationalNumber = isInternational
    ? numberDigits.slice(phoneCode.length)
    : numberDigits;

  return `+${phoneCode} ${nationalNumber}`;
};

export default useDateFormat;
