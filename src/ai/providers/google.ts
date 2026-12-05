/**
 * @file GoogleProvider - Google Gemini API integration
 */

import { AIProvider, AIMessage, AIGenerationOptions, AIStreamResponse, ProviderConfig } from '../types';
import { Logger } from '../../utils/logger';
import { requestUrl } from 'obsidian';
import { TimeoutManager } from '../../utils/timeout-manager';

export class GoogleProvider implements AIProvider {
	name = 'Google (Gemini)';
	private config: ProviderConfig;
	private cachedModels: string[] | null = null;
	private generalSettings: { defaultTemperature: number; defaultMaxTokens: number };
	private timeoutManager: TimeoutManager;

	constructor(config: ProviderConfig, generalSettings: { defaultTemperature: number; defaultMaxTokens: number }, timeoutManager: TimeoutManager) {
		this.config = config;
		this.generalSettings = generalSettings;
		this.timeoutManager = timeoutManager;
	}

	updateConfig(config: ProviderConfig) {
		this.config = config;
	}

	isAvailable(): boolean {
		return !!this.config.apiKey;
	}

	async generateText(prompt: string, options?: AIGenerationOptions): Promise<string> {
		const messages: AIMessage[] = [{ role: 'user', content: prompt }];
		return this.chatCompletion(messages, options);
	}

	async *generateTextStream(prompt: string, options?: AIGenerationOptions): AsyncGenerator<AIStreamResponse> {
		const messages: AIMessage[] = [{ role: 'user', content: prompt }];
		yield* this.chatCompletionStream(messages, options);
	}

	private formatMessagesForGemini(messages: AIMessage[]): Array<{ role: string; parts: Array<{ text: string }> }> {
		const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];

		for (const message of messages) {
			const role = message.role === 'assistant' ? 'model' : 'user';
			contents.push({
				role,
				parts: [{ text: message.content }]
			});
		}

		// Ensure we have at least one message
		if (contents.length === 0) {
			throw new Error('No messages provided for Google API');
		}

