import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class EventScheduleApi implements ICredentialType {
	name = 'eventScheduleApi';

	displayName = 'Event Schedule API';

	icon: Icon = {
		light: 'file:../icons/eventschedule.svg',
		dark: 'file:../icons/eventschedule.dark.svg',
	};

	documentationUrl = 'https://eventschedule.com/docs/developer/api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'In Event Schedule, open Settings, choose the Developers tab, and turn on the API to get a key',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://eventschedule.com',
			required: true,
			placeholder: 'e.g. https://events.example.com',
			description: 'Change this only if you selfhost Event Schedule: the address of your own install',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.trim().replace(/\\/+$/, "").replace(/\\/api$/, "")}}/api',
			url: '/schedules',
			qs: { per_page: 1 },
			headers: { Accept: 'application/json' },
			method: 'GET',
		},
	};
}
