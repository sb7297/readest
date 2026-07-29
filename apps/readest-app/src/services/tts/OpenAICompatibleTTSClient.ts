import type { AppService } from '@/types/system';
import { BufferedTTSClient } from './BufferedTTSClient';
import { OpenAICompatibleSpeechProvider } from './providers/openaiCompatible';
import type { TTSCapabilities } from './TTSClient';
import type { TTSController } from './TTSController';

export class OpenAICompatibleTTSClient extends BufferedTTSClient {
  constructor(controller?: TTSController, appService?: AppService | null) {
    super(new OpenAICompatibleSpeechProvider(), controller, appService);
  }

  override getCapabilities(): TTSCapabilities {
    return { ...super.getCapabilities(), wordBoundaries: false };
  }
}
