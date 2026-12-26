declare module 'pagedjs' {
	export class Previewer {
		preview(content?: unknown, stylesheets?: unknown, renderTo?: unknown): Promise<{ total: number }>;
	}
}
