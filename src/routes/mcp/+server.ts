import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { RequestHandler } from './$types';
import { createMcpServer } from '#lib/server/mcp.js';

const handle: RequestHandler = async ({ request, url }) => {
	const server = createMcpServer(url.origin);
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});

	await server.connect(transport);
	return transport.handleRequest(request);
};

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
