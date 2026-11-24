import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sets = {
	carbon: require('@iconify-json/carbon/icons.json'),
	si: require('@iconify-json/simple-icons/icons.json')
};

/** Squim key → `set:name`. Keys are what agents type, so name the concept, not the source icon. */
const curated = {
	// People and clients
	user: 'carbon:user',
	users: 'carbon:user-multiple',
	admin: 'carbon:user-admin',
	team: 'carbon:group',
	browser: 'carbon:application-web',
	mobile: 'carbon:mobile',
	desktop: 'carbon:laptop',
	devices: 'carbon:devices',
	bot: 'carbon:bot',
	partner: 'carbon:partnership',
	enterprise: 'carbon:enterprise',
	building: 'carbon:building',
	store: 'carbon:store',
	factory: 'carbon:industry',

	// Compute and runtime
	server: 'carbon:bare-metal-server',
	vm: 'carbon:virtual-machine',
	container: 'carbon:container-software',
	'container-image': 'carbon:container-image',
	registry: 'carbon:container-registry',
	pod: 'carbon:kubernetes-pod',
	'worker-node': 'carbon:kubernetes-worker-node',
	'control-plane': 'carbon:kubernetes-control-plane-node',
	operator: 'carbon:kubernetes-operator',
	function: 'carbon:function',
	microservices: 'carbon:microservices-1',
	application: 'carbon:application',
	chip: 'carbon:chip',
	'batch-job': 'carbon:batch-job',
	edge: 'carbon:edge-node',
	cloud: 'carbon:cloud',
	'cloud-services': 'carbon:cloud-services',
	satellite: 'carbon:cloud-satellite',
	iot: 'carbon:iot-platform',

	// APIs and integration
	api: 'carbon:api',
	webhook: 'carbon:webhook',
	gateway: 'carbon:gateway-api',
	'load-balancer': 'carbon:load-balancer-application',
	proxy: 'carbon:server-proxy',
	connect: 'carbon:connect',
	plug: 'carbon:plug',
	link: 'carbon:link',

	// Data and storage
	database: 'carbon:data-base',
	table: 'carbon:data-table',
	sql: 'carbon:sql',
	'structured-data': 'carbon:data-structured',
	blob: 'carbon:data-blob',
	'object-storage': 'carbon:object-storage',
	'block-storage': 'carbon:block-storage',
	'file-storage': 'carbon:file-storage',
	'storage-pool': 'carbon:storage-pool',
	backup: 'carbon:data-backup',
	archive: 'carbon:archive',
	save: 'carbon:save',
	'data-collection': 'carbon:data-collection',
	'data-share': 'carbon:data-share',
	transform: 'carbon:transform-code',
	enrich: 'carbon:data-enrichment',
	cache: 'carbon:flash',

	// Messaging and events
	queue: 'carbon:queued',
	'message-queue': 'carbon:message-queue',
	stream: 'carbon:flow-stream',
	event: 'carbon:event',
	send: 'carbon:send',
	email: 'carbon:email',
	chat: 'carbon:chat',
	chatbot: 'carbon:chat-bot',
	notification: 'carbon:notification',
	phone: 'carbon:phone',

	// Networking
	network: 'carbon:network-3',
	vpc: 'carbon:virtual-private-cloud',
	dns: 'carbon:dns-services',
	cdn: 'carbon:content-delivery-network',
	internet: 'carbon:earth',
	globe: 'carbon:globe',
	router: 'carbon:router',
	vpn: 'carbon:vpn',
	firewall: 'carbon:firewall',
	'hybrid-network': 'carbon:hybrid-networking',

	// Security and identity
	lock: 'carbon:locked',
	key: 'carbon:password',
	certificate: 'carbon:certificate',
	security: 'carbon:security',
	identity: 'carbon:id-management',
	fingerprint: 'carbon:fingerprint-recognition',
	policy: 'carbon:policy',
	hsm: 'carbon:ibm-cloud-hyper-protect-crypto-services',

	// Observability
	logs: 'carbon:cloud-logging',
	monitoring: 'carbon:cloud-monitoring',
	metrics: 'carbon:meter',
	analytics: 'carbon:analytics',
	dashboard: 'carbon:dashboard',
	chart: 'carbon:chart-line',
	search: 'carbon:search',
	health: 'carbon:health-cross',

	// Delivery and code
	code: 'carbon:code',
	terminal: 'carbon:terminal',
	'git-repo': 'carbon:git-repo',
	branch: 'carbon:branch',
	fork: 'carbon:fork',
	build: 'carbon:build-tool',
	deploy: 'carbon:deploy',
	package: 'carbon:package',
	rocket: 'carbon:rocket',
	settings: 'carbon:settings',
	config: 'carbon:settings-adjust',

	// Workflow and logic
	workflow: 'carbon:flow',
	'data-flow': 'carbon:flow-data',
	automation: 'carbon:workflow-automation',
	task: 'carbon:task',
	checklist: 'carbon:list-checked',
	rule: 'carbon:rule',
	'decision-tree': 'carbon:decision-tree',
	filter: 'carbon:filter',
	repeat: 'carbon:repeat',
	sync: 'carbon:renew',
	scheduler: 'carbon:time',
	calendar: 'carbon:calendar',
	ai: 'carbon:ai',
	model: 'carbon:machine-learning-model',
	idea: 'carbon:idea',

	// Business
	payment: 'carbon:purchase',
	wallet: 'carbon:wallet',
	cart: 'carbon:shopping-cart',
	receipt: 'carbon:receipt',
	currency: 'carbon:currency',
	product: 'carbon:product',
	delivery: 'carbon:delivery-truck',
	location: 'carbon:location',
	map: 'carbon:map',

	// Content and status
	document: 'carbon:document',
	pdf: 'carbon:document-pdf',
	report: 'carbon:report',
	folder: 'carbon:folder',
	book: 'carbon:book',
	image: 'carbon:image',
	video: 'carbon:video',
	printer: 'carbon:printer',
	upload: 'carbon:upload',
	download: 'carbon:download',
	tag: 'carbon:tag',
	star: 'carbon:star',
	flag: 'carbon:flag',
	check: 'carbon:checkmark',
	error: 'carbon:error',
	warning: 'carbon:warning',
	info: 'carbon:information',
	help: 'carbon:help',
	power: 'carbon:power',

	// Brands: infrastructure and cloud
	kubernetes: 'si:kubernetes',
	docker: 'si:docker',
	podman: 'si:podman',
	helm: 'si:helm',
	rancher: 'si:rancher',
	openshift: 'si:redhatopenshift',
	terraform: 'si:terraform',
	pulumi: 'si:pulumi',
	ansible: 'si:ansible',
	linux: 'si:linux',
	ubuntu: 'si:ubuntu',
	debian: 'si:debian',
	redhat: 'si:redhat',
	windows: 'si:windows',
	apple: 'si:apple',
	android: 'si:android',
	aws: 'si:amazonwebservices',
	'aws-s3': 'si:amazons3',
	'aws-lambda': 'si:awslambda',
	'aws-ec2': 'si:amazonec2',
	'aws-eks': 'si:amazoneks',
	'aws-rds': 'si:amazonrds',
	'aws-sqs': 'si:amazonsqs',
	'aws-dynamodb': 'si:amazondynamodb',
	azure: 'si:microsoftazure',
	gcp: 'si:googlecloud',
	'gcp-bigquery': 'si:googlebigquery',
	'gcp-storage': 'si:googlecloudstorage',
	cloudflare: 'si:cloudflare',
	'cloudflare-workers': 'si:cloudflareworkers',
	vercel: 'si:vercel',
	netlify: 'si:netlify',
	heroku: 'si:heroku',
	flyio: 'si:flydotio',
	render: 'si:render',
	railway: 'si:railway',
	digitalocean: 'si:digitalocean',
	hetzner: 'si:hetzner',
	firebase: 'si:firebase',
	supabase: 'si:supabase',

	// Brands: networking and service mesh
	nginx: 'si:nginx',
	apache: 'si:apache',
	caddy: 'si:caddy',
	traefik: 'si:traefikproxy',
	envoy: 'si:envoyproxy',
	istio: 'si:istio',
	kong: 'si:kong',
	consul: 'si:consul',
	nomad: 'si:nomad',
	vault: 'si:vault',
	letsencrypt: 'si:letsencrypt',

	// Brands: data
	postgresql: 'si:postgresql',
	mysql: 'si:mysql',
	mariadb: 'si:mariadb',
	sqlserver: 'si:microsoftsqlserver',
	oracle: 'si:oracle',
	sqlite: 'si:sqlite',
	mongodb: 'si:mongodb',
	redis: 'si:redis',
	cassandra: 'si:apachecassandra',
	cockroachdb: 'si:cockroachlabs',
	clickhouse: 'si:clickhouse',
	duckdb: 'si:duckdb',
	neo4j: 'si:neo4j',
	elasticsearch: 'si:elasticsearch',
	opensearch: 'si:opensearch',
	qdrant: 'si:qdrant',
	snowflake: 'si:snowflake',
	databricks: 'si:databricks',
	spark: 'si:apachespark',
	airflow: 'si:apacheairflow',
	dbt: 'si:dbt',
	minio: 'si:minio',
	prisma: 'si:prisma',
	hasura: 'si:hasura',

	// Brands: messaging and workflow
	kafka: 'si:apachekafka',
	rabbitmq: 'si:rabbitmq',
	nats: 'si:natsdotio',
	pulsar: 'si:apachepulsar',
	celery: 'si:celery',
	temporal: 'si:temporal',
	zapier: 'si:zapier',
	n8n: 'si:n8n',

	// Brands: observability
	prometheus: 'si:prometheus',
	grafana: 'si:grafana',
	datadog: 'si:datadog',
	newrelic: 'si:newrelic',
	sentry: 'si:sentry',
	opentelemetry: 'si:opentelemetry',
	jaeger: 'si:jaeger',
	elastic: 'si:elastic',
	kibana: 'si:kibana',
	splunk: 'si:splunk',
	pagerduty: 'si:pagerduty',
	posthog: 'si:posthog',
	mixpanel: 'si:mixpanel',
	'google-analytics': 'si:googleanalytics',

	// Brands: delivery
	git: 'si:git',
	github: 'si:github',
	'github-actions': 'si:githubactions',
	gitlab: 'si:gitlab',
	bitbucket: 'si:bitbucket',
	jenkins: 'si:jenkins',
	circleci: 'si:circleci',
	argo: 'si:argo',
	flux: 'si:flux',

	// Brands: identity
	auth0: 'si:auth0',
	okta: 'si:okta',
	keycloak: 'si:keycloak',
	openid: 'si:openid',
	jwt: 'si:jsonwebtokens',

	// Brands: languages and frameworks
	nodejs: 'si:nodedotjs',
	deno: 'si:deno',
	bun: 'si:bun',
	typescript: 'si:typescript',
	javascript: 'si:javascript',
	python: 'si:python',
	go: 'si:go',
	rust: 'si:rust',
	java: 'si:openjdk',
	dotnet: 'si:dotnet',
	php: 'si:php',
	ruby: 'si:ruby',
	react: 'si:react',
	svelte: 'si:svelte',
	vue: 'si:vuedotjs',
	angular: 'si:angular',
	nextjs: 'si:nextdotjs',
	django: 'si:django',
	fastapi: 'si:fastapi',
	spring: 'si:spring',
	express: 'si:express',
	graphql: 'si:graphql',
	trpc: 'si:trpc',
	openapi: 'si:openapiinitiative',
	swagger: 'si:swagger',

	// Brands: AI
	openai: 'si:openai',
	anthropic: 'si:anthropic',
	claude: 'si:claude',
	gemini: 'si:googlegemini',
	mistral: 'si:mistralai',
	huggingface: 'si:huggingface',
	ollama: 'si:ollama',
	langchain: 'si:langchain',

	// Brands: SaaS and communication
	stripe: 'si:stripe',
	paypal: 'si:paypal',
	shopify: 'si:shopify',
	salesforce: 'si:salesforce',
	twilio: 'si:twilio',
	sendgrid: 'si:sendgrid',
	mailgun: 'si:mailgun',
	gmail: 'si:gmail',
	slack: 'si:slack',
	discord: 'si:discord',
	telegram: 'si:telegram',
	whatsapp: 'si:whatsapp',
	jira: 'si:jira',
	confluence: 'si:confluence',
	notion: 'si:notion',
	linear: 'si:linear',
	figma: 'si:figma',
	'google-drive': 'si:googledrive',
	dropbox: 'si:dropbox',
	'google-maps': 'si:googlemaps'
};

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const n = (value) => Number(value);

