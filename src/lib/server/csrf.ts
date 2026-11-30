const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const formContentTypes = new Set([
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/plain'
]);

// OAuth clients post form-encoded bodies here from outside a browser, without an Origin header; client credentials and one-time codes protect them instead.
const oauthClientEndpoints = new Set(
	['token', 'revoke', 'introspect'].map((endpoint) => `/api/auth/oauth2/${endpoint}`)
);

/** Mirrors SvelteKit's form CSRF check, which `csrf.trustedOrigins: ['*']` turns off so OAuth client endpoints can be exempted. */
export function isCrossSiteFormSubmission(request: Request, url: URL): boolean {
	if (!mutatingMethods.has(request.method)) return false;
	if (oauthClientEndpoints.has(url.pathname)) return false;

	const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
	if (contentType && !formContentTypes.has(contentType)) return false;

	return request.headers.get('origin') !== url.origin;
}
