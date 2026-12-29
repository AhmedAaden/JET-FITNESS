import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !apiKey.trim()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add a Gemini API key in Settings > Secrets to generate AI plans.',
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const statusCode =
    typeof (error as { statusCode?: unknown })?.statusCode === 'number'
      ? ((error as { statusCode: number }).statusCode)
      : typeof (error as { status?: unknown })?.status === 'number'
        ? ((error as { status: number }).status)
        : 500;

  const rawMsg = error instanceof Error ? error.message : String(error);

  if (statusCode === 503 && rawMsg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: rawMsg };
  }
  if (rawMsg.includes('API_KEY_INVALID') || statusCode === 400 && rawMsg.toLowerCase().includes('api key')) {
    return {
      status: 400,
      message: 'Your Gemini API key appears invalid. Please check it in Settings > Secrets.',
    };
  }
  if (rawMsg.includes('PERMISSION_DENIED') || statusCode === 403) {
    return {
      status: 403,
      message: 'Permission denied by the Gemini API. Please verify your API key in Settings > Secrets.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || statusCode === 429) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Try again shortly or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMsg || 'AI plan generation failed. Please try again.',
  };
}
