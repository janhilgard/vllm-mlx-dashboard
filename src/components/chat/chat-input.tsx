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
import { Film, Send, Square, Paperclip, X } from "lucide-react";
import { ChatAttachment, isVideo, releaseAttachments } from "@/types/chat";
import { cn } from "@/lib/utils";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
const MB = 1024 * 1024;
const MAX_IMAGE_SIZE = 20 * MB;
const MAX_VIDEO_SIZE = 64 * MB; // the most Splash takes in one video
const MAX_CARRIED = 90 * MB; // Splash takes a 128 MB request, and base64 adds a third

interface ChatInputProps {
  onSend: (content: string, attachments: ChatAttachment[]) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  readsVideo: boolean;
  /** The models that read video, named when the chosen one does not. */
  videoModels: string[];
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

export function ChatInput({ onSend, onStop, isStreaming, disabled, readsVideo, videoModels, carriedBytes }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const acceptedTypes = readsVideo ? [...IMAGE_TYPES, ...VIDEO_TYPES] : IMAGE_TYPES;
  const noVideo = `This model does not read video.${videoModels.length ? ` Choose ${videoModels.join(" or ")}.` : ""}`;
  const videoBlocked = !readsVideo && attachments.some(isVideo);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const toAdd: ChatAttachment[] = [];
    const problems: string[] = [];
    let carried = carriedBytes + attachments.reduce((n, a) => n + a.file.size, 0);
    for (const file of Array.from(files)) {
      const video = VIDEO_TYPES.includes(file.type);
      const limit = video ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
      if (video && !readsVideo) problems.push(noVideo);
      else if (!video && !IMAGE_TYPES.includes(file.type))
        problems.push(`${file.name} was not added. Attach a PNG, JPEG, GIF or WebP image${readsVideo ? ", or an MP4 or MOV video" : ""}.`);
      else if (file.size > limit) problems.push(`${file.name} was not added. ${video ? "A video" : "An image"} can have up to ${limit / MB} MB.`);
      else if (carried + file.size > MAX_CARRIED)
        problems.push(`${file.name} was not added. One chat can carry ${MAX_CARRIED / MB} MB of attachments. Clear the chat to start again.`);
      else {
        carried += file.size;
        const dataUrl = await readFileAsDataUrl(file);
        toAdd.push({ id: crypto.randomUUID(), file, dataUrl, playUrl: video ? URL.createObjectURL(file) : undefined });
      }
    }
    setRefused([...new Set(problems)]);
    if (toAdd.length > 0) {
      setAttachments((prev) => [...prev, ...toAdd]);
    }
  }, [attachments, carriedBytes, noVideo, readsVideo]);

  const removeAttachment = useCallback((id: string) => {
    releaseAttachments(attachments.filter((a) => a.id === id));
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, [attachments]);

  const handleSend = useCallback(() => {
    if ((!input.trim() && attachments.length === 0) || isStreaming || videoBlocked) return;
    onSend(input, attachments);
    setInput("");
    setAttachments([]);
    setRefused([]);
  }, [input, attachments, isStreaming, onSend, videoBlocked]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pasted: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file" && [...IMAGE_TYPES, ...VIDEO_TYPES].includes(item.type)) {
          const file = item.getAsFile();
          if (file) pasted.push(file);
        }
      }
      if (pasted.length > 0) {
        e.preventDefault();
        addFiles(pasted);
      }
    },
    [addFiles]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        addFiles(e.target.files);
      }
      // Reset so the same file can be selected again
      e.target.value = "";
    },
    [addFiles]
  );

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

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragging(false);

      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        addFiles(files);
      }
    },
    [addFiles]
  );

  const canSend = (input.trim() || attachments.length > 0) && !videoBlocked;
  const notices = videoBlocked ? [noVideo] : refused;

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
            {readsVideo ? "Drop images or a video here" : "Drop images here"}
          </div>
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="flex gap-2 px-4 pt-3 flex-wrap">
          {attachments.map((att) => (
            <div key={att.id} className="relative group">
              {isVideo(att) ? (
                <>
                  <video
                    src={att.playUrl}
                    aria-label={att.file.name}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-16 w-28 rounded-md object-cover border"
                  />
                  <span className="narrow pointer-events-none absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-background/80 px-1 text-xs">
                    <Film className="size-3" aria-hidden="true" />{att.file.size < MB ? `${Math.ceil(att.file.size / 1024)} KB` : `${(att.file.size / MB).toFixed(1)} MB`}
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
          accept={acceptedTypes.join(",")}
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
          aria-label={readsVideo ? "Attach images or a video" : "Attach images"}
          title={readsVideo ? "Attach images or a video (MP4, MOV up to 64 MB)" : "Attach images"}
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
