import React from 'react';
import { Mic, Square, Loader, AlertTriangle } from 'lucide-react';

type Status = 'idle' | 'connecting' | 'connected' | 'error';

interface InteractionFooterProps {
  status: Status;
  isRecording: boolean;
  onToggleRecording: () => void;
}

const StatusDisplay: React.FC<{ status: Status, isRecording: boolean }> = ({ status, isRecording }) => {
  if (status === 'error') {
    return <><AlertTriangle className="text-red-500 mr-2" size={20} /><span>Error connecting</span></>;
  }
  if (status === 'connecting') {
    return <><Loader className="animate-spin mr-2" size={20} /><span>Connecting...</span></>;
  }
  if (isRecording) {
    return <span className="text-duo-green">Listening...</span>;
  }
  return <span>Tap the mic to start</span>;
};


const InteractionFooter: React.FC<InteractionFooterProps> = ({ status, isRecording, onToggleRecording }) => {
  const isButtonDisabled = status === 'connecting';
  
  const buttonClasses = `
    w-24 h-24 rounded-full border-8 flex items-center justify-center
    transition-all duration-200 ease-in-out transform
    focus:outline-none focus:ring-4
    ${isButtonDisabled 
      ? 'bg-duo-light-gray border-slate-300 cursor-not-allowed' 
      : isRecording 
        ? 'bg-white border-duo-blue shadow-lg scale-105'
        : 'bg-duo-green border-duo-green-dark hover:bg-green-500 focus:ring-green-300'
    }
  `;

  const icon = isRecording ? <Square size={32} className="text-duo-blue" fill="currentColor" /> : <Mic size={40} className="text-white" />;

  return (
    <footer className="w-full flex flex-col items-center justify-center p-4 border-t-2 border-duo-light-gray">
      <button 
        onClick={onToggleRecording} 
        disabled={isButtonDisabled}
        className={buttonClasses}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
      >
        {isRecording && <div className="absolute w-28 h-28 rounded-full bg-duo-blue opacity-20 animate-ping"></div>}
        {icon}
      </button>
      <div className="mt-4 text-lg font-bold text-duo-gray flex items-center h-6">
        <StatusDisplay status={status} isRecording={isRecording} />
      </div>
    </footer>
  );
};

export default InteractionFooter;
