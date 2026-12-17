// Turns the raw error strings thrown by content-transfer-primitives and the
// run hooks into a sentence a content author can act on. The raw text is kept
// alongside as "technical details" for whoever has to debug the run.

export interface DescribedError {
  /** One plain sentence: what went wrong and what to try. */
  summary: string;
  /** The original message, for the technical-details disclosure. */
  technical: string;
}

const RULES: { test: RegExp; summary: string }[] = [
  {
    test: /Packaging did not finish within/i,
    summary:
      "The source took too long to package the content. Try again with fewer or smaller paths.",
  },
  {
    test: /packaging failed on source/i,
    summary:
      "The source environment couldn't package this content. Check that the selected items still exist there, then try again.",
  },
  {
    test: /405 Method Not Allowed/i,
    summary:
      "The destination environment doesn't accept content transfers. It may be on a version without the Content Transfer API.",
  },
  {
    test: /saveChunk failed \(HTTP \?\)|bridge\/network timeout/i,
    summary:
      "The connection to the destination dropped while sending content. Check your network and try again.",
  },
  {
    test: /saveChunk failed/i,
    summary: "The destination rejected part of the content. Try again in a moment.",
  },
  {
    test: /Failed to retrieve chunk/i,
    summary:
      "Part of the packaged content couldn't be read from the source. Try again in a moment.",
  },
  {
    test: /consumeFile: file not ready/i,
    summary:
      "The destination took too long to prepare the package for import. Try again in a moment.",
  },
  {
    test: /consumeFile failed/i,
    summary: "The destination refused to start the import.",
  },
  {
    test: /^Import failed/i,
    summary: "The destination reported that the import failed.",
  },
  {
    test: /Could not resolve the selected/i,
    summary:
      "One of the selected environments is no longer available to this app. Go back and choose the environments again.",
  },
  {
    test: /archive is corrupt|is \d+ bytes but the manifest records/i,
    summary:
      "The backup archive is damaged, so it wasn't restored. Use another copy of the backup.",
  },
];

export function describeRunError(message: string): DescribedError {
  const rule = RULES.find((r) => r.test.test(message));
  return {
    summary: rule?.summary ?? "Something went wrong during the run.",
    technical: message,
  };
}
