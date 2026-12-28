import type { NestExpressApplication } from '@nestjs/platform-express';
import { strToU8, zipSync } from 'fflate';
import { createApp } from './create-app.js';
import { fixture, visitor } from './cv-client.js';

const MB = 1024 * 1024;

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createApp();
});
afterAll(() => app.close());

/** A real program starts with "MZ". */
const program = (bytes: number) => Buffer.concat([Buffer.from('MZ'), Buffer.alloc(bytes - 2)]);
const zip = (files: Record<string, Uint8Array>) => Buffer.from(zipSync(files));
const oleFile = (content: string) =>
  Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.from(content, 'utf16le')]);

function docxWith(text: string) {
  const body = `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
  const namespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return zip({
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${namespace}"><w:body>${body}</w:body></w:document>`,
    ),
  });
}

describe('rejected files', () => {
  it.each<[string, () => Buffer, number, string]>([
    ['a renamed .exe', () => program(1000), 415, 'UNSUPPORTED_FILE'],
    ['a 6 MB file', () => program(6 * MB), 413, 'FILE_TOO_LARGE'],
    ['exactly 5 MB by its type, not its size', () => program(5 * MB), 415, 'UNSUPPORTED_FILE'],
    ['a password-protected PDF', () => fixture('password.pdf'), 422, 'CV_ENCRYPTED'],
    ['a password-protected DOCX', () => oleFile('EncryptedPackage'), 422, 'CV_ENCRYPTED'],
    ['an old .doc', () => oleFile('WordDocument'), 415, 'UNSUPPORTED_FILE'],
    ['an empty file', () => Buffer.alloc(0), 415, 'UNSUPPORTED_FILE'],
    ['a damaged PDF', () => fixture('cv.pdf').subarray(0, 300), 415, 'UNSUPPORTED_FILE'],
    ['a damaged DOCX', () => fixture('cv.docx').subarray(0, 300), 415, 'UNSUPPORTED_FILE'],
    ['a zip that is not a DOCX', () => zip({ 'a.txt': strToU8('a') }), 415, 'UNSUPPORTED_FILE'],
    ['a PDF of 11 pages', () => fixture('eleven-pages.pdf'), 413, 'CV_TOO_LONG'],
    ['a text over 30,000 characters', () => docxWith('x'.repeat(30_001)), 413, 'CV_TOO_LONG'],
    [
      'a small DOCX that unpacks to over 50 MB',
      () => zip({ 'word/document.xml': new Uint8Array(51 * MB) }),
      ...([413, 'FILE_TOO_LARGE'] as const),
    ],
  ])('rejects %s', async (_name, file, status, code) => {
    const response = await visitor(app).upload(file());
    expect(response.status).toBe(status);
    expect(response.body).toMatchObject({ code });
  });

  it('accepts a text of exactly 30,000 characters', async () => {
    expect((await visitor(app).upload(docxWith('x'.repeat(30_000)))).status).toBe(201);
  });
});
