import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isTauriAppPlatform } from '@/services/environment';
import type { TTSVoice } from '../types';
import type { SpeechProvider, SpeechSynthesisRequest, SpeechSynthesisResult } from './types';

// TEMPORARY PROOF OF CONCEPT ONLY. These values are deliberately hard-coded.
// This must not be merged as a production credential-storage solution.
export const OPENAI_TTS_BASE_URL = 'http://causal:8080';
export const OPENAI_TTS_API_KEY = 'blah';
export const OPENAI_TTS_MODEL = '';
export const OPENAI_TTS_VOICE = '';

const MIN_AUDIO_BYTES = 32;
const MAX_ERROR_BODY_CHARS = 512;

export class OpenAICompatibleSpeechProvider implements SpeechProvider {
  readonly id = 'openai-compatible-tts';
  readonly label = 'OpenAI-compatible TTS';
  readonly fallbackVoiceId = OPENAI_TTS_VOICE;
  readonly cacheable = false;

  async init(): Promise<boolean> {
    return true;
  }

  async getAllVoices(): Promise<TTSVoice[]> {
    return [{ id: OPENAI_TTS_VOICE, name: OPENAI_TTS_VOICE, lang: 'en-US' }];
  }

  async synthesize(
    req: SpeechSynthesisRequest,
    signal: AbortSignal,
  ): Promise<SpeechSynthesisResult> {
    // Tauri's native HTTP transport avoids WebView CORS and supports private-LAN
    // endpoints. Browser builds retain ordinary fetch for local development.
    const transport = isTauriAppPlatform() ? tauriFetch : globalThis.fetch;
    const response = await transport(`${OPENAI_TTS_BASE_URL}/v1/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${OPENAI_TTS_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OPENAI_TTS_MODEL,
        voice: OPENAI_TTS_VOICE,
        input: req.text,
        response_format: 'mp3',
      }),
      signal,
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, MAX_ERROR_BODY_CHARS).trim();
      throw new Error(
        `OpenAI-compatible TTS request failed (${response.status} ${response.statusText})${detail ? `: ${detail}` : ''}`,
      );
    }

    const received = await response.arrayBuffer();
    if (received.byteLength < MIN_AUDIO_BYTES) {
      throw new Error(
        `OpenAI-compatible TTS returned an invalid audio response (${received.byteLength} bytes)`,
      );
    }
    // decodeAudioData may detach its input; always transfer a provider-owned copy.
    const audio = received.slice(0);
    return { audio, boundaries: [] };
  }
}
