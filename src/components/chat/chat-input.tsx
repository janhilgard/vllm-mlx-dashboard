"use client";

import {
  useState,
  useCallback,
  useRef,
  KeyboardEvent,
  ClipboardEvent,
  DragEvent,
} from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FileText, Film, Send, Square, Paperclip, X } from "lucide-react";
import { AttachmentKind, ChatAttachment, fmtBytes, kindOf, releaseAttachments } from "@/types/chat";
import { cn } from "@/lib/utils";

const MB = 1024 * 1024;
const MAX_CARRIED = 90 * MB; // Splash takes a 128 MB request, and base64 adds a third
/** Splash takes a video up to 64 MB, and shares 64 MB between a request's PDFs and their rendered pages. */
const KINDS: Record<AttachmentKind, { types: string[]; max: number; one: string; many: string; formats: string }> = {
  image: { types: ["image/png", "image/jpeg", "image/gif", "image/webp"], max: 20 * MB, one: "An image", many: "images", formats: "a PNG, JPEG, GIF or WebP image" },
  pdf: { types: ["application/pdf"], max: 32 * MB, one: "A PDF", many: "PDFs", formats: "a PDF" },
  video: { types: ["video/mp4", "video/quicktime"], max: 64 * MB, one: "A video", many: "videos", formats: "an MP4 or MOV video" },
};
const ALL_KINDS = Object.keys(KINDS) as AttachmentKind[];

function fileKind(file: File): AttachmentKind | undefined {
  return ALL_KINDS.find((k) => KINDS[k].types.includes(file.type));
}

function either(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

interface ChatInputProps {
  onSend: (content: string, attachments: ChatAttachment[]) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  /** What the chosen model reads, as its server reports it: text, image, pdf, video. */
  inputs: string[];
  /** The models that read a kind of file, named when the chosen one does not. */
  modelsReading: (kind: AttachmentKind) => string[];
  /** Size of the attachments the conversation already sends with every message. */
  carriedBytes: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ChatInput({ onSend, onStop, isStreaming, disabled, inputs, modelsReading, carriedBytes }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const reads = ALL_KINDS.filter((k) => inputs.includes(k));
  const unread = (kind: AttachmentKind) => {
    const others = modelsReading(kind);
    return `This model does not read ${KINDS[kind].many}.${others.length ? ` Choose ${either(others)}.` : ""}`;
  };
  const blocked = [...new Set(attachments.map(kindOf))].filter((k) => !reads.includes(k));
  const attachLabel = `Attach ${either(reads.map((k) => KINDS[k].many))}`;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  const addFiles = async (files: FileList | File[]) => {
    const toAdd: ChatAttachment[] = [];
    const problems: string[] = [];
    let carried = carriedBytes + attachments.reduce((n, a) => n + a.file.size, 0);
    for (const file of Array.from(files)) {
      const kind = fileKind(file);
      if (!kind) problems.push(`${file.name} was not added. Attach ${either(reads.map((k) => KINDS[k].formats))}.`);
      else if (!reads.includes(kind)) problems.push(unread(kind));
      else if (file.size > KINDS[kind].max) problems.push(`${file.name} was not added. ${KINDS[kind].one} can have up to ${KINDS[kind].max / MB} MB.`);
      else if (carried + file.size > MAX_CARRIED)
        problems.push(`${file.name} was not added. One chat can carry ${MAX_CARRIED / MB} MB of attachments. Clear the chat to start again.`);
      else {
        carried += file.size;
        const dataUrl = await readFileAsDataUrl(file);
        toAdd.push({ id: crypto.randomUUID(), file, dataUrl, objectUrl: kind === "image" ? undefined : URL.createObjectURL(file) });
      }
    }
    setRefused([...new Set(problems)]);
    if (toAdd.length > 0) {
      setAttachments((prev) => [...prev, ...toAdd]);
    }
  };

  const removeAttachment = useCallback((id: string) => {
    releaseAttachments(attachments.filter((a) => a.id === id));
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, [attachments]);

  const handleSend = useCallback(() => {
    if ((!input.trim() && attachments.length === 0) || isStreaming || blocked.length > 0) return;
    onSend(input, attachments);
    setInput("");
    setAttachments([]);
    setRefused([]);
  }, [input, attachments, isStreaming, onSend, blocked.length]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = Array.from(e.clipboardData?.files ?? []).filter(fileKind);
    if (pasted.length > 0) {
      e.preventDefault();
      addFiles(pasted);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // A copy: resetting the input, so the same file can be selected again, empties its list
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) addFiles(files);
  };

  const handleAttachClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Drag & drop handlers
  const handleDragEnter = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer?.types.includes("Files")) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) addFiles(files);
  };

  const canSend = (input.trim() || attachments.length > 0) && blocked.length === 0;
  const notices = blocked.length > 0 ? blocked.map(unread) : refused;

  return (
    <div
      className={cn(
        "border-t relative transition-colors",
        isDragging && "bg-accent/50"
      )}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-primary/50 bg-accent/30 pointer-events-none">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Paperclip className="h-5 w-5" />
            {`Drop ${either(reads.map((k) => KINDS[k].many))} here`}
          </div>
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="flex gap-2 px-4 pt-3 flex-wrap">
          {attachments.map((att) => (
            <div key={att.id} className="relative group">
              {kindOf(att) === "pdf" ? (
                <div className="flex h-16 w-48 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm">
                  <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate" title={att.file.name}>{att.file.name}</p>
                    <p className="narrow text-xs text-muted-foreground">PDF, {fmtBytes(att.file.size)}</p>
                  </div>
                </div>
              ) : kindOf(att) === "video" ? (
                <>
                  <video
                    src={att.objectUrl}
                    aria-label={att.file.name}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-16 w-28 rounded-md object-cover border"
                  />
                  <span className="narrow pointer-events-none absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-background/80 px-1 text-xs">
                    <Film className="size-3" aria-hidden="true" />{fmtBytes(att.file.size)}
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.dataUrl}
                  alt={att.file.name}
                  className="h-16 w-16 rounded-md object-cover border"
                />
              )}
              <button
                aria-label={`Remove ${att.file.name}`}
                onClick={() => removeAttachment(att.id)}
                className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {notices.length > 0 && (
        <div role="alert" className="space-y-1 px-4 pt-3 text-sm text-warm">
          {notices.map((n) => <p key={n}>{n}</p>)}
        </div>
      )}

      <div className="flex items-end gap-2 p-4">
        {/* Hidden file input — use sr-only instead of hidden for browser compat */}
        <input
          ref={fileInputRef}
          type="file"
          accept={reads.flatMap((k) => KINDS[k].types).join(",")}
          multiple
          onChange={handleFileChange}
          className="sr-only"
          tabIndex={-1}
        />

        {/* Attach button — native button with explicit onClick */}
        <button
          type="button"
          onClick={handleAttachClick}
          disabled={disabled || isStreaming}
          aria-label={attachLabel}
          title={attachLabel}
          className="inline-flex items-center justify-center shrink-0 h-9 w-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          <Paperclip className="h-4 w-4" />
        </button>

        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
          className="min-h-[44px] max-h-[160px] resize-none"
          rows={1}
          disabled={disabled}
        />

        {isStreaming ? (
          <Button
            variant="destructive"
            size="icon"
            onClick={onStop}
            className="shrink-0"
          >
            <Square className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!canSend || disabled}
            className="shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
