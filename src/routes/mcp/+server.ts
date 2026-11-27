import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { requireMcpAuth } from '@better-auth/mcp';
import type { RequestHandler } from './$types';
import { auth, diagramsScope, mcpResource, mcpResourceMetadata } from '#lib/server/auth.js';
import { hasConsent } from '#lib/server/connections.js';
import { createMcpServer } from '#lib/server/mcp.js';

const handleMcp = requireMcpAuth(
	auth,
	async (request, claims) => {
		if (!claims.sub || typeof claims.azp !== 'string' || !hasConsent(claims.sub, claims.azp)) {
			return Response.json(
				{
					jsonrpc: '2.0',
					error: { code: -32000, message: 'This connection was revoked' },
					id: null
				},
				{
					status: 401,
					headers: {
						'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${mcpResourceMetadata}", scope="${diagramsScope}"`
					}
				}
			);
		}

		const server = createMcpServer({ origin: new URL(request.url).origin, userId: claims.sub });
		const transport = new WebStandardStreamableHTTPServerTransport({
			sessionIdGenerator: undefined,
			enableJsonResponse: true
		});

		await server.connect(transport);
		return transport.handleRequest(request);
	},
	{ resource: mcpResource, requiredScopes: [diagramsScope] }
);

const handle: RequestHandler = ({ request }) => handleMcp(request);

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
