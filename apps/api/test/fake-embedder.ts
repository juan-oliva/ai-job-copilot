import { EmbeddingError, type Embedder, type InputType } from '../src/embeddings/voyage-client.js';
import { fakeEmbedding } from './fake-embedding.js';

export class FakeEmbedder implements Embedder {
  down = false;
  requests: { texts: string[]; inputType: InputType }[] = [];

  embed(texts: string[], inputType: InputType): Promise<number[][]> {
    this.requests.push({ texts, inputType });
    if (this.down) return Promise.reject(new EmbeddingError('Voyage answered 503'));
    return Promise.resolve(texts.map(fakeEmbedding));
  }
}
