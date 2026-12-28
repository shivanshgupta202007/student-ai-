import React, { useState, useEffect } from 'react';
import { 
  RotateCw, Check, X, ChevronLeft, ChevronRight, 
  Plus, Sparkles, FileText, Loader2, Shuffle, Trash2 
} from 'lucide-react';
import { Flashcard } from '../types';
import { generateFlashcards, summarizeNotes } from '../services/geminiService';
import { db } from '../services/dbService';

const FlashcardsPage: React.FC = () => {
  // Review State
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [cards, setCards] = useState<Flashcard[]>([]);
  
  // Generator State
  const [inputTopic, setInputTopic] = useState('');
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState('');
  const [showTools, setShowTools] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  
  // Manual Card Creation Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualDifficulty, setManualDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');

  useEffect(() => {
    setCards(db.getFlashcards());
  }, []);

  const currentCard = cards[currentIndex];

  const handleNext = () => {
    setIsFlipped(false);
    setTimeout(() => {
      if (cards.length > 0) setCurrentIndex((prev) => (prev + 1) % cards.length);
    }, 150);
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setTimeout(() => {
      if (cards.length > 0) setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
    }, 150);
  };

  const handleShuffle = () => {
    setIsFlipped(false);
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setCurrentIndex(0);
  };

  const handleDeleteCard = (id: string) => {
    db.deleteFlashcard(id);
    const remaining = db.getFlashcards();
    setCards(remaining);
    if (currentIndex >= remaining.length && remaining.length > 0) {
      setCurrentIndex(remaining.length - 1);
    }
    setIsFlipped(false);
  };

  const handleRateDifficulty = (difficulty: 'easy' | 'hard') => {
    if (cards.length === 0 || !currentCard) return;
    const updated = [...cards];
    updated[currentIndex] = {
      ...currentCard,
      difficulty,
      nextReview: new Date().toISOString()
    };
    setCards(updated);
    db.setFlashcards(updated);
    handleNext();
  };

  const handleCreateManualCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;

    const newCard: Flashcard = {
      id: `manual-${Date.now()}`,
      front: manualFront.trim(),
      back: manualBack.trim(),
      difficulty: manualDifficulty,
      nextReview: new Date().toISOString()
    };

    db.addFlashcard(newCard);
    const updated = db.getFlashcards();
    setCards(updated);
    setCurrentIndex(updated.length - 1);
    setManualFront('');
    setManualBack('');
    setShowManualModal(false);
    setIsFlipped(false);
  };

  const handleGenerateCards = async () => {
    if (!inputTopic && !inputText) return;
    setIsGenerating(true);
    setAiError(null);
    try {
      const newCards = await generateFlashcards(inputTopic, inputText);
      
      if (newCards && newCards.length > 0) {
        const formattedCards = newCards.map((c: any, i: number) => ({
          id: `gen-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          front: c.front,
          back: c.back,
          difficulty: c.difficulty || 'medium',
          nextReview: new Date().toISOString()
        }));
        
        // Add to persistent DB
        formattedCards.forEach((c: any) => db.addFlashcard(c));
        
        // Reload State
        const updatedLibrary = db.getFlashcards();
        setCards(updatedLibrary);
        setCurrentIndex(updatedLibrary.length - formattedCards.length);
        setIsFlipped(false);
      } else {
        setAiError('No flashcards could be generated from that input. Try adding more detail.');
      }
    } catch (err) {
      console.error("Flashcards generation error", err);
      setAiError(err instanceof Error && err.message ? err.message : 'Failed to generate flashcards. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSummarize = async () => {
    if (!inputText) return;
    setIsSummarizing(true);
    setAiError(null);
    try {
      const text = await summarizeNotes(inputText);
      setSummary(text);
    } catch (err) {
      console.error("Summarize error", err);
      setAiError(err instanceof Error && err.message ? err.message : 'Failed to summarize notes. Please try again.');
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fade-in relative">
      {/* Manual Card Modal */}
      {showManualModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Plus className="text-indigo-600" size={20} />
                New Flashcard
              </h3>
              <button onClick={() => setShowManualModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateManualCard} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Question / Prompt (Front)</label>
                <textarea 
                  required
                  rows={3}
                  placeholder="e.g. What is the powerhouse of the cell?"
                  value={manualFront}
                  onChange={(e) => setManualFront(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Answer / Definition (Back)</label>
                <textarea 
                  required
                  rows={3}
                  placeholder="e.g. Mitochondria"
                  value={manualBack}
                  onChange={(e) => setManualBack(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Difficulty Level</label>
                <div className="flex gap-2">
                  {(['easy', 'medium', 'hard'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setManualDifficulty(d)}
                      className={`flex-1 py-2 text-xs font-semibold uppercase rounded-xl border transition-all ${
                        manualDifficulty === d 
                          ? d === 'hard' ? 'bg-red-50 border-red-300 text-red-700' : d === 'medium' ? 'bg-yellow-50 border-yellow-300 text-yellow-700' : 'bg-green-50 border-green-300 text-green-700'
                          : 'bg-gray-50 border-gray-200 text-gray-600'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 mt-2"
              >
                Save Flashcard
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Flashcard Review</h1>
          <p className="text-gray-500">Practice active recall with spaced repetition.</p>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={handleShuffle}
            disabled={cards.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 text-sm font-medium transition-colors disabled:opacity-50"
            title="Shuffle Deck"
          >
            <Shuffle size={16} />
            <span>Shuffle</span>
          </button>

          <button 
            onClick={() => setShowManualModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 text-sm font-medium transition-colors"
          >
            <Plus size={16} />
            <span>Add Card</span>
          </button>

          <button 
            onClick={() => setShowTools(!showTools)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
              showTools ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-100'
            }`}
          >
            <Sparkles size={16} />
            <span>{showTools ? 'Hide AI Tools' : 'AI Study Tools'}</span>
          </button>
        </div>
      </div>

      {/* AI Tools Section */}
      {showTools && (
        <div className="bg-white p-6 rounded-3xl border border-indigo-100 shadow-sm animate-fade-in space-y-4">
          {aiError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-2">
              <span>{aiError}</span>
              <button onClick={() => setAiError(null)} className="text-red-500 hover:text-red-700 shrink-0" aria-label="Dismiss error">
                <X size={16} />
              </button>
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <Sparkles size={18} className="text-indigo-600" /> 
              AI Card Generator
            </h3>
            <input 
              type="text" 
              placeholder="Subject / Topic (e.g. Molecular Genetics)" 
              className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              value={inputTopic}
              onChange={(e) => setInputTopic(e.target.value)}
            />
            <textarea 
              placeholder="Paste notes, textbook paragraphs, or syllabus bullet points here..." 
              className="w-full p-3 h-32 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none text-sm"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
            <div className="flex gap-3">
              <button 
                onClick={handleGenerateCards}
                disabled={isGenerating || (!inputText && !inputTopic)}
                className="flex-1 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 flex justify-center items-center gap-2 text-sm font-medium shadow-md shadow-indigo-100"
              >
                {isGenerating ? <Loader2 className="animate-spin" size={16} /> : 'Generate Cards'}
              </button>
              <button 
                onClick={handleSummarize}
                disabled={isSummarizing || !inputText}
                className="flex-1 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 disabled:opacity-50 flex justify-center items-center gap-2 text-sm font-medium"
              >
                {isSummarizing ? <Loader2 className="animate-spin" size={16} /> : 'Summarize Notes'}
              </button>
            </div>
          </div>

          {/* Summary Output */}
          <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100 h-full max-h-[400px] overflow-y-auto">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3 text-sm">
              <FileText size={18} className="text-orange-500" /> 
              Notes Key Takeaways
            </h3>
            {summary ? (
              <div className="prose prose-sm text-gray-600 whitespace-pre-wrap leading-relaxed">
                {summary}
              </div>
            ) : (
              <div className="h-32 flex items-center justify-center text-gray-400 text-xs italic">
                Summarized bullet points will appear here...
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* Flashcard Deck */}
      {cards.length > 0 && currentCard ? (
        <>
          <div 
            className="relative h-96 w-full max-w-2xl mx-auto perspective-1000 group cursor-pointer" 
            onClick={() => setIsFlipped(!isFlipped)}
          >
            <div 
              className="relative w-full h-full text-center transition-transform duration-500" 
              style={{ transformStyle: 'preserve-3d', transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
            >
              {/* Front */}
              <div className="absolute w-full h-full backface-hidden bg-white border border-gray-200 rounded-3xl shadow-sm flex flex-col items-center justify-between p-10 select-none">
                <div className="w-full flex justify-between items-center">
                  <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider bg-indigo-50 px-2.5 py-1 rounded-full">
                    Question
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                      currentCard.difficulty === 'easy' ? 'bg-green-100 text-green-700' :
                      currentCard.difficulty === 'hard' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {currentCard.difficulty || 'medium'}
                    </span>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCard(currentCard.id);
                      }}
                      className="text-gray-300 hover:text-red-500 p-1 transition-colors"
                      title="Delete card"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="my-auto px-4">
                  <p className="text-xl md:text-2xl font-medium text-gray-800 leading-snug">{currentCard.front}</p>
                </div>

                <p className="text-gray-400 text-xs flex items-center gap-1">
                  <RotateCw size={12} /> Click anywhere to flip
                </p>
              </div>

              {/* Back */}
              <div 
                className="absolute w-full h-full backface-hidden bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl shadow-xl flex flex-col items-center justify-between p-10 select-none"
                style={{ transform: 'rotateY(180deg)' }}
              >
                <div className="w-full flex justify-between items-center">
                  <span className="text-xs font-semibold text-indigo-200 uppercase tracking-wider bg-indigo-500/30 px-2.5 py-1 rounded-full">
                    Answer
                  </span>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCard(currentCard.id);
                    }}
                    className="text-indigo-300 hover:text-red-300 p-1 transition-colors"
                    title="Delete card"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="my-auto px-4">
                  <p className="text-lg md:text-xl font-medium text-indigo-50 leading-relaxed">{currentCard.back}</p>
                </div>

                <p className="text-indigo-200/80 text-xs flex items-center gap-1">
                  <RotateCw size={12} /> Click to flip back
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6 sm:gap-8">
            <button 
              onClick={handlePrev} 
              className="p-3.5 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 shadow-sm transition-all hover:scale-105"
            >
              <ChevronLeft size={22} />
            </button>

            <div className="flex gap-4">
              <button 
                onClick={() => handleRateDifficulty('hard')} 
                className="flex flex-col items-center gap-1 p-3.5 w-24 rounded-2xl bg-red-50 border border-red-100 hover:bg-red-100 transition-colors group shadow-sm"
              >
                <X className="text-red-500 group-hover:scale-110 transition-transform" size={20} />
                <span className="text-xs text-red-600 font-semibold">Hard</span>
              </button>
              <button 
                onClick={() => handleRateDifficulty('easy')} 
                className="flex flex-col items-center gap-1 p-3.5 w-24 rounded-2xl bg-green-50 border border-green-100 hover:bg-green-100 transition-colors group shadow-sm"
              >
                <Check className="text-green-500 group-hover:scale-110 transition-transform" size={20} />
                <span className="text-xs text-green-600 font-semibold">Easy</span>
              </button>
            </div>

            <button 
              onClick={handleNext} 
              className="p-3.5 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 shadow-sm transition-all hover:scale-105"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          <div className="text-center text-gray-400 text-xs font-medium">
            Card {currentIndex + 1} of {cards.length}
          </div>
        </>
      ) : (
        <div className="text-center py-20 text-gray-500 bg-white rounded-3xl border border-dashed border-gray-200">
          <p className="font-medium text-gray-700">No flashcards currently in your deck.</p>
          <p className="text-xs text-gray-400 mt-1">Use the generator above or add custom cards manually to get started.</p>
          <div className="flex justify-center gap-3 mt-4">
            <button 
              onClick={() => setShowTools(true)} 
              className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors"
            >
              AI Auto-Generate
            </button>
            <button 
              onClick={() => setShowManualModal(true)} 
              className="px-4 py-2 bg-gray-100 text-gray-700 text-xs font-semibold rounded-xl hover:bg-gray-200 transition-colors"
            >
              Create Manually
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FlashcardsPage;
