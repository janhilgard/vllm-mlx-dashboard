export interface ChatAttachment {
  id: string;
  file: File;
  dataUrl: string; // base64 data URL for preview & API
  /** An object URL a video plays from and a PDF opens from (browsers do not all take data URLs); revoked when the attachment goes. */
  objectUrl?: string;
}

/** What an attachment is, by the names Splash gives a model's inputs. */
export type AttachmentKind = "image" | "pdf" | "video";

export function kindOf(attachment: ChatAttachment): AttachmentKind {
  const { type } = attachment.file;
  return type === "application/pdf" ? "pdf" : type.startsWith("video/") ? "video" : "image";
}

export function fmtBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function releaseAttachments(attachments: ChatAttachment[] | undefined) {
  for (const a of attachments ?? []) if (a.objectUrl) URL.revokeObjectURL(a.objectUrl);
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachment[];
  thinking: string | null;
  isStreaming?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  timestamp: number;
}
