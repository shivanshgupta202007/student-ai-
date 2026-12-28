import React, { useEffect, useState } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid 
} from 'recharts';
import { CheckCircle, Clock, AlertCircle, Sparkles, Plus, X, Layers } from 'lucide-react';
import { Task } from '../types';
import { generateMotivation } from '../services/geminiService';
import { db } from '../services/dbService';

const Dashboard: React.FC = () => {
  const [motivation, setMotivation] = useState<string>("Loading motivation...");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [profile, setProfile] = useState({ name: 'Alex', email: 'alex@student.ai' });
  const [flashcardCount, setFlashcardCount] = useState(0);
  const [studyHours, setStudyHours] = useState("2.5");
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('General');
  const [newTaskDueDate, setNewTaskDueDate] = useState('Today');
  const [newTaskPriority, setNewTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');

  useEffect(() => {
    // Load dynamic DB values
    const loadedProfile = db.getProfile();
    const loadedTasks = db.getTasks();
    const loadedCards = db.getFlashcards();
    const loadedPlan = db.getStudyPlan();
    
    setProfile(loadedProfile);
    setTasks(loadedTasks);
    setFlashcardCount(loadedCards.length);

    // Calculate total study plan hours
    let totalMinutes = 0;
    loadedPlan.forEach(item => {
      if (item.type === 'study') {
        const [startH, startM] = item.startTime.split(':').map(Number);
        const [endH, endM] = item.endTime.split(':').map(Number);
        if (!isNaN(startH) && !isNaN(endH)) {
          const diff = (endH * 60 + (endM || 0)) - (startH * 60 + (startM || 0));
          const duration = diff > 0 ? diff : 60;
          totalMinutes += duration;
        }
      }
    });
    const hours = totalMinutes > 0 ? (totalMinutes / 60).toFixed(1) : "3.5";
    setStudyHours(hours);

    const fetchMotivation = async () => {
      const todayKey = `daily_motivation_${new Date().toISOString().slice(0, 10)}`;
      const cachedQuote = localStorage.getItem(todayKey);
      if (cachedQuote) {
        setMotivation(cachedQuote);
        return;
      }
      try {
        const quote = await generateMotivation();
        setMotivation(quote);
        localStorage.setItem(todayKey, quote);
      } catch (err) {
        console.error('Failed to fetch motivation quote:', err);
        setMotivation(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load daily motivation right now.'
        );
      }
    };
    fetchMotivation();
  }, []);

  const handleToggleTask = (id: string) => {
    const updated = tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    setTasks(updated);
    db.setTasks(updated);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    const newTask: Task = {
      id: `task-${Date.now()}`,
      title: newTaskTitle.trim(),
      subject: newTaskSubject.trim() || 'General',
      dueDate: newTaskDueDate.trim() || 'Today',
      priority: newTaskPriority,
      completed: false
    };

    db.addTask(newTask);
    setTasks(db.getTasks());
    setNewTaskTitle('');
    setShowAddTaskModal(false);
  };

  const completedCount = tasks.filter(t => t.completed).length;
  const pendingCount = tasks.filter(t => !t.completed).length;
  const totalCount = tasks.length || 1;
  const completionPercentage = Math.round((completedCount / totalCount) * 100);

  // Dynamic pie chart data
  const studyData = [
    { name: 'Completed', value: completedCount || (tasks.length === 0 ? 0 : 75) },
    { name: 'Remaining', value: pendingCount || (tasks.length === 0 ? 100 : 25) },
  ];
  
  const weeklyActivity = [
    { day: 'Mon', hours: 4 },
    { day: 'Tue', hours: 6 },
    { day: 'Wed', hours: 3 },
    { day: 'Thu', hours: 8 },
    { day: 'Fri', hours: 5 },
    { day: 'Sat', hours: 2 },
    { day: 'Sun', hours: 1 },
  ];

  // Show top pending tasks
  const upcomingTasks = tasks.filter(t => !t.completed).slice(0, 4);

  const COLORS = ['#4F46E5', '#E5E7EB'];

  return (
    <div className="space-y-6">
      {/* Add Task Modal */}
      {showAddTaskModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Plus className="text-indigo-600" size={20} />
                Add Study Task
              </h3>
              <button onClick={() => setShowAddTaskModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Task Title</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. Read Chemistry Chapter 4"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Subject</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Biology"
                    value={newTaskSubject}
                    onChange={(e) => setNewTaskSubject(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Due Date</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Tomorrow"
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Priority</label>
                <div className="flex gap-2">
                  {(['Low', 'Medium', 'High'] as const).map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setNewTaskPriority(p)}
                      className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-all ${
                        newTaskPriority === p 
                          ? p === 'High' ? 'bg-red-50 border-red-300 text-red-700' : p === 'Medium' ? 'bg-yellow-50 border-yellow-300 text-yellow-700' : 'bg-green-50 border-green-300 text-green-700'
                          : 'bg-gray-50 border-gray-200 text-gray-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 mt-2"
              >
                Create Task
              </button>
            </form>
          </div>
        </div>
      )}

      <header className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
            <h1 className="text-2xl font-bold text-gray-900">Welcome back, {profile.name}! 👋</h1>
            <p className="text-gray-500">Here's what's happening today.</p>
        </div>
        
        {/* Motivation Card */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-4 rounded-xl shadow-lg max-w-md w-full animate-fade-in">
            <div className="flex items-start gap-3">
                <Sparkles className="flex-shrink-0 mt-1" size={18} />
                <p className="text-sm font-medium italic">"{motivation}"</p>
            </div>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard 
          title="Tasks Done" 
          value={completedCount.toString()} 
          icon={<CheckCircle className="text-green-500" />} 
          trend={`${completedCount} total completed`}
        />
        <StatCard 
          title="Study Hours" 
          value={studyHours} 
          icon={<Clock className="text-indigo-500" />} 
          trend="Planned today"
        />
        <StatCard 
          title="Flashcards" 
          value={flashcardCount.toString()} 
          icon={<Layers className="text-orange-500" size={22} />} 
          trend="In library"
        />
        <StatCard 
          title="Deadlines" 
          value={pendingCount.toString()} 
          icon={<AlertCircle className="text-red-500" />} 
          trend="Pending tasks"
          urgent={pendingCount > 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart Area */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold mb-4">Study Activity</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyActivity}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip 
                    cursor={{fill: '#F3F4F6'}}
                    contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                />
                <Bar dataKey="hours" fill="#4F46E5" radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Progress & Quick Tasks */}
        <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h2 className="text-lg font-semibold mb-4">Goal Progress</h2>
                <div className="h-48 relative">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                            data={studyData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            fill="#8884d8"
                            paddingAngle={5}
                            dataKey="value"
                            startAngle={90}
                            endAngle={-270}
                            >
                            {studyData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-3xl font-bold text-gray-900">{completionPercentage}%</span>
                        <span className="text-xs text-gray-500 uppercase tracking-wider">Complete</span>
                    </div>
                </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Upcoming Tasks</h2>
                  <button 
                    onClick={() => setShowAddTaskModal(true)}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 bg-indigo-50 px-2.5 py-1 rounded-lg hover:bg-indigo-100 transition-colors"
                  >
                    <Plus size={14} /> Add Task
                  </button>
                </div>
                <div className="space-y-3">
                    {upcomingTasks.length > 0 ? (
                      upcomingTasks.map(task => (
                        <div key={task.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer" onClick={() => handleToggleTask(task.id)}>
                            <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${task.priority === 'High' ? 'bg-red-500' : 'bg-yellow-500'}`} />
                                <div>
                                    <p className="font-medium text-sm text-gray-900">{task.title}</p>
                                    <p className="text-xs text-gray-500">{task.subject} • {task.dueDate}</p>
                                </div>
                            </div>
                            <input 
                              type="checkbox" 
                              checked={task.completed}
                              onChange={() => handleToggleTask(task.id)}
                              className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300" 
                              onClick={(e) => e.stopPropagation()} 
                            />
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-gray-400 text-sm">
                        No upcoming deadlines. Great job! 🎉
                      </div>
                    )}
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

// Helper Components
const StatCard = ({ title, value, icon, trend, urgent }: any) => (
  <div className={`p-6 rounded-2xl shadow-sm border ${urgent ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
    <div className="flex items-start justify-between mb-4">
      <div>
        <p className={`text-sm font-medium ${urgent ? 'text-red-600' : 'text-gray-500'}`}>{title}</p>
        <h3 className={`text-2xl font-bold ${urgent ? 'text-red-900' : 'text-gray-900'}`}>{value}</h3>
      </div>
      <div className={`p-2 rounded-lg ${urgent ? 'bg-white bg-opacity-60' : 'bg-gray-50'}`}>
        {icon}
      </div>
    </div>
    <p className={`text-xs ${urgent ? 'text-red-600' : 'text-green-600'}`}>{trend}</p>
  </div>
);

export default Dashboard;