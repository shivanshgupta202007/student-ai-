import React, { useState, useRef, useEffect } from 'react';
import { Send, Paperclip, Bot, User, StopCircle, FileText, Check, Sparkles, AlertCircle } from 'lucide-react';
import { createChatSession, sendMessageStream, generateFlashcards, generateStudyPlan } from '../services/geminiService';
import { Message, FileAttachment, Flashcard } from '../types';
import { db, DocumentItem } from '../services/dbService';

const ChatPage: React.FC = () => {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  
  // Custom states for document grounding and action feedback
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Refs
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatSessionRef = useRef<any>(null); // Keep chat session persistent

  useEffect(() => {
    // Load chat history from DB
    const history = db.getChatHistory();
    setMessages(history.map(m => ({
      ...m,
      timestamp: new Date(m.timestamp)
    })));

    // Initialize chat session with existing history
    chatSessionRef.current = createChatSession(history);

    // Load available files for grounding
    setDocuments(db.getDocuments());
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const saveHistory = (newMsgs: Message[]) => {
    db.setChatHistory(newMsgs.map(m => ({
      ...m,
      timestamp: m.timestamp.toISOString()
    })));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 15 * 1024 * 1024) {
        showToast('File is too large. Please select a file under 15 MB.', 'error');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      
      reader.onload = (event) => {
        if (event.target?.result) {
          setAttachments(prev => [...prev, {
            name: file.name,
            mimeType: file.type || 'text/plain',
            data: event.target?.result as string
          }]);
        }
      };
      reader.onerror = () => {
        showToast('Could not read the selected file.', 'error');
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && attachments.length === 0) || isLoading) return;

    const userMsgId = Date.now().toString();
    const newUserMsg: Message = {
      id: userMsgId,
      role: 'user',
      text: input,
      timestamp: new Date(),
      attachments: [...attachments]
    };

    const updatedMessages = [...messages, newUserMsg];
    setMessages(updatedMessages);
    saveHistory(updatedMessages);
    setInput('');
    setAttachments([]);
    setIsLoading(true);

    try {
      if (!chatSessionRef.current) {
        chatSessionRef.current = createChatSession();
      }

      // Create a placeholder for the bot response
      const botMsgId = (Date.now() + 1).toString();
      const botPlaceholder: Message = {
        id: botMsgId,
        role: 'model',
        text: '',
        timestamp: new Date(),
        isStreaming: true
      };

      setMessages(prev => [...prev, botPlaceholder]);

      // Formulate prompt with file context if selected
      let finalPrompt = newUserMsg.text;
      if (selectedDocId) {
        const doc = documents.find(d => d.id === selectedDocId);
        if (doc) {
          finalPrompt = `Context from my lecture notes "${doc.name}":\n"""\n${doc.textContext.substring(0, 12000)}\n"""\n\nQuestion / instruction: ${newUserMsg.text}`;
        }
      }

      const stream = await sendMessageStream(
        chatSessionRef.current, 
        finalPrompt, 
        newUserMsg.attachments
      );
      
      let fullText = '';
      
      for await (const chunk of stream) {
        const chunkText = chunk.text || ''; 
        fullText += chunkText;
        
        setMessages(prev => {
          const fresh = prev.map(msg => 
            msg.id === botMsgId 
              ? { ...msg, text: fullText }
              : msg
          );
          return fresh;
        });
      }

      setMessages(prev => {
        const finished = prev.map(msg => 
          msg.id === botMsgId 
            ? { ...msg, isStreaming: false }
            : msg
        );
        saveHistory(finished);
        return finished;
      });

    } catch (error) {
      console.error("Chat error:", error);
      const errorText = error instanceof Error && error.message
        ? error.message
        : "Sorry, I encountered an error connecting to the AI coach. Please try again.";
      const errMsgs = [...updatedMessages, {
        id: Date.now().toString(),
        role: 'model' as const,
        text: errorText,
        timestamp: new Date()
      }];
      setMessages(errMsgs);
      saveHistory(errMsgs);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateFlashcardsFromMsg = async (msgId: string, text: string) => {
    setActionLoadingId(msgId + '-flash');
    try {
      const generated = await generateFlashcards("Chat Selection", text);
      if (generated && generated.length > 0) {
        generated.forEach((c: any) => {
          db.addFlashcard({
            id: `msg-gen-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            front: c.front,
            back: c.back,
            difficulty: c.difficulty || 'medium',
            nextReview: new Date().toISOString()
          });
        });
        showToast(`Success! Generated and saved ${generated.length} flashcards to your library.`, 'success');
      } else {
        showToast("Couldn't extract distinct flashcards. Try again with more detailed content.", 'error');
      }
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : "Error generating flashcards.", 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAddStudyPlanFromMsg = async (msgId: string, text: string) => {
    setActionLoadingId(msgId + '-plan');
    try {
      const items = await generateStudyPlan(text);
      if (items && items.length > 0) {
        const currentPlan = db.getStudyPlan();
        const formatted = items.map((item: any, i: number) => ({
          id: `chat-plan-${Date.now()}-${i}`,
          title: item.title,
          startTime: item.startTime,
          endTime: item.endTime,
          type: item.type || 'study'
        }));
        db.setStudyPlan([...currentPlan, ...formatted]);
        showToast(`Added ${formatted.length} scheduled items to your Study Plan!`, 'success');
      } else {
        showToast("Could not extract a study schedule. Try giving specific tasks.", 'error');
      }
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : "Error scheduling items.", 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleClearHistory = () => {
    setMessages([]);
    db.setChatHistory([]);
    chatSessionRef.current = createChatSession();
    showToast("Chat history cleared.", "info");
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden relative">
      
      {/* Dynamic Toast Message */}
      {toast && (
        <div className={`absolute top-16 left-1/2 transform -translate-x-1/2 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2 animate-bounce ${
          toast.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' :
          toast.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' :
          'bg-indigo-50 border-indigo-200 text-indigo-800'
        }`}>
          {toast.type === 'success' ? <Check size={18} /> : <AlertCircle size={18} />}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
            <Bot size={24} />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">AI Study Coach</h2>
            <p className="text-xs text-green-600 flex items-center gap-1">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
              Online
            </p>
          </div>
        </div>

        {/* Document Context Selector */}
        <div className="flex items-center gap-2">
          {documents.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-gray-500 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-lg">
              <FileText size={14} className="text-indigo-500" />
              <span>Grounding Context:</span>
              <select 
                value={selectedDocId} 
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="bg-transparent border-none focus:outline-none focus:ring-0 text-gray-800 font-medium cursor-pointer"
              >
                <option value="">None (Conversational)</option>
                {documents.map(doc => (
                  <option key={doc.id} value={doc.id}>{doc.name}</option>
                ))}
              </select>
            </div>
          )}
          <button 
            onClick={handleClearHistory}
            className="text-gray-400 hover:text-gray-600 text-xs px-2.5 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Clear Chat
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-gray-50">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-gray-400 p-8 space-y-2">
            <Bot size={48} className="text-gray-300 animate-pulse" />
            <p className="font-medium">No messages yet</p>
            <p className="text-xs max-w-xs">Ask questions, paste notes, or use grounding context to let your AI coach organize your study life.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div 
              key={msg.id} 
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {/* Avatar */}
              <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                msg.role === 'user' ? 'bg-gray-800 text-white' : 'bg-indigo-600 text-white'
              }`}>
                {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
              </div>

              {/* Bubble */}
              <div className="max-w-[80%] space-y-2">
                <div className={`p-4 rounded-2xl ${
                  msg.role === 'user' 
                    ? 'bg-gray-900 text-white rounded-tr-sm' 
                    : 'bg-white text-gray-800 shadow-sm border border-gray-100 rounded-tl-sm'
                }`}>
                  {/* Attachments Preview */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {msg.attachments.map((att, idx) => (
                        <div key={idx} className="relative group">
                           {att.mimeType.startsWith('image/') ? (
                             <img src={att.data} alt={att.name} className="w-32 h-32 object-cover rounded-lg border border-gray-200" />
                           ) : (
                             <div className="w-32 h-32 bg-gray-100 rounded-lg flex items-center justify-center text-gray-500 text-xs text-center p-2">
                               {att.name}
                             </div>
                           )}
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Text Content - Simple formatting for breaks */}
                  <div className="prose prose-sm max-w-none whitespace-pre-wrap">
                    {msg.text || (msg.isStreaming && <span className="animate-pulse">Thinking...</span>)}
                  </div>
                </div>

                {/* Action Buttons for AI Responses */}
                {msg.role === 'model' && !msg.isStreaming && msg.text.length > 50 && (
                  <div className="flex gap-2">
                     <button 
                       disabled={actionLoadingId !== null}
                       onClick={() => handleCreateFlashcardsFromMsg(msg.id, msg.text)}
                       className="text-xs bg-white border border-gray-200 px-3 py-1.5 rounded-full hover:bg-gray-50 text-gray-600 transition-all flex items-center gap-1 hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50"
                     >
                       {actionLoadingId === msg.id + '-flash' ? (
                         <div className="w-3 h-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                       ) : (
                         <Sparkles size={12} className="text-indigo-500" />
                       )}
                       <span>Create Flashcards</span>
                     </button>
                     <button 
                       disabled={actionLoadingId !== null}
                       onClick={() => handleAddStudyPlanFromMsg(msg.id, msg.text)}
                       className="text-xs bg-white border border-gray-200 px-3 py-1.5 rounded-full hover:bg-gray-50 text-gray-600 transition-all flex items-center gap-1 hover:border-green-200 hover:text-green-600 disabled:opacity-50"
                     >
                       {actionLoadingId === msg.id + '-plan' ? (
                         <div className="w-3 h-3 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                       ) : (
                         <Check size={12} className="text-green-500" />
                       )}
                       <span>Add to Study Plan</span>
                     </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-gray-100">
        {attachments.length > 0 && (
             <div className="flex gap-2 mb-3 overflow-x-auto pb-2">
                {attachments.map((att, i) => (
                    <div key={i} className="relative inline-block">
                        <div className="w-16 h-16 bg-gray-100 rounded-lg border flex items-center justify-center overflow-hidden">
                            {att.mimeType.startsWith('image/') 
                                ? <img src={att.data} className="w-full h-full object-cover" />
                                : <span className="text-[10px] break-all p-1">{att.name}</span>
                            }
                        </div>
                        <button 
                            onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))}
                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5"
                        >
                            <StopCircle size={10} />
                        </button>
                    </div>
                ))}
            </div>
        )}
        
        <div className="flex gap-2">
            <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-3 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
                title="Upload Image/File"
            >
                <Paperclip size={20} />
            </button>
            <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={handleFileSelect}
                accept="image/*,application/pdf"
            />
            
            <input 
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={selectedDocId ? "Ask about selected lecture notes..." : "Ask about your study materials, flashcards, or plan..."}
                className="flex-1 bg-gray-50 border-transparent focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 rounded-xl px-4 py-3 outline-none transition-all"
                disabled={isLoading}
            />
            
            <button 
                onClick={handleSend}
                disabled={isLoading || (!input.trim() && attachments.length === 0)}
                className={`p-3 rounded-xl flex items-center justify-center transition-all ${
                    isLoading || (!input.trim() && attachments.length === 0)
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200'
                }`}
            >
                {isLoading ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Send size={20} />}
            </button>
        </div>
      </div>
    </div>
  );
};

export default ChatPage;