import { MAX_CV_CHARACTERS, MAX_CV_PAGES } from '@copilot/shared';
import { HttpStatus, Logger } from '@nestjs/common';
import { unzipSync } from 'fflate';
import mammoth from 'mammoth';
import { extractText as extractPdfText, getDocumentProxy } from 'unpdf';
import { CodedException } from '../errors/coded.exception.js';

const MIN_CHARACTERS = 100;
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
const OLE_HEADER = Buffer.from('d0cf11e0a1b11ae1', 'hex');

const logger = new Logger('ExtractText');

const unsupported = () =>
  new CodedException(
    HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    'UNSUPPORTED_FILE',
    'This file couldn’t be read as a PDF or DOCX. Export your CV again in one of those formats.',
  );
const encrypted = () =>
  new CodedException(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'CV_ENCRYPTED',
    'This file is protected with a password. Save a copy without one and upload that.',
  );
const tooLong = (limit: string) =>
  new CodedException(
    HttpStatus.PAYLOAD_TOO_LARGE,
    'CV_TOO_LONG',
    `This CV is too long. The limit is ${limit}.`,
  );

/** Goes by the file's content: its name and declared type can say anything. */
export async function extractText(file: Buffer): Promise<string> {
  const text = (await readFile(file)).replaceAll('\0', '').trim();
  if (text.replace(/\s/g, '').length < MIN_CHARACTERS) {
    throw new CodedException(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'CV_NO_TEXT',
      'No text was found in this file, so it may be a scan or an image. Upload a version exported from your editor, where you can select the text.',
    );
  }
  if (text.length > MAX_CV_CHARACTERS) {
    throw tooLong(`${MAX_CV_CHARACTERS.toLocaleString('en')} characters`);
  }
  return text;
}

async function readFile(file: Buffer): Promise<string> {
  try {
    // The PDF header may come after other bytes, but only near the start.
    if (file.subarray(0, 1024).includes('%PDF-')) return await readPdf(file);
    if (file.subarray(0, 4).equals(Buffer.from('PK\x03\x04'))) return await readDocx(file);
  } catch (error) {
    if (error instanceof CodedException) throw error;
    // Only the name: a parser's message can quote the file.
    logger.warn(`Unreadable file: ${error instanceof Error ? error.name : 'unknown error'}`);
    throw unsupported();
  }
  // Word saves a protected DOCX inside the container that old .doc files use.
  const isOle = file.subarray(0, OLE_HEADER.length).equals(OLE_HEADER);
  if (isOle && file.includes(Buffer.from('EncryptedPackage', 'utf16le'))) throw encrypted();
  throw unsupported();
}

async function readPdf(file: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(file), { verbosity: 0 }).catch(
    (error: Error) => {
      throw error.name === 'PasswordException' ? encrypted() : error;
    },
  );
  try {
    if (pdf.numPages > MAX_CV_PAGES) throw tooLong(`${MAX_CV_PAGES} pages`);
    return (await extractPdfText(pdf, { mergePages: true })).text;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function readDocx(file: Buffer): Promise<string> {
  let isWord = false;
  let unpackedBytes = 0;
  // Reads the zip's table of contents without unpacking anything.
  unzipSync(file, {
    filter: ({ name, originalSize }) => {
      isWord ||= name === 'word/document.xml';
      unpackedBytes += originalSize;
      return false;
    },
  });
  if (!isWord) throw unsupported();
  if (unpackedBytes > MAX_UNPACKED_BYTES) {
    throw new CodedException(
      HttpStatus.PAYLOAD_TOO_LARGE,
      'FILE_TOO_LARGE',
      'This file is too large once unpacked. Remove its images and try again.',
    );
  }
  return (await mammoth.extractRawText({ buffer: file })).value;
}
