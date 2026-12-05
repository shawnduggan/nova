/**
 * @file Release notes content for each version.
 *
 * Add an entry before running `npm version`. Old entries can be pruned (keep ~5).
 */

import { isVersionNewer } from './utils/version';

export interface ReleaseNotesEntry {
	version: string;
	content: string;
	isCurrent: boolean;
}

export const RELEASE_NOTES: Record<string, string> = {
	// Add entries before running `npm version`. The $release-nova-plugin workflow handles this.
	'1.8.7': [
		"## What's New in Nova 1.8.7",
		"",
		"### Updated AI models",
		"",
		"- **Claude:** Fable 5.2 and Haiku 5.5 replace Fable 5.1 and Haiku 4.5 in the model picker. Fable 5.2 is cheaper than 5.1, and Haiku 5.5 can handle much longer documents than 4.5.",
		"- **OpenAI:** GPT-6.2 Astra and Sol replace GPT-6 Astra and Sol. GPT-6 Luna stays in the list.",
		"- **Gemini:** Gemini 4 Carbon, Neon and Hydrogen join 3.8 Flash and 3.5 Flash-Lite. Carbon needs a paid Google API plan.",
		"- **Your saved model carries over:** If you picked a model that's no longer in the list, Nova keeps using it, as long as your provider account has access to it.",
		"",
		"### Fixes",
		"",
		"- **Clearer Google billing errors:** When your Google AI Studio credits run out, Nova now tells you to check your billing instead of just showing error 402.",
		"",
		"### Provider privacy",
		"",
		"- **Check Fable's retention rules before you use it:** [Claude Fable 5.2 needs 30-day data retention](https://platform.claude.com/docs/en/models/fable-5-2/overview), and zero data retention only works with Anthropic's approval. Nova still sends requests straight to the provider you choose and doesn't collect any telemetry.",
	].join('\n'),
	'1.8.6': [
		"## What's New in Nova 1.8.6",
		"",
		"### Updated AI models",
		"",
		"- **New Claude models:** Claude Opus 5.5 and Claude Sonnet 5.5 are now available.",
		"- **New OpenAI models:** GPT-6 Sol and GPT-6 Luna join GPT-6 Astra.",
		"- **Stable model choices:** The cloud model picker now focuses on stable, released models. Gemini choices are Gemini 3.8 Flash and Gemini 3.5 Flash-Lite; preview and superseded choices have been removed from the main lists.",
		"- **Saved selections are preserved:** Existing selections keep their provider routing and token limits, even when the model is no longer listed. Availability still depends on your provider account.",
	].join('\n'),
	'1.8.5': [
		"## What's New in Nova 1.8.5",
		"",
		"### Updated AI models",
		"",
		"- **Four new cloud models are available.** Choose Claude Fable 5.1, GPT-6 Astra, Gemini 3.8 Flash, or Gemini 3.5 Flash-Lite using your own provider account.",
		"- **The model picker is easier to scan.** Models are grouped by capability tier, with Fable and Astra first in their providers. Superseded choices leave the main list, while your existing saved selection remains available.",
		"",
		"### Reliability",
		"",
		"- **Claude failures are clearer.** Nova reports refusals and exhausted response limits instead of treating incomplete text as a finished answer.",
		"- **Claude connection checks stay lightweight.** Nova checks credentials with Haiku; access to your selected model is checked when you use it.",
		"",
		"### Provider privacy",
		"",
		"- **Check Fable's retention requirements before use.** [Claude Fable 5.1 requires 30-day provider retention](https://platform.claude.com/docs/en/models/fable-5-1/overview); zero data retention requires Anthropic authorization. Nova continues to send requests directly to your chosen provider and collects no plugin telemetry.",
	].join('\n'),
	'1.8.4': [
		'## What\'s New in Nova 1.8.4',
		'',
		'### Reliability',
		'',
		'- **AI provider responses fail safely.** Nova now validates malformed or incomplete responses from OpenAI, Google, and Ollama, returning clear errors instead of relying on unexpected provider data.',
		'- **Saved conversations recover cleanly.** Nova discards malformed persisted messages while preserving valid history and supported message details.',
		'- **Credential and settings saves are more resilient.** Nova can securely migrate credentials when older settings are incomplete, and each save uses one consistent snapshot while credentials are being encrypted.',
		'',
		'### Obsidian compatibility',
		'',
		'- **Nova uses current public APIs across supported versions.** Thinking notices, editing notices, sidebar elements, and dashboard sparklines now follow current Obsidian patterns while retaining compatibility with older supported releases.',
	].join('\n'),
	'1.8.3': [
		'## What\'s New in Nova 1.8.3',
		'',
		'### Reliability',
		'',
		'- **Detached windows now stay in sync.** Writing Dashboard filters and hidden states, Prose Linter review state, sidebar updates, Smart Fill indicators, resizing, and dismissal behavior now follow the Obsidian window where each view is open.',
		'- **Reloads and layout changes clean up correctly.** Nova now releases view-specific listeners, timers, and editor widgets with their owning views, avoiding stale or duplicated behavior.',
		'',
		'### Safer note and plugin data',
		'',
		'- **Metadata and tag changes use Obsidian\'s frontmatter API.** Smart Fill verifies that the same note is still active before applying AI-proposed changes and safely handles structured frontmatter values.',
		'- **Saved data is protected from overlapping writes.** Settings, conversations, and Writing Dashboard cache and history now share a serialized save path, with automatic migration of existing dashboard data.',
		'',
		'### Privacy',
		'',
		'- **Production diagnostics expose less.** Failed operations no longer include document excerpts, AI responses, provider request or response bodies, or endpoint details in production logs.',
	].join('\n'),
};

/**
 * Get release notes markdown for a given version, or null if none exist.
 */
export function getReleaseNotes(version: string): string | null {
	return RELEASE_NOTES[version] ?? null;
}

/**
 * Get the current release notes plus recent prior authored releases.
 */
export function getRecentReleaseNotes(currentVersion: string, count = 3): ReleaseNotesEntry[] {
	return Object.keys(RELEASE_NOTES)
		.filter(version => version === currentVersion || isVersionNewer(currentVersion, version))
		.sort((a, b) => {
			if (isVersionNewer(a, b)) return -1;
			if (isVersionNewer(b, a)) return 1;
			return 0;
		})
		.slice(0, count)
		.map(version => ({
			version,
			content: RELEASE_NOTES[version],
			isCurrent: version === currentVersion
		}));
}
