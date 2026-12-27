/// <reference types="unplugin-icons/types/svelte5" />

import type { User } from 'better-auth';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			user?: User;
		}

		interface PageData {
			user: Pick<User, 'id' | 'name' | 'email'> | null;
		}
	}
}

export {};
