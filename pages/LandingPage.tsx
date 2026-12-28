import React from 'react';
import { Link } from 'react-router-dom';
import { Bot, Zap, Calendar, Shield } from 'lucide-react';

const LandingPage: React.FC = () => {
  return (
    <div className="bg-white">
      {/* Navbar */}
      <nav className="max-w-7xl mx-auto px-4 py-6 flex justify-between items-center">
        <div className="flex items-center gap-2 text-indigo-600 font-bold text-xl">
          <span>🎓</span>
          <span>StudentAI</span>
        </div>
        <div className="flex gap-4">
          <Link to="/login" className="px-5 py-2.5 text-gray-600 hover:text-gray-900 font-medium">Log in</Link>
          <Link to="/signup" className="px-5 py-2.5 bg-indigo-600 text-white rounded-full font-medium hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200">
            Sign up free
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h1 className="text-5xl md:text-7xl font-bold text-gray-900 tracking-tight mb-8">
          Your personal <span className="text-indigo-600">AI Tutor</span> <br /> & Study Coach.
        </h1>
        <p className="text-xl text-gray-500 max-w-2xl mx-auto mb-10">
          Upload your notes, generate flashcards instantly, and organize your academic life with our all-in-one AI assistant.
        </p>
        <div className="flex justify-center gap-4">
          <Link to="/signup" className="px-8 py-4 bg-indigo-600 text-white rounded-full font-bold text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 hover:-translate-y-1">
            Get Started Free
          </Link>
          <Link to="/login" className="px-8 py-4 bg-gray-50 text-gray-900 rounded-full font-bold text-lg hover:bg-gray-100 transition-all border border-gray-200">
            Try Demo
          </Link>
        </div>
        
        {/* Interactive UI Mockup Shot */}
        <div className="mt-16 mx-auto max-w-4xl bg-gray-900 rounded-3xl p-3 sm:p-4 shadow-2xl border border-gray-800 text-left">
          <div className="bg-gray-950 rounded-2xl overflow-hidden p-4 sm:p-6 border border-gray-800">
            <div className="flex items-center justify-between pb-4 border-b border-gray-800/80 mb-6">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                <div className="w-3 h-3 rounded-full bg-green-500/80" />
                <span className="ml-2 text-xs text-gray-400 font-mono">student-ai.workspace/dashboard</span>
              </div>
              <span className="text-xs text-indigo-400 font-semibold bg-indigo-950/60 border border-indigo-800/50 px-2.5 py-1 rounded-full">
                AI Coach Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-900/90 border border-gray-800 p-4 rounded-xl">
                <p className="text-xs text-gray-400">Today's Focus</p>
                <p className="text-xl font-bold text-white mt-1">Biochemistry Quiz</p>
                <div className="w-full bg-gray-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-indigo-500 h-full w-4/5" />
                </div>
              </div>
              <div className="bg-gray-900/90 border border-gray-800 p-4 rounded-xl">
                <p className="text-xs text-gray-400">Mastered Flashcards</p>
                <p className="text-xl font-bold text-emerald-400 mt-1">48 / 60 Cards</p>
                <p className="text-[11px] text-gray-400 mt-2">Spaced Repetition: 80%</p>
              </div>
              <div className="bg-gray-900/90 border border-gray-800 p-4 rounded-xl">
                <p className="text-xs text-gray-400">Scheduled Sessions</p>
                <p className="text-xl font-bold text-indigo-300 mt-1">3.5 Hours</p>
                <p className="text-[11px] text-gray-400 mt-2">Next: 14:00 Organic Chem</p>
              </div>
            </div>

            <div className="bg-indigo-950/40 border border-indigo-900/50 rounded-xl p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0 text-xs font-bold">
                AI
              </div>
              <div>
                <p className="text-xs font-semibold text-indigo-300">AI Study Coach</p>
                <p className="text-xs text-gray-300 mt-0.5 leading-relaxed">
                  "I parsed your lecture notes on <em>Cellular Respiration</em>. Generated 8 test cards and scheduled a 45-minute deep review before your Thursday midterm!"
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="bg-gray-50 py-24">
        <div className="max-w-7xl mx-auto px-4 grid md:grid-cols-3 gap-12">
            <Feature 
                icon={<Bot className="text-white" />} 
                title="AI Chat Coach" 
                desc="Ask questions about your uploaded PDFs and get instant, accurate explanations."
                color="bg-indigo-500"
            />
            <Feature 
                icon={<Zap className="text-white" />} 
                title="Smart Flashcards" 
                desc="Turn lecture notes into spaced-repetition flashcards in seconds."
                color="bg-orange-500"
            />
            <Feature 
                icon={<Calendar className="text-white" />} 
                title="Auto-Scheduler" 
                desc="Drag, drop, and let AI organize your study sessions for maximum retention."
                color="bg-green-500"
            />
        </div>
      </div>
    </div>
  );
};

const Feature = ({ icon, title, desc, color }: any) => (
    <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
        <div className={`w-12 h-12 ${color} rounded-2xl flex items-center justify-center mb-6 shadow-lg`}>
            {icon}
        </div>
        <h3 className="text-xl font-bold text-gray-900 mb-3">{title}</h3>
        <p className="text-gray-500 leading-relaxed">{desc}</p>
    </div>
);

export default LandingPage;