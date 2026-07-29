import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  OpenAICompatibleSpeechProvider,
  OPENAI_TTS_API_KEY,
  OPENAI_TTS_BASE_URL,
  OPENAI_TTS_MODEL,
  OPENAI_TTS_VOICE,
} from '@/services/tts/providers/openaiCompatible';

vi.mock('@/services/environment', () => ({ isTauriAppPlatform: () => true }));
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: vi.fn() }));

const request = { lang: 'en-US', text: 'Hello there.', voice: OPENAI_TTS_VOICE, pitch: 1 };

describe('OpenAICompatibleSpeechProvider', () => {
  beforeEach(() => vi.clearAllMocks());

  test('posts the OpenAI-compatible request and returns fresh MP3 audio without boundaries', async () => {
    const bytes = new Uint8Array(64).fill(7);
    vi.mocked(tauriFetch).mockResolvedValue(new Response(bytes, { status: 200 }));
    const result = await new OpenAICompatibleSpeechProvider().synthesize(
      request,
      new AbortController().signal,
    );

    expect(tauriFetch).toHaveBeenCalledWith(
      `${OPENAI_TTS_BASE_URL}/v1/audio/speech`,
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${OPENAI_TTS_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }),
    );
    const init = vi.mocked(tauriFetch).mock.calls[0]![1]!;
    expect(JSON.parse(init.body as string)).toEqual({
      model: OPENAI_TTS_MODEL,
      voice: OPENAI_TTS_VOICE,
      input: 'Hello there.',
      response_format: 'mp3',
    });
    expect(new Uint8Array(result.audio)).toEqual(bytes);
    expect(result.audio).not.toBe(bytes.buffer);
    expect(result.boundaries).toEqual([]);
  });

  test('includes a bounded response excerpt in non-2xx errors', async () => {
    vi.mocked(tauriFetch).mockResolvedValue(new Response('x'.repeat(2_000), { status: 401 }));
    const error = await new OpenAICompatibleSpeechProvider()
      .synthesize(request, new AbortController().signal)
      .catch((caught: unknown) => caught as Error);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/401.*x{10}/);
    expect((error as Error).message.length).toBeLessThan(600);
  });

  test('forwards cancellation to the transport', async () => {
    vi.mocked(tauriFetch).mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        ),
      );
    });
    const abort = new AbortController();
    const pending = new OpenAICompatibleSpeechProvider().synthesize(request, abort.signal);
    abort.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('rejects implausibly small audio', async () => {
    vi.mocked(tauriFetch).mockResolvedValue(new Response(new Uint8Array(3), { status: 200 }));
    await expect(
      new OpenAICompatibleSpeechProvider().synthesize(request, new AbortController().signal),
    ).rejects.toThrow(/audio response/i);
  });

  test('enumerates its single hard-coded voice and is not cacheable', async () => {
    const provider = new OpenAICompatibleSpeechProvider();
    expect(await provider.getAllVoices()).toEqual([
      { id: OPENAI_TTS_VOICE, name: OPENAI_TTS_VOICE, lang: 'en-US' },
    ]);
    expect(provider.cacheable).toBe(false);
  });
});
