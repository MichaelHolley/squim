/// <reference types="unplugin-icons/types/svelte5" />

import type { User, Session } from 'better-auth';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			user?: User;
			session?: Session;
		}

		// interface Error {}
		interface PageData {
			user: Pick<User, 'id' | 'name' | 'email'> | null;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
