const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;
const HAS_ZONE = /T.*(?:Z|[+-]\d{2}:?\d{2})$/i;

/** How far the zone is ahead of UTC at that moment, in milliseconds. */
function zoneOffset(at: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
	}).formatToParts(new Date(at));
	const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);

	return (
		Date.UTC(
			part('year'),
			part('month') - 1,
			part('day'),
			part('hour'),
			part('minute'),
			part('second'),
		) - at
	);
}

function format(at: number): string {
	return new Date(at).toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * A date as the Event Schedule API wants it: UTC, Y-m-d H:i:s. A value that names its zone keeps
 * it; one that does not is a time on the clock of the workflow's own time zone. Null when it is
 * not a date.
 */
export function toUtc(value: unknown, timeZone: string): string | null {
	if (value !== null && typeof value === 'object') {
		// A Date, or the Luxon DateTime an expression such as {{ $now }} answers with.
		const at = Number((value as { valueOf(): unknown }).valueOf());
		return Number.isFinite(at) ? format(at) : null;
	}

	const text = String(value ?? '')
		.trim()
		.replace(/^(\d{4}-\d{2}-\d{2}) +/, '$1T');

	if (HAS_ZONE.test(text)) {
		const at = Date.parse(text);
		return Number.isFinite(at) ? format(at) : null;
	}

	const match = WALL_TIME.exec(text);
	if (!match) return null;

	const [year, month, day, hour, minute, second] = match.slice(1).map((part) => Number(part ?? 0));
	const clock = Date.UTC(year, month - 1, day, hour, minute, second);
	// 2026-02-31 rolls over into March, which is not the date that was typed.
	if (new Date(clock).getUTCDate() !== day || new Date(clock).getUTCMonth() !== month - 1) {
		return null;
	}

	// The offset is asked at the moment itself, which on the day a clock changes is not the one
	// the first guess gives.
	const guess = clock - zoneOffset(clock, timeZone);
	return format(clock - zoneOffset(guess, timeZone));
}

/** The day alone, for a field that takes one. */
export function toDay(value: unknown): string | null {
	if (value !== null && typeof value === 'object') {
		const luxon = value as { toISODate?: () => string | null };
		return typeof luxon.toISODate === 'function' ? luxon.toISODate() : toDay(toUtc(value, 'UTC'));
	}

	return /^\d{4}-\d{2}-\d{2}/.exec(String(value ?? '').trim())?.[0] ?? null;
}
