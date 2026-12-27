import {
	NodeApiError,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHookFunctions,
	type IHttpRequestMethods,
	type ILoadOptionsFunctions,
	type INode,
	type JsonObject,
} from 'n8n-workflow';

type Context = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

interface Answer extends IDataObject {
	data: IDataObject | IDataObject[];
	meta?: IDataObject;
}

interface RequestFailure {
	message?: string;
	httpCode?: string | number | null;
	response?: { status?: number; data?: unknown; body?: unknown };
	context?: { data?: unknown };
	cause?: { response?: { status?: number; data?: unknown } };
}

const PAGE_SIZE = 100;

/** The address of the API, whether the install's own address was given with or without /api. */
export function apiUrl(baseUrl: string): string {
	return `${baseUrl.trim().replace(/\/+$/, '').replace(/\/api$/, '')}/api`;
}

/** What the API said went wrong: every message of a refused form, or its one sentence. */
export function failureText(body: unknown): string | null {
	if (body === null || typeof body !== 'object') return null;

	const { error, message, errors } = body as {
		error?: unknown;
		message?: unknown;
		errors?: Record<string, string | string[]>;
	};
	if (errors && typeof errors === 'object') {
		const all = Object.values(errors).flat().filter(Boolean);
		if (all.length > 0) return all.join(' ');
	}

	return [error, message].find((text): text is string => typeof text === 'string') ?? null;
}

export function failureStatus(error: unknown): number {
	const failure = error as RequestFailure;
	return Number(
		failure.httpCode ?? failure.response?.status ?? failure.cause?.response?.status ?? 0,
	);
}

/** An error that says what the API said, and what to do about it where that is known. */
export function readableError(node: INode, error: unknown, itemIndex?: number): NodeApiError {
	const failure = error as RequestFailure;
	const said = failureText(
		failure.response?.data ??
			failure.response?.body ??
			failure.context?.data ??
			failure.cause?.response?.data,
	);
	const status = failureStatus(error);
	const advice: Record<number, string> = {
		401: 'Check the API key in the credential. A key lasts a year: get a new one in Event Schedule under Settings, Developers.',
		403: 'The account behind the API key may not do this, or the schedule is not on a Pro plan.',
		404: 'Check that the ID is right and belongs to the account behind the API key.',
		429: 'Event Schedule takes a limited number of requests a minute. Use the Retry On Fail setting of this node, or fewer items at a time.',
	};

	const message = said ?? failure.message ?? 'Event Schedule did not answer';

	// A new error, not this one wrapped: n8n's request helper has wrapped it already, and given a
	// NodeApiError the constructor hands the same one back with its own general words.
	return new NodeApiError(node, { message } as JsonObject, {
		message,
		description: advice[status],
		httpCode: status ? String(status) : undefined,
		itemIndex,
	});
}

export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	{ qs, body }: { qs?: IDataObject; body?: IDataObject } = {},
): Promise<Answer> {
	const credentials = await this.getCredentials('eventScheduleApi');

	const answer = (await this.helpers.httpRequestWithAuthentication.call(this, 'eventScheduleApi', {
		method,
		url: apiUrl(String(credentials.baseUrl)) + path,
		qs,
		body,
		json: true,
		headers: { Accept: 'application/json' },
	})) as unknown;

	if (answer === null || typeof answer !== 'object' || !('data' in answer)) {
		throw new NodeOperationError(
			this.getNode(),
			"The address in 'Base URL' did not answer as Event Schedule does",
			{
				description:
					'Open the credential and check the address. It is https://eventschedule.com, or the address of your own install.',
			},
		);
	}

	return answer as Answer;
}

/** The rows of a list, page after page, up to a limit when one is given. */
export async function apiRequestAll(
	this: Context,
	path: string,
	qs: IDataObject = {},
	limit = Infinity,
): Promise<IDataObject[]> {
	const rows: IDataObject[] = [];
	// The page size never changes between two pages: page 2 of another size starts somewhere else.
	const perPage = Math.min(PAGE_SIZE, limit);

	for (let page = 1; ; page++) {
		const answer = await apiRequest.call(this, 'GET', path, {
			qs: { ...qs, page, per_page: perPage },
		});
		rows.push(...(answer.data as IDataObject[]));

		if (rows.length >= limit || page >= Number(answer.meta?.last_page ?? 1)) {
			return rows.slice(0, limit === Infinity ? undefined : limit);
		}
	}
}
