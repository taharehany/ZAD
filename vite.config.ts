import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

function parentDirectoryHasIoError() {
	try {
		readdirSync(new URL("../", import.meta.url));
		return false;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "EIO") return true;
		throw error;
	}
}

export default defineConfig(({ command }) => ({
	base: "./",
	// A mount can expose this checkout while failing to list its parent.
	// Our browser dependencies support ESM without esbuild prebundling.
	optimizeDeps: command === "serve" && parentDirectoryHasIoError()
		? { noDiscovery: true, include: [] }
		: undefined,
	plugins: [
		vue(),
		tailwindcss(),
		{
			name: "zad-static-shell",
			apply: "build",
			generateBundle: {
				order: "post",
				handler(_, bundle) {
					const template = readFileSync(
						new URL("./src/app/sw.template.js", import.meta.url),
						"utf8",
					);
					const publicPaths = [
						"manifest.webmanifest",
						"icon.svg",
						"icon-192.png",
						"icon-512.png",
					];
					const paths = [
						...new Set([
							...Object.keys(bundle),
							...publicPaths,
							"index.html",
						]),
					].filter((path) => !path.endsWith(".map"));
					const version = createHash("sha256").update(template);
					for (const path of publicPaths)
						version.update(
							readFileSync(new URL("./public/" + path, import.meta.url)),
						);
					for (const key of Object.keys(bundle).sort()) {
						const asset = bundle[key];
						version.update(
							asset.type === "chunk" ? asset.code : asset.source,
						);
					}
					const source = template
						.replace(
							"/* __CACHE__ */ ''",
							JSON.stringify(version.digest("hex").slice(0, 12)),
						)
						.replace("/* __FILES__ */ []", JSON.stringify(paths));
					this.emitFile({ type: "asset", fileName: "sw.js", source });
				},
			},
		},
	],
}));
