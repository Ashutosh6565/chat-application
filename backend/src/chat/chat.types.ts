export type ChatUser = {
  id: string;
  username: string;
  room: string;
};

export type ChatMessagePayload = {
  id: string;
  text: string;
  username: string;
  room: string;
  createdAt: string;
  fileName?: string | null;
  fileUrl?: string | null;
  fileMimeType?: string | null;
};

export type ChatUserSummary = ChatUser;

export type JoinRoomPayload = {
  username: string;
  room: string;
};

export type TypingPayload = {
  isTyping: boolean;
};

export type SessionEventType = 'joined' | 'left' | 'switched';
