export interface RedactionResult {
  redactedText: string;
  totalRedacted: number;
  breakdown: {
    emails: number;
    phones: number;
    urls: number;
    candidateHeaders: number;
  };
}

export function redactPII(input: string): RedactionResult {
  let text = input;
  let emails = 0;
  let phones = 0;
  let urls = 0;
  let candidateHeaders = 0;

  // Redact email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    emails += 1;
    return "[REDACTED_EMAIL]";
  });

  // Redact LinkedIn / GitHub / personal URLs
  text = text.replace(/https?:\/\/[^\s,)]+|www\.[^\s,)]+|linkedin\.com\/in\/[^\s,)]+|github\.com\/[^\s,)]+/gi, () => {
    urls += 1;
    return "[REDACTED_URL]";
  });

  // Redact phone numbers (Indian & international formats, 10+ digits)
  text = text.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}\b/g, (match) => {
    const digits = match.replace(/\D/g, "");
    // Avoid redacting years like 2020-2024 or small counts
    if (digits.length < 10 || digits.length > 15) return match;
    phones += 1;
    return "[REDACTED_PHONE]";
  });

  // Redact explicit Name / Address / DOB lines
  text = text.replace(/^(Name|Candidate Name|Address|Location|DOB|Date of Birth|Phone|Email|Mobile)\s*:\s*.+$/gim, (line, label: string) => {
    if (/^(Location)$/i.test(label)) {
      return line;
    }
    candidateHeaders += 1;
    return `${label}: [REDACTED]`;
  });

  return {
    redactedText: text,
    totalRedacted: emails + phones + urls + candidateHeaders,
    breakdown: { emails, phones, urls, candidateHeaders },
  };
}
