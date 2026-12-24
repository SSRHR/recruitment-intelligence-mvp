import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";

interface FileDropzoneProps {
  label: string;
  helperText: string;
  onTextExtracted: (text: string, filename: string) => void;
  disabled?: boolean;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

export function FileDropzone({
  label,
  helperText,
  onTextExtracted,
  disabled = false,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedMeta, setUploadedMeta] = useState<{
    filename: string;
    fileType: string;
    charCount: number;
    usedOcr: boolean;
  } | null>(null);

  const processFile = async (file: File) => {
    setError(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".doc") && !lower.endsWith(".docx")) {
      setError("Legacy .doc files are not supported. Please save as .docx or .pdf.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File exceeds the 10 MB upload limit.");
      return;
    }

    setIsParsing(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const response = await fetch("/api/parse-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to extract text from file.");
      }
      setUploadedMeta({
        filename: data.filename,
        fileType: data.fileType,
        charCount: data.charCount,
        usedOcr: Boolean(data.usedOcr),
      });
      onTextExtracted(data.text, data.filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse uploaded file.");
    } finally {
      setIsParsing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        role="button"
        tabIndex={disabled || isParsing ? -1 : 0}
        onClick={() => {
          if (!disabled && !isParsing) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled && !isParsing) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isParsing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (disabled || isParsing) return;
          const file = e.dataTransfer.files?.[0];
          if (file) void processFile(file);
        }}
        className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border border-dashed transition-all duration-200 cursor-pointer ${
          isDragging
            ? "border-[#0F2942] bg-[#0F2942]/[0.05] scale-[1.01]"
            : "border-slate-300/90 bg-[#F5F5F7] hover:border-slate-400 hover:bg-slate-200/50"
        } ${disabled || isParsing ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processFile(file);
          }}
        />
        <div className="flex items-center gap-2.5 min-w-0">
          {isParsing ? (
            <Loader2 className="w-4 h-4 text-[#0F2942] animate-spin shrink-0" />
          ) : uploadedMeta ? (
            <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <Upload className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-800 truncate">
              {isParsing
                ? "Extracting text..."
                : uploadedMeta
                ? uploadedMeta.filename
                : label}
            </div>
            <div className="text-[11px] text-slate-500 truncate tabular-nums">
              {uploadedMeta
                ? `${uploadedMeta.fileType.toUpperCase()} · ${uploadedMeta.charCount.toLocaleString()} chars extracted${uploadedMeta.usedOcr ? " (OCR)" : ""}`
                : helperText}
            </div>
          </div>
        </div>

        {uploadedMeta && !isParsing && (
          <button
            type="button"
            aria-label="Clear uploaded file info"
            onClick={(e) => {
              e.stopPropagation();
              setUploadedMeta(null);
              setError(null);
            }}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div className="text-xs text-red-700 px-1">
          {error}
        </div>
      )}
    </div>
  );
}
