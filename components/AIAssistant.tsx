
import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Sparkles, Bot, User, RefreshCcw, Shield } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import { fetchDB } from '../services/db';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const AIAssistant = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'Hello! I am your SBS Cordova Inventory Assistant. I can help you analyze stock levels, find items, or suggest inventory movements. How can I help you today?' }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      const db = await fetchDB();
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const prompt = `
        You are an expert inventory analyst for "SBS Cordova Inventory System".
        
        Here is the current real-time inventory data:
        ${JSON.stringify(db, null, 2)}
        
        Answer the user's question accurately based on this data. 
        If they ask about stock levels, be specific about locations and quantities.
        If they ask for suggestions, look for low stock items or imbalances.
        Be concise and professional.
        
        User Query: "${userMessage}"
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          systemInstruction: "You are a helpful and precise inventory management AI assistant."
        }
      });

      const assistantText = response.text || "I'm sorry, I couldn't process that request.";
      setMessages(prev => [...prev, { role: 'assistant', content: assistantText }]);
    } catch (error) {
      console.error('Gemini API Error:', error);
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I encountered an error connecting to the intelligence engine. Please check your connection.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] z-[60]" onClick={onClose} />
      )}
      
      <aside className={`fixed top-0 right-0 h-full w-full sm:w-[450px] bg-white shadow-2xl z-[70] transform transition-transform duration-300 ease-in-out border-l border-slate-200 flex flex-col ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <div className="flex items-center space-x-3">
            <div className="bg-[#0061CE] p-2 rounded-lg text-white shadow-sm">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="font-bold text-[#002D56] leading-tight heading-font">Smart Assistant</h3>
              <div className="flex items-center space-x-1">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest heading-font">Active Intelligence Mode</span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-[#002D56] hover:bg-slate-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Branding Status Bar */}
        <div className="px-4 py-2 bg-[#002D56] text-white flex flex-col space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Shield size={12} className="text-blue-300" />
              <span className="text-[10px] font-medium text-blue-100 uppercase tracking-widest heading-font">Cordova Facility Query Layer</span>
            </div>
          </div>
        </div>

        {/* Chat Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar bg-white">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] p-3 rounded-2xl text-sm shadow-sm ${
                msg.role === 'user' 
                  ? 'bg-[#0061CE] text-white rounded-tr-none' 
                  : 'bg-slate-50 border border-slate-200 text-[#333333] rounded-tl-none'
              }`}>
                <div className="flex items-center space-x-2 mb-1 opacity-70">
                  {msg.role === 'user' ? <User size={12} /> : <Bot size={12} />}
                  <span className="text-[10px] font-bold uppercase tracking-wider heading-font">{msg.role}</span>
                </div>
                <div className="whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                </div>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-2xl rounded-tl-none shadow-sm flex items-center space-x-2">
                <RefreshCcw size={14} className="text-[#0061CE] animate-spin" />
                <span className="text-xs text-slate-500 font-medium">Processing facility data...</span>
              </div>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-slate-100 bg-white">
          <div className="relative flex items-center">
            <input 
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about Cordova facility stock..."
              className="w-full pl-4 pr-12 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0061CE] outline-none text-sm transition-all"
            />
            <button 
              onClick={handleSend}
              disabled={isLoading || !input.trim()}
              className="absolute right-2 p-2 bg-[#0061CE] text-white rounded-lg hover:bg-[#004EA7] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors shadow-md"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default AIAssistant;
