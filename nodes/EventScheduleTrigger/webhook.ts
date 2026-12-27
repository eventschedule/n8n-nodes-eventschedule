import { createHmac, timingSafeEqual } from 'crypto';

/** Whether Event Schedule signed exactly these bytes with this webhook's secret. */
export function isSigned(
	rawBody: Buffer | string | undefined,
	header: unknown,
	secret: unknown,
): boolean {
	if (!rawBody || typeof header !== 'string' || typeof secret !== 'string' || !secret) {
		return false;
	}

	const expected = Buffer.from(
		`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
	);
	const received = Buffer.from(header);

	return expected.length === received.length && timingSafeEqual(expected, received);
}

/** Whether a webhook the API lists listens for these event types and no others. */
export function hasTypes(webhook: { event_types?: string[] }, types: string[]): boolean {
	const listed = [...(webhook.event_types ?? [])].sort();
	const wanted = [...new Set(types)].sort();

	return listed.length === wanted.length && listed.every((type, index) => type === wanted[index]);
}
