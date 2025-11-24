import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveSession, LiveServerMessage, Modality, Blob } from '@google/genai';
import { encode, decode, decodeAudioData } from './utils/audioUtils';
import { TranscriptEntry, Speaker } from './types';
import TranscriptView from './components/TranscriptView';
import InteractionFooter from './components/InteractionFooter';
import { MessageSquareHeart } from 'lucide-react';

const App: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sessionRef = useRef<LiveSession | null>(null);
  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const outputSources = useRef<Set<AudioBufferSourceNode>>(new Set()).current;
  const nextStartTime = useRef(0);
  const currentInputTranscription = useRef('');
  const currentOutputTranscription = useRef('');
  
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

  const createPcmBlob = (data: Float32Array): Blob => {
    const l = data.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      int16[i] = data[i] * 32768;
    }
    return {
      data: encode(new Uint8Array(int16.buffer)),
      mimeType: 'audio/pcm;rate=16000',
    };
  };

  const stopSession = useCallback(async () => {
    try {
      if (sessionRef.current) {
        sessionRef.current.close();
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (scriptProcessorRef.current) {
        scriptProcessorRef.current.disconnect();
      }
      if (mediaStreamSourceRef.current) {
        mediaStreamSourceRef.current.disconnect();
      }
      if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
        await inputAudioContextRef.current.close();
      }
      if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
        outputSources.forEach(source => source.stop());
        await outputAudioContextRef.current.close();
      }
    } catch (e) {
      console.error("Error during cleanup:", e);
    } finally {
      sessionRef.current = null;
      sessionPromiseRef.current = null;
      inputAudioContextRef.current = null;
      outputAudioContextRef.current = null;
      scriptProcessorRef.current = null;
      mediaStreamSourceRef.current = null;
      mediaStreamRef.current = null;
      outputSources.clear();
      nextStartTime.current = 0;
      currentInputTranscription.current = '';
      currentOutputTranscription.current = '';
      setIsRecording(false);
      setStatus('idle');
    }
  }, [outputSources]);

  const startSession = async () => {
    setStatus('connecting');
    setErrorMessage(null);
    setTranscript([]);

    try {
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      // Get microphone access *before* connecting to Gemini
      mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setStatus('connected');
            setIsRecording(true);
            
            if (!inputAudioContextRef.current || !mediaStreamRef.current) {
                console.error("Audio context or media stream is not available in onopen");
                setStatus('error');
                setErrorMessage("Could not start audio source.");
                stopSession();
                return;
            }

            const source = inputAudioContextRef.current.createMediaStreamSource(mediaStreamRef.current);
            mediaStreamSourceRef.current = source;

            const scriptProcessor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;

            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              const pcmBlob = createPcmBlob(inputData);
              sessionPromiseRef.current!.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.inputTranscription) {
              currentInputTranscription.current += message.serverContent.inputTranscription.text;
            }
            if (message.serverContent?.outputTranscription) {
              currentOutputTranscription.current += message.serverContent.outputTranscription.text;
            }
            if (message.serverContent?.turnComplete) {
              const fullInput = currentInputTranscription.current.trim();
              const fullOutput = currentOutputTranscription.current.trim();

              setTranscript(prev => {
                const newTranscript = [...prev];
                if (fullInput) {
                  newTranscript.push({ speaker: Speaker.USER, text: fullInput });
                }
                if (fullOutput) {
                  newTranscript.push({ speaker: Speaker.MODEL, text: fullOutput });
                }
                return newTranscript;
              });

              currentInputTranscription.current = '';
              currentOutputTranscription.current = '';
            }

            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData.data;
            if (audioData && outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
              try {
                const decodedAudio = decode(audioData);
                const audioBuffer = await decodeAudioData(
                  decodedAudio,
                  outputAudioContextRef.current!,
                  24000,
                  1
                );
                
                const sourceNode = outputAudioContextRef.current!.createBufferSource();
                sourceNode.buffer = audioBuffer;
                sourceNode.connect(outputAudioContextRef.current!.destination);
                
                nextStartTime.current = Math.max(nextStartTime.current, outputAudioContextRef.current!.currentTime);
                sourceNode.start(nextStartTime.current);
                nextStartTime.current += audioBuffer.duration;
                
                outputSources.add(sourceNode);
                sourceNode.onended = () => outputSources.delete(sourceNode);
              } catch (e) {
                console.error("Error processing audio output:", e);
                const message = e instanceof Error ? e.message : String(e);
                setErrorMessage(`Audio playback error: ${message}`);
                setStatus('error');
                stopSession();
              }
            }

            if (message.serverContent?.interrupted) {
              outputSources.forEach(source => source.stop());
              outputSources.clear();
              nextStartTime.current = 0;
            }
          },
          onerror: (e: ErrorEvent) => {
            console.error('Session error:', e);
            setErrorMessage(`An error occurred: ${e.message}`);
            setStatus('error');
            stopSession();
          },
          onclose: () => {
            console.log('Session closed.');
            stopSession();
          },
        },
      });

      sessionPromiseRef.current = sessionPromise;
      sessionRef.current = await sessionPromise;
      
    } catch (error) {
      console.error('Failed to start session:', error);
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(`Failed to start session: ${message}`);
      setStatus('error');
      await stopSession();
    }
  };
  
  const handleToggleRecording = async () => {
    if (isRecording) {
      await stopSession();
    } else {
      await startSession();
    }
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  return (
    <div className="w-full h-screen flex flex-col items-center p-4 font-sans max-w-2xl mx-auto">
      <header className="w-full flex items-center justify-center p-4">
        <MessageSquareHeart className="text-duo-blue" size={32} />
        <h1 className="text-2xl font-extrabold ml-2 text-center text-duo-text">
          Gusmid Lingual Center
        </h1>
      </header>
      
      <main className="flex-1 w-full overflow-hidden flex flex-col mb-4">
        <TranscriptView transcript={transcript} />
      </main>
      
      {errorMessage && <p className="text-red-500 mb-4">{errorMessage}</p>}
      
      <InteractionFooter 
        status={status}
        isRecording={isRecording}
        onToggleRecording={handleToggleRecording}
      />
    </div>
  );
};

export default App;
