import type {
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { apiRequest, apiRequestAll } from './transport';

const PER_PAGE = 50;

async function search(
	context: ILoadOptionsFunctions,
	path: string,
	filter: string | undefined,
	page: string | undefined,
	row: (entry: Record<string, unknown>) => { name: string; value: string; url?: string },
): Promise<INodeListSearchResult> {
	const current = Number(page ?? 1);
	const answer = await apiRequest.call(context, 'GET', path, {
		qs: { page: current, per_page: PER_PAGE, ...(filter ? { name: filter } : {}) },
	});

	return {
		results: (answer.data as Array<Record<string, unknown>>).map(row),
		paginationToken:
			current < Number(answer.meta?.last_page ?? 1) ? String(current + 1) : undefined,
	};
}

export async function searchSchedules(
	this: ILoadOptionsFunctions,
	filter?: string,
	page?: string,
): Promise<INodeListSearchResult> {
	return await search(this, '/schedules', filter, page, (schedule) => ({
		name: String(schedule.name || schedule.subdomain),
		value: String(schedule.subdomain),
		url: schedule.url as string | undefined,
	}));
}

export async function searchEvents(
	this: ILoadOptionsFunctions,
	filter?: string,
	page?: string,
): Promise<INodeListSearchResult> {
	return await search(this, '/events', filter, page, (event) => ({
		name: `${String(event.name)} (${String(event.starts_at ?? '').slice(0, 10) || 'no date'})`,
		value: String(event.id),
		url: event.url as string | undefined,
	}));
}

function chosen(context: ILoadOptionsFunctions, parameter: string): string {
	return String(context.getCurrentNodeParameter(parameter, { extractValue: true }) ?? '');
}

export async function getSchedules(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const schedules = await apiRequestAll.call(this, '/schedules');

	return schedules.map((schedule) => ({
		name: String(schedule.name || schedule.subdomain),
		value: String(schedule.subdomain),
	}));
}

/** The categories of the chosen schedule, which may have renamed them, or everybody's. */
export async function getCategories(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const schedule = chosen(this, 'schedule');
	const answer = await apiRequest.call(
		this,
		'GET',
		schedule ? `/categories/${encodeURIComponent(schedule)}` : '/categories',
	);

	return (answer.data as Array<{ id: number; name: string }>).map(({ id, name }) => ({
		name,
		value: id,
	}));
}

export async function getSubSchedules(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const schedule = chosen(this, 'schedule');
	if (!schedule) return [];

	const answer = await apiRequest.call(
		this,
		'GET',
		`/schedules/${encodeURIComponent(schedule)}/groups`,
	);

	return (answer.data as Array<{ slug: string; name: string }>).map(({ slug, name }) => ({
		name,
		value: slug,
	}));
}

export async function getTicketTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const event = chosen(this, 'event');
	if (!event) return [];

	const answer = await apiRequest.call(this, 'GET', `/events/${encodeURIComponent(event)}`);
	const tickets = ((answer.data as { tickets?: unknown }).tickets ?? []) as Array<{
		id: string;
		type: string | null;
	}>;

	return tickets.map(({ id, type }) => ({ name: type || 'Ticket', value: id }));
}

export async function getVenues(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const venues = await apiRequestAll.call(this, '/schedules', { type: 'venue' });

	return venues.map((venue) => ({ name: String(venue.name), value: String(venue.id) }));
}
