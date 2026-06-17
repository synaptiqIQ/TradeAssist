import { EmbeddingProvider } from './embeddingProvider';

function deterministicVectorFromText(text: string, dims = 16): number[] {
  const vector = new Array(dims).fill(0);
  const normalized = text.toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    const charCode = normalized.charCodeAt(i);
    const bucket = i % dims;
    vector[bucket] += (charCode % 97) / 97;
  }
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => Number((value / magnitude).toFixed(6)));
}

export class MockEmbeddingProvider implements EmbeddingProvider {
  async embedText(text: string): Promise<number[]> {
    return deterministicVectorFromText(text);
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return texts.map((text) => deterministicVectorFromText(text));
  }
}

export const mockEmbeddingProvider = new MockEmbeddingProvider();
