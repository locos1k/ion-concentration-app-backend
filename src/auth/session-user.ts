export interface SessionUser {
  id: number;
  username: string;
}

export interface SessionPayload extends SessionUser {
  expiresAt: number;
}

export const SESSION_COOKIE = 'sessionId';
