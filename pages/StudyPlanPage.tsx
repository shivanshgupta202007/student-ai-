import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Clock, GripVertical, Plus, Sparkles, Loader2, X, PlusCircle } from 'lucide-react';
import { StudyPlanItem } from '../types';
import { generateStudyPlan } from '../services/geminiService';
import { db } from '../services/dbService';

const StudyPlanPage: React.FC = () => {
  const [plan, setPlan] = useState<StudyPlanItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showGenModal, setShowGenModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [goalsInput, setGoalsInput] = useState('');
  const [genError, setGenError] = useState<string | null>(null);
  
  // Custom Session State
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionStartTime, setSessionStartTime] = useState('14:00');
  const [sessionEndTime, setSessionEndTime] = useState('15:00');
  const [sessionType, setSessionType] = useState<'study' | 'break' | 'review'>('study');

  useEffect(() => {
    setPlan(db.getStudyPlan());
  }, []);

  const handleAutoGenerate = async () => {
    if (!goalsInput.trim()) return;
    
    setIsGenerating(true);
    setGenError(null);
    try {
      const newPlan = await generateStudyPlan(goalsInput);
      if (newPlan && newPlan.length > 0) {
        const formatted = newPlan.map((item: any, i: number) => ({
          id: `auto-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          title: item.title,
          startTime: item.startTime,
          endTime: item.endTime,
          type: item.type || 'study'
        }));
        
        // Re-sort schedule by start time
        formatted.sort((a: any, b: any) => a.startTime.localeCompare(b.startTime));
        
        setPlan(formatted);
        db.setStudyPlan(formatted);
        setShowGenModal(false);
        setGoalsInput('');
      } else {
        setGenError('Could not generate a schedule from those goals. Try adding more detail.');
      }
    } catch (e) {
      console.error("Auto plan generation failed", e);
      setGenError(e instanceof Error && e.message ? e.message : 'Failed to generate study plan. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddManualSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim()) return;

    const newSession: StudyPlanItem = {
      id: `manual-${Date.now()}`,
      title: sessionTitle.trim(),
      startTime: sessionStartTime,
      endTime: sessionEndTime,
      type: sessionType
    };

    const updated = [...plan, newSession];
    updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
    setPlan(updated);
    db.setStudyPlan(updated);
    setSessionTitle('');
    setShowAddModal(false);
  };

  const handleDeleteSession = (id: string) => {
    const updated = plan.filter(item => item.id !== id);
    setPlan(updated);
    db.setStudyPlan(updated);
  };

  const completedStudyCount = plan.filter(p => p.type === 'study').length;

  return (
    <div className="space-y-6 relative animate-fade-in">
      {/* AI Generator Modal Overlay */}
      {showGenModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Sparkles className="text-indigo-600" size={20} />
                AI Auto-Schedule
              </h3>
              <button onClick={() => { setShowGenModal(false); setGenError(null); }} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">Tell AI what you need to study today. Be specific about subjects, assignments, and test preparation.</p>
            {genError && (
              <div className="mb-3 bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5 rounded-xl">
                {genError}
              </div>
            )}
            <textarea 
              className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl h-32 focus:ring-2 focus:ring-indigo-500 outline-none resize-none mb-4 text-sm"
              placeholder="e.g., I need 2 hours for Organic Chemistry midterm prep, 1 hour to finish my Literature essay, and a quick Spanish vocabulary review."
              value={goalsInput}
              onChange={(e) => setGoalsInput(e.target.value)}
            />
            <button 
              onClick={handleAutoGenerate}
              disabled={isGenerating || !goalsInput.trim()}
              className="w-full py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 disabled:opacity-50 flex justify-center items-center gap-2 shadow-lg shadow-indigo-100"
            >
              {isGenerating ? <Loader2 className="animate-spin" size={18} /> : 'Generate Optimal Schedule'}
            </button>
          </div>
        </div>
      )}

      {/* Manual Session Modal Overlay */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <PlusCircle className="text-indigo-600" size={20} />
                Add Study Session
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddManualSession} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Session Title</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Physics Problem Set 3"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Start Time</label>
                  <input 
                    type="time"
                    required
                    value={sessionStartTime}
                    onChange={(e) => setSessionStartTime(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">End Time</label>
                  <input 
                    type="time"
                    required
                    value={sessionEndTime}
                    onChange={(e) => setSessionEndTime(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Session Type</label>
                <div className="flex gap-2">
                  {(['study', 'break', 'review'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSessionType(t)}
                      className={`flex-1 py-2 text-xs font-semibold uppercase rounded-xl border transition-all ${
                        sessionType === t 
                          ? t === 'break' ? 'bg-green-50 border-green-300 text-green-700' : t === 'review' ? 'bg-purple-50 border-purple-300 text-purple-700' : 'bg-indigo-50 border-indigo-300 text-indigo-700'
                          : 'bg-gray-50 border-gray-200 text-gray-600'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <button 
                type="submit"
                className="w-full py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 mt-2"
              >
                Save to Schedule
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Study Plan</h1>
          <p className="text-gray-500">Today, {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
          >
            <Plus size={16} />
            <span>Add Session</span>
          </button>
          
          <button 
            onClick={() => setShowGenModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200 font-medium text-sm"
          >
            <Sparkles size={16} />
            <span>AI Auto-Schedule</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Schedule Column */}
        <div className="lg:col-span-2 space-y-4">
          {plan.length === 0 ? (
            <div className="text-center py-20 text-gray-400 bg-white rounded-3xl border border-dashed border-gray-200">
              <p className="font-medium text-gray-600 mb-1">No sessions scheduled for today.</p>
              <p className="text-xs text-gray-400 mb-4">Click "AI Auto-Schedule" or "Add Session" to organize your timetable.</p>
              <button 
                onClick={() => setShowGenModal(true)}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Auto-Schedule with AI
              </button>
            </div>
          ) : plan.map((item, index) => (
            <div key={item.id} className="group relative flex gap-4 animate-fade-in" style={{ animationDelay: `${index * 40}ms` }}>
              {/* Time Column */}
              <div className="w-16 flex flex-col items-end pt-3 text-xs text-gray-400 font-semibold tracking-wider">
                <span>{item.startTime}</span>
              </div>

              {/* Timeline Line */}
              <div className="relative flex flex-col items-center">
                <div className={`w-3.5 h-3.5 rounded-full mt-3.5 z-10 ${
                  item.type === 'break' ? 'bg-green-500 ring-4 ring-white shadow-sm' : 
                  item.type === 'review' ? 'bg-purple-600 ring-4 ring-white shadow-sm' :
                  'bg-indigo-600 ring-4 ring-white shadow-sm'
                }`} />
                {index !== plan.length - 1 && (
                  <div className="absolute top-7 bottom-0 w-0.5 bg-gray-200 -mb-4" />
                )}
              </div>

              {/* Card */}
              <div className={`flex-1 p-4 rounded-2xl border transition-all ${
                item.type === 'break' 
                  ? 'bg-green-50/70 border-green-100 text-green-900' 
                  : item.type === 'review'
                  ? 'bg-purple-50/60 border-purple-100 text-purple-900 hover:shadow-sm'
                  : 'bg-white border-gray-200 hover:border-indigo-300 hover:shadow-md'
              }`}>
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <GripVertical className="text-gray-300 cursor-grab" size={18} />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm">{item.title}</h3>
                        <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                          item.type === 'break' ? 'bg-green-200/60 text-green-800' :
                          item.type === 'review' ? 'bg-purple-200/60 text-purple-800' :
                          'bg-indigo-100 text-indigo-700'
                        }`}>
                          {item.type || 'study'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs opacity-70 mt-1">
                        <Clock size={12} />
                        <span>{item.startTime} - {item.endTime}</span>
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleDeleteSession(item.id)}
                    className="text-gray-400 hover:text-red-500 transition-colors p-1"
                    title="Delete Session"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Sidebar Info */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-indigo-900 to-indigo-950 text-white p-6 rounded-3xl shadow-xl">
            <h3 className="font-bold text-lg mb-2">Daily Focus</h3>
            <p className="text-indigo-200 text-xs mb-4 leading-relaxed">
              Complete your high priority deep work blocks early to avoid cognitive fatigue later in the evening.
            </p>
            <div className="h-2 bg-indigo-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400 w-3/4 rounded-full" />
            </div>
            <div className="mt-2 text-xs text-indigo-300 flex justify-between">
              <span>{completedStudyCount} Study Blocks</span>
              <span>75% Scheduled</span>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-200">
            <h3 className="font-bold text-gray-900 mb-4 text-sm">Study Coach Tips</h3>
            <ul className="space-y-3">
              <li className="flex gap-3 items-start text-xs text-gray-600 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-yellow-100 text-yellow-700 flex items-center justify-center flex-shrink-0 text-[10px] font-bold">1</span>
                Take a 10-15 minute walk or hydration break after 90 minutes of intensive deep study.
              </li>
              <li className="flex gap-3 items-start text-xs text-gray-600 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center flex-shrink-0 text-[10px] font-bold">2</span>
                Review your flashcards right before bed for enhanced memory consolidation.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudyPlanPage;
