export interface ChatAttachment {
  id: string;
  file: File;
  dataUrl: string; // base64 data URL for preview & API
  /** An object URL a video plays from (browsers do not all play data URLs); revoked when the attachment goes. */
  playUrl?: string;
}

export function isVideo(attachment: ChatAttachment): boolean {
  return attachment.file.type.startsWith("video/");
}

export function releaseAttachments(attachments: ChatAttachment[] | undefined) {
  for (const a of attachments ?? []) if (a.playUrl) URL.revokeObjectURL(a.playUrl);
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
