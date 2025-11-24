// Base64 encode function
export function encode(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Base64 decode function
export function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Custom function to decode raw PCM audio data into an AudioBuffer
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  try {
    if (!data || data.length === 0) {
      throw new Error("Input audio data is empty or invalid.");
    }
    if (ctx.state === 'closed') {
      throw new Error("AudioContext is closed and cannot be used to decode audio.");
    }

    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;

    if (frameCount <= 0) {
      throw new Error("Calculated frame count is zero. Check input data and number of channels.");
    }

    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  } catch (error) {
    console.error("Error during audio decoding:", error);
    // Re-throwing the error allows the caller (e.g., the onmessage handler)
    // to catch it and trigger the session's main error handling logic,
    // which is responsible for resource cleanup, including closing the AudioContext.
    throw error;
  }
}