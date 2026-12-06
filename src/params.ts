import { defineParams } from '@sveltejs/kit/params';
// The build loads this file with plain Node, which can't map `#lib/*.js` onto the `.ts` source.
import { artifactIdSchema } from './lib/artifact/schema.ts';

export const params = defineParams({ artifactId: artifactIdSchema });