		return contents;
	}

	async chatCompletion(messages: AIMessage[], options?: AIGenerationOptions): Promise<string> {
		if (!this.config.apiKey) {
			throw new Error('Google API key not configured');
		}

		// Use a newer model by default if no model is specified
		const model = options?.model || this.config.model || 'gemini-3.5-flash-lite';
		const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.config.apiKey}`;

		interface GoogleRequestBody {
			contents: Array<{ role: string; parts: Array<{ text: string }> }>;
			generationConfig: {
				temperature?: number;
				maxOutputTokens: number;
			};
			systemInstruction?: {
				parts: Array<{ text: string }>;
			};
		}

		const requestBody: GoogleRequestBody = {
			contents: this.formatMessagesForGemini(messages),
			generationConfig: {
				maxOutputTokens: options?.maxTokens || this.generalSettings.defaultMaxTokens
			}
		};

		// New Gemini models use their default sampling configuration.
		const usesDefaultSampling = model.startsWith('gemini-4-')
			|| model === 'gemini-3.8-flash'
			|| model === 'gemini-3.5-flash-lite';
		if (!usesDefaultSampling) {
			requestBody.generationConfig.temperature = options?.temperature || this.generalSettings.defaultTemperature;
		}

		// Add system instruction if provided (Google's proper format)
		if (options?.systemPrompt && options.systemPrompt.trim()) {
			requestBody.systemInstruction = {
				parts: [{ text: options.systemPrompt }]
			};
		}

		const response = await requestUrl({
			url: url,
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(requestBody),
			throw: false
		}).catch(() => {
			throw new Error('Google API request failed');
		});

		if (response.status !== 200) {
			const guidance = response.status === 400
				? ' (check the request format or model name)'
				: response.status === 401
					? ' (check the API key in settings)'
					: response.status === 404
						? ' (the model may not be available)'
						: response.status === 402
							? ' (check your Google AI Studio billing)'
							: response.status === 429
								? ' (rate limit exceeded)'
								: '';
			Logger.error('Google API request failed', {
				status: response.status,
				model
			});

			throw new Error(`Google API error: ${response.status}${guidance}`);
		}

		const data: unknown = response.json;
		
		
		// Check if response has valid structure
		if (!isRecord(data) || !isUnknownArray(data.candidates) || data.candidates.length === 0) {
			if (isRecord(data) && data.error) {
				throw new Error('Google API returned an error response');
			}
			throw new Error('Google API returned no candidates');
		}
		const candidate = data.candidates[0];
		if (!isRecord(candidate)) {
			throw new Error('Google API returned empty response');
		}
		const finishReason = candidate.finishReason;
		const content = isRecord(candidate.content) ? candidate.content : null;
		const parts = content && isUnknownArray(content.parts) ? content.parts : [];
		
		// Check if the response was blocked or filtered
		if (finishReason === 'SAFETY' || finishReason === 'BLOCKED') {
			throw new Error('Google API blocked the response due to safety filters');
		}
		
		// Check if we hit the token limit before generating content
		if (finishReason === 'MAX_TOKENS' && parts.length === 0) {
			throw new Error('API hit token limit before generating any content. Please increase "Default Max Tokens" in settings.');
		}
		
		// Check if response has content
		if (parts.length > 0) {
			const firstPart = parts[0];
			const text = isRecord(firstPart) && typeof firstPart.text === 'string'
				? firstPart.text
				: '';
			
			
			// If response was truncated, throw error instead of returning partial content
			if (finishReason === 'MAX_TOKENS') {
				throw new Error('Response was truncated due to token limit. Please increase "Default Max Tokens" in settings.');
			}
			
			// Make sure we have actual text content
			if (!text || text.trim().length === 0) {
				Logger.error('Google API returned empty text content');
				throw new Error('Google API returned empty text content');
			}
			
			return text;
		}
		
		throw new Error('Google API returned empty response');
	}

	async complete(systemPrompt: string, userPrompt: string, options?: AIGenerationOptions): Promise<string> {
		const messages: AIMessage[] = [{ role: 'user', content: userPrompt }];
		const completeOptions = { ...options, systemPrompt };
		return this.chatCompletion(messages, completeOptions);
	}

	async *chatCompletionStream(messages: AIMessage[], options?: AIGenerationOptions): AsyncGenerator<AIStreamResponse> {
		// Get the full response from Google, then simulate streaming with consistent chunking
		const result = await this.chatCompletion(messages, options);

		// Split result into smaller chunks for consistent typewriter effect
		const chunkSize = 3; // Characters per chunk
		for (let i = 0; i < result.length; i += chunkSize) {
			// Check if operation was aborted
			if (options?.signal?.aborted) {
				return; // Exit generator early
			}

			const chunk = result.slice(i, i + chunkSize);
			yield { content: chunk, done: false };
			// Small delay between chunks to create smooth typewriter effect
			await new Promise<void>(resolve => {
				this.timeoutManager.addTimeout(() => resolve(), 20);
			});
		}

		yield { content: '', done: true };
	}

	/**
	 * Fetch available models from Google API
	 */
	async getAvailableModels(): Promise<string[]> {
		if (!this.config.apiKey) {
			throw new Error('Google API key not configured');
		}

		// If we have cached models, return them
		if (this.cachedModels) {
			return this.cachedModels;
		}

		try {
			const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${this.config.apiKey}`;
			
			const response = await requestUrl({
				url: url,
				method: 'GET',
				headers: {
					'Content-Type': 'application/json'
				}
			});

			if (response.status !== 200) {
				throw new Error(`API request failed: ${response.status}`);
			}

			void response.json; // Validate response format
			
			// Return hardcoded current models
			const models = [
				'gemini-4-carbon',
				'gemini-4-neon',
				'gemini-4-hydrogen',
				'gemini-3.8-flash',
				'gemini-3.5-flash-lite',
			];

			this.cachedModels = models;
			return models;
			} catch {
				throw new Error('Failed to fetch Google models');
		}
	}

	/**
	 * Clear cached models
	 */
	clearModelCache(): void {
		this.cachedModels = null;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
	return Array.isArray(value);
}
