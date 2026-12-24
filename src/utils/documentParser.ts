export type ParsedFileType = "pdf" | "docx" | "txt";

export interface ParsedDocumentResult {
  text: string;
  filename: string;
  fileType: ParsedFileType;
  charCount: number;
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function parseDocumentInBrowser(
  file: File
): Promise<ParsedDocumentResult> {
  if (file.size === 0) {
    throw new Error("Uploaded file appears to be empty.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File exceeds the 10 MB upload limit.");
  }

  const lowerName = file.name.toLowerCase();
  const mimeType = file.type || "";

  const isPdf = lowerName.endsWith(".pdf") || mimeType === "application/pdf";
  const isDocx =
    lowerName.endsWith(".docx") ||
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const isLegacyDoc =
    (lowerName.endsWith(".doc") && !lowerName.endsWith(".docx")) ||
    mimeType === "application/msword";
  const isText =
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md") ||
    mimeType.startsWith("text/");

  if (isLegacyDoc) {
    throw new Error(
      "Legacy binary .doc files are not supported. Please save the document as .docx or .pdf and upload again."
    );
  }

  let extracted = "";
  let fileType: ParsedFileType = "txt";

  if (isPdf) {
    fileType = "pdf";
    const arrayBuffer = await file.arrayBuffer();
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(arrayBuffer), {
      mergePages: true,
    });
    const raw = Array.isArray(result.text)
      ? result.text.join("\n\n")
      : String(result.text || "");
    extracted = cleanExtractedText(raw);

    if (extracted.length < 15) {
      throw new Error(
        "No selectable text was found in this PDF (it may be a scanned image). Please upload a text-based PDF, a .docx file, or paste the text directly."
      );
    }
  } else if (isDocx) {
    fileType = "docx";
    const arrayBuffer = await file.arrayBuffer();
    const mammothModule = await import("mammoth");
    const mammoth =
      "extractRawText" in mammothModule
        ? mammothModule
        : (mammothModule as unknown as { default: typeof mammothModule }).default;
    const result = await mammoth.extractRawText({ arrayBuffer });
    extracted = cleanExtractedText(result.value || "");
  } else if (isText) {
    fileType = "txt";
    extracted = cleanExtractedText(await file.text());
  } else {
    throw new Error(
      "Unsupported file type. Please upload a PDF (.pdf), Word (.docx), or text (.txt) file."
    );
  }

  if (!extracted || extracted.length < 15) {
    throw new Error(
      "Could not extract readable text from this file. Please try another PDF/DOCX or paste the text directly."
    );
  }

  return {
    text: extracted,
    filename: file.name,
    fileType,
    charCount: extracted.length,
  };
}
