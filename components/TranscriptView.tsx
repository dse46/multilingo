import React, { useRef, useEffect } from 'react';
import { TranscriptEntry, Speaker } from '../types';
import { Mic, Bot } from 'lucide-react';

const GeminiAvatar = () => (
  <div className="w-12 h-12 rounded-full bg-duo-light-gray flex items-center justify-center border-2 border-slate-200 mr-3 flex-shrink-0">
    <Bot size={28} className="text-duo-gray" />
  </div>
);

const TranscriptView: React.FC<{ transcript: TranscriptEntry[] }> = ({ transcript }) => {
  const endOfMessagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <div className="w-full h-full overflow-y-auto p-4 flex flex-col gap-6">
      {transcript.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full text-duo-gray">
          <Mic size={48} />
          <p className="mt-4 text-lg font-bold text-center">
            Conversation will appear here...
          </p>
        </div>
      ) : (
        transcript.map((entry, index) => (
          <div
            key={index}
            className={`flex items-end max-w-[85%] gap-2 ${
              entry.speaker === Speaker.USER ? 'self-end flex-row-reverse' : 'self-start'
            }`}
          >
            {entry.speaker === Speaker.MODEL && <GeminiAvatar />}
            <div
              className={`rounded-2xl p-4 text-lg font-bold shadow-sm ${
                entry.speaker === Speaker.USER
                  ? 'bg-duo-blue text-white rounded-br-none'
                  : 'bg-white text-duo-text border border-duo-light-gray rounded-bl-none'
              }`}
            >
              {entry.text}
            </div>
          </div>
        ))
      )}
      <div ref={endOfMessagesRef} />
    </div>
  );
};

export default TranscriptView;
