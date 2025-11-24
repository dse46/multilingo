
// Fix: Define types for transcript entries
export enum Speaker {
  USER = 'user',
  MODEL = 'model',
}

export interface TranscriptEntry {
  speaker: Speaker;
  text: string;
}
