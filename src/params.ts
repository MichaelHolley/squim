import { defineParams } from '@sveltejs/kit/params';
// The build loads this file with plain Node, which can't map `#lib/*.js` onto the `.ts` source.
import { diagramIdSchema } from './lib/diagram/schema.ts';

export const params = defineParams({ diagramId: diagramIdSchema });
