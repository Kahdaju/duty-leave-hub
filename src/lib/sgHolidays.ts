/**
 * Singapore public holidays.
 *
 * Transcribed from the Ministry of Manpower's official "Public holidays" page
 * (https://www.mom.gov.sg/employment-practices/public-holidays), 2027 table,
 * page last updated 19 June 2026.
 *
 * Notes from MOM's table:
 * - Chinese New Year 2027 falls on Saturday 6 February and Sunday 7 February.
 *   MOM notes: "Monday, 8 February 2027, will be a public holiday if your rest
 *   day falls on 7 February 2027." That in-lieu date is included below and
 *   flagged with `inLieu`.
 *
 * To add another year, append its gazetted dates to the list below (check the
 * MOM page for the official table and in-lieu footnotes).
 */
export interface PublicHoliday {
  /** Calendar date as `YYYY-MM-DD`. */
  date: string;
  name: string;
  /** MOM lists this date as a holiday in lieu, conditional on the rest day. */
  inLieu?: boolean;
  /** MOM's footnote for the date, when there is one. */
  note?: string;
}

export const SG_PUBLIC_HOLIDAYS: PublicHoliday[] = [
  { date: "2027-01-01", name: "New Year's Day" },
  { date: "2027-02-06", name: "Chinese New Year" },
  { date: "2027-02-07", name: "Chinese New Year" },
  {
    date: "2027-02-08",
    name: "Chinese New Year (in lieu)",
    inLieu: true,
    note: "A public holiday if your rest day falls on 7 February 2027.",
  },
  { date: "2027-03-10", name: "Hari Raya Puasa" },
  { date: "2027-03-26", name: "Good Friday" },
  { date: "2027-05-01", name: "Labour Day" },
  { date: "2027-05-17", name: "Hari Raya Haji" },
  { date: "2027-05-20", name: "Vesak Day" },
  { date: "2027-08-09", name: "National Day" },
  { date: "2027-10-28", name: "Deepavali" },
  { date: "2027-12-25", name: "Christmas Day" },
];

const holidaysByDate = new Map(SG_PUBLIC_HOLIDAYS.map((holiday) => [holiday.date, holiday]));

/** The Singapore public holiday on a date, if there is one. */
export function getPublicHoliday(date: string): PublicHoliday | undefined {
  return holidaysByDate.get(date);
}

/** All Singapore public holidays that fall inside an inclusive date range. */
export function publicHolidaysInRange(start: string, end: string): PublicHoliday[] {
  if (end < start) return [];
  return SG_PUBLIC_HOLIDAYS.filter((holiday) => holiday.date >= start && holiday.date <= end);
}