function toPaths(ref) {
	const [prefix, name] = ref.split(':');
	const set = sets[prefix];
	const icon = set.icons[set.aliases?.[name]?.parent ?? name];
	if (!icon) throw new Error(`Unknown icon ${ref}`);

	const paths = [];
	for (const [tag, kind] of icon.body.matchAll(/<(\w+)\b[^>]*>/g)) {
		if (attr(tag, 'fill') === 'none' || attr(tag, 'transform')) {
			if (attr(tag, 'transform')) throw new Error(`${ref}: transforms are not supported`);
			continue;
		}
		const evenOdd = attr(tag, 'fill-rule') === 'evenodd' ? { evenOdd: true } : {};
		if (kind === 'path') {
			paths.push({ d: attr(tag, 'd'), ...evenOdd });
		} else if (kind === 'circle') {
			const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => n(attr(tag, a)));
			paths.push({ d: `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z` });
		} else {
			throw new Error(`${ref}: <${kind}> is not supported`);
		}
	}

	return { size: icon.width ?? set.width, paths };
}

const icons = Object.fromEntries(Object.entries(curated).map(([key, ref]) => [key, toPaths(ref)]));

const header =
	'// Generated by scripts/build-icons.mjs from IBM Carbon (Apache-2.0) and Simple Icons (CC0-1.0). Run `pnpm run icons`.';

writeFileSync(
	new URL('../src/lib/diagram/icon-keys.ts', import.meta.url),
	`${header}
export const iconKeys = ${JSON.stringify(Object.keys(icons))} as const;

export type IconKey = (typeof iconKeys)[number];
`
);

writeFileSync(
	new URL('../src/lib/server/diagram/icons.ts', import.meta.url),
	`${header}
import type { IconKey } from '#lib/diagram/icon-keys.js';
import type { IconGlyph } from '#lib/diagram/schema.js';

export const icons: Record<IconKey, IconGlyph> = ${JSON.stringify(icons)};
`
);

console.log(`Wrote ${Object.keys(icons).length} icons`);
