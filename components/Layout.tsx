import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  MessageSquare, 
  Layers, 
  Calendar, 
  UploadCloud, 
  LogOut, 
  Menu, 
  X,
  Settings,
  User,
  Check,
  Trash2
} from 'lucide-react';
import { db } from '../services/dbService';

const Layout: React.FC = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [profile, setProfile] = useState({ name: 'Alex', email: 'alex@student.ai' });
  const [settingsName, setSettingsName] = useState('Alex');
  const [settingsEmail, setSettingsEmail] = useState('alex@student.ai');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const p = db.getProfile();
    setProfile(p);
    setSettingsName(p.name);
    setSettingsEmail(p.email);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('authToken');
    navigate('/login');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    db.setProfile({
      name: settingsName.trim() || 'Alex',
      email: settingsEmail.trim() || 'alex@student.ai'
    });
    setProfile({
      name: settingsName.trim() || 'Alex',
      email: settingsEmail.trim() || 'alex@student.ai'
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleResetData = () => {
    if (window.confirm("Are you sure you want to reset demo data back to default?")) {
      localStorage.removeItem('tasks_data');
      localStorage.removeItem('flashcards_data');
      localStorage.removeItem('study_plan_data');
      localStorage.removeItem('docs_data');
      localStorage.removeItem('chat_history');
      window.location.reload();
    }
  };

  const navItems = [
    { to: '/dashboard', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { to: '/chat', icon: <MessageSquare size={20} />, label: 'AI Coach' },
    { to: '/flashcards', icon: <Layers size={20} />, label: 'Flashcards' },
    { to: '/study-plan', icon: <Calendar size={20} />, label: 'Study Plan' },
    { to: '/upload', icon: <UploadCloud size={20} />, label: 'Upload Notes' },
  ];

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 font-sans">
      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-fade-in relative">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Settings className="text-indigo-600" size={22} />
                Student Settings
              </h3>
              <button 
                onClick={() => setShowSettings(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Student Name</label>
                <input 
                  type="text"
                  value={settingsName}
                  onChange={(e) => setSettingsName(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input 
                  type="email"
                  value={settingsEmail}
                  onChange={(e) => setSettingsEmail(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <button 
                type="submit"
                className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
              >
                {savedSuccess ? <><Check size={18} /> Saved!</> : 'Save Changes'}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Data Management</h4>
              <button 
                onClick={handleResetData}
                type="button"
                className="text-xs text-red-600 hover:text-red-700 font-medium flex items-center gap-1.5 p-2 rounded-lg hover:bg-red-50 w-full transition-colors"
              >
                <Trash2 size={14} />
                Reset Application Data & Cache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-200">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center gap-2 text-indigo-600 font-bold text-xl">
            <span>🎓</span>
            <span>StudentAI</span>
          </div>
        </div>

        {/* User Card */}
        <div className="px-4 py-3 mx-4 my-3 bg-indigo-50/70 border border-indigo-100/80 rounded-xl flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
            {profile.name ? profile.name.charAt(0).toUpperCase() : 'A'}
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-semibold text-gray-900 truncate">{profile.name}</p>
            <p className="text-xs text-gray-500 truncate">{profile.email}</p>
          </div>
        </div>
        
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-600 font-medium'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <button 
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-3 px-4 py-3 w-full text-left text-gray-600 hover:bg-gray-50 rounded-xl transition-colors"
          >
            <Settings size={20} />
            <span>Settings</span>
          </button>
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full text-left text-red-600 hover:bg-red-50 rounded-xl transition-colors mt-1"
          >
            <LogOut size={20} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 z-20">
        <span className="font-bold text-lg text-indigo-600">StudentAI</span>
        <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
        >
          {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-white z-10 pt-20 px-4 md:hidden">
            <nav className="space-y-2">
            {navItems.map((item) => (
                <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setIsMobileMenuOpen(false)}
                className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-4 rounded-xl transition-colors ${
                    isActive
                        ? 'bg-indigo-50 text-indigo-600 font-medium'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`
                }
                >
                {item.icon}
                <span>{item.label}</span>
                </NavLink>
            ))}
            <button 
                onClick={() => { setIsMobileMenuOpen(false); setShowSettings(true); }}
                className="flex items-center gap-3 px-4 py-4 w-full text-left text-gray-600 hover:bg-gray-50 rounded-xl mt-2"
            >
                <Settings size={20} />
                <span>Settings</span>
            </button>
            <button 
                onClick={handleLogout}
                className="flex items-center gap-3 px-4 py-4 w-full text-left text-red-600 hover:bg-red-50 rounded-xl mt-2"
            >
                <LogOut size={20} />
                <span>Sign Out</span>
            </button>
            </nav>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 overflow-auto md:p-8 p-4 pt-20 md:pt-8">
        <div className="max-w-6xl mx-auto h-full">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;