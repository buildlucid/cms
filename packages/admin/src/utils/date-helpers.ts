const parseDate = (date: string, localDateOnly?: boolean) => {
	if (localDateOnly && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
		const [year, month, day] = date.split("-").map(Number);
		return new Date(year || 0, (month || 1) - 1, day || 1);
	}

	return new Date(date);
};

const createFormatters = (language: string) => {
	const [locale = "en-US"] = Intl.DateTimeFormat.supportedLocalesOf([language]);
	const date = { year: "numeric", month: "long", day: "numeric" } as const;
	const time = { hour: "numeric", minute: "numeric" } as const;
	return {
		language,
		date: new Intl.DateTimeFormat(locale, date),
		time: new Intl.DateTimeFormat(locale, time),
		full: new Intl.DateTimeFormat(locale, { ...date, ...time }),
		compact: new Intl.DateTimeFormat(locale, {
			day: "numeric",
			month: "short",
			...time,
		}),
		relative: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }),
	};
};

//* A list can show several timestamps per row. Share their formatters until the browser language changes.
let formatters: ReturnType<typeof createFormatters> | undefined;
const getFormatters = () => {
	const language = globalThis.navigator?.language || "en-US";
	if (formatters?.language !== language) {
		formatters = createFormatters(language);
	}
	return formatters;
};

interface DateOptions {
	includeTime?: boolean;
	localDateOnly?: boolean;
}

const formatDate = (date?: string | null, options?: DateOptions) => {
	if (!date) return undefined;
	const value = parseDate(date, options?.localDateOnly);
	if (Number.isNaN(value.getTime())) return date;
	const formats = getFormatters();
	return (options?.includeTime ? formats.full : formats.date).format(value);
};

const formatFullDate = (date?: string | null, options?: DateOptions) =>
	formatDate(date, { ...options, includeTime: options?.includeTime ?? true });

/** Local time for a timestamp already accompanied by its date. */
const formatTime = (date?: string | null) => {
	if (!date) return undefined;
	const value = new Date(date);
	if (Number.isNaN(value.getTime())) return undefined;
	return getFormatters().time.format(value);
};

/** A compact timestamp: the time for today, otherwise the day, month and time. */
const formatTimestamp = (date?: string | null) => {
	if (!date) return undefined;
	const value = new Date(date);
	if (Number.isNaN(value.getTime())) return date;

	const today = value.toDateString() === new Date().toDateString();
	const formats = getFormatters();
	return (today ? formats.time : formats.compact).format(value);
};

const DAY = 24 * 60 * 60;
const relativeUnits: Array<[Intl.RelativeTimeFormatUnit, number]> = [
	["year", 365 * DAY],
	["month", 30 * DAY],
	["week", 7 * DAY],
];

/**
 * How long ago a date was, such as "6 minutes ago", "yesterday" or "3 weeks
 * ago". Days count calendar days, so last night is "yesterday".
 */
const formatRelativeDate = (date?: string | null, now = Date.now()) => {
	if (!date) return undefined;
	const value = new Date(date);
	if (Number.isNaN(value.getTime())) return date;

	const formatter = getFormatters().relative;
	const seconds = Math.round((value.getTime() - now) / 1000);
	for (const [unit, size] of relativeUnits) {
		if (Math.abs(seconds) >= size) {
			return formatter.format(Math.trunc(seconds / size), unit);
		}
	}

	const days = Math.round(
		(new Date(value).setHours(0, 0, 0, 0) -
			new Date(now).setHours(0, 0, 0, 0)) /
			(DAY * 1000),
	);
	if (days !== 0) return formatter.format(days, "day");
	if (Math.abs(seconds) >= 60 * 60) {
		return formatter.format(Math.trunc(seconds / (60 * 60)), "hour");
	}
	if (Math.abs(seconds) >= 60) {
		return formatter.format(Math.trunc(seconds / 60), "minute");
	}
	return formatter.format(0, "second");
};

const toDateInputValue = (utcDate?: string | null) => {
	if (!utcDate) return "";

	const date = new Date(utcDate);
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");

	return `${year}-${month}-${day}`;
};

const dateHelpers = {
	formatDate,
	formatFullDate,
	formatTime,
	formatTimestamp,
	formatRelativeDate,
	toDateInputValue,
};

export default dateHelpers;
