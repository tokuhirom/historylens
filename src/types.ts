export type ActivityEntry = {
  url: string;
  title: string;
  category: string;
  updatedAt?: string; // Set by background.ts
  firstSeenAt?: string; // Set by background.ts on the first visit
  bodyText?: string;
};

export type LogActivityMessage = {
  type: 'log-activity';
  entry: ActivityEntry;
};

export type SuppressRecordingMessage = {
  type: 'suppress-recording';
  url: string;
};

export type RecategorizeAllMessage = {
  type: 'recategorize-all';
};

// All messages handled by the background service worker
export type BackgroundMessage =
  LogActivityMessage | SuppressRecordingMessage | RecategorizeAllMessage;

export type LogActivityResponse = {
  status: 'ok' | 'error' | 'skipped';
  error?: unknown;
};

export type UrlPattern = {
  pattern: string;
  category: string; // Changed from 'type' to 'category' for customizable labels
};

export type DomainConfig = UrlPattern[];
