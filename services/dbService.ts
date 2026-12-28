import { Task, Flashcard, StudyPlanItem, FileAttachment } from '../types';

export interface DocumentItem {
  id: string;
  name: string;
  size?: string;
  mimeType?: string;
  data?: string;
  uploadedAt: string;
  textContext: string;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string; // ISO string for simple serialization
  attachments?: FileAttachment[];
}

const DEFAULT_TASKS: Task[] = [
  { id: '1', title: 'Thermodynamics Essay', dueDate: 'Today', priority: 'High', completed: false, subject: 'Physics' },
  { id: '2', title: 'Calculus Quiz Prep', dueDate: 'Tomorrow', priority: 'High', completed: false, subject: 'Math' },
  { id: '3', title: 'Read Chapter 4', dueDate: 'Wed', priority: 'Medium', completed: false, subject: 'History' },
];

const DEFAULT_FLASHCARDS: Flashcard[] = [
  { id: '1', front: 'What is the Second Law of Thermodynamics?', back: 'Entropy of an isolated system always increases.', difficulty: 'medium', nextReview: new Date().toISOString() },
  { id: '2', front: 'Integral of 1/x', back: 'ln|x| + C', difficulty: 'easy', nextReview: new Date().toISOString() },
  { id: '3', front: 'Capital of Australia', back: 'Canberra', difficulty: 'hard', nextReview: new Date().toISOString() },
];

const DEFAULT_STUDY_PLAN: StudyPlanItem[] = [
  { id: '1', title: 'Review Physics Notes', startTime: '09:00', endTime: '10:00', type: 'study' },
  { id: '2', title: 'Coffee Break', startTime: '10:00', endTime: '10:15', type: 'break' },
  { id: '3', title: 'Calculus Problems', startTime: '10:15', endTime: '11:45', type: 'study' },
  { id: '4', title: 'History Flashcards', startTime: '13:00', endTime: '14:00', type: 'review' },
];

const DEFAULT_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome',
    role: 'model',
    text: "Hi there! I'm your AI study coach. Upload your notes or ask me anything to get started! 🚀",
    timestamp: new Date().toISOString()
  }
];

export const db = {
  getProfile: (): { name: string; email: string } => {
    const raw = localStorage.getItem('user_profile');
    if (!raw) {
      return { name: 'Alex', email: 'alex@student.ai' };
    }
    try {
      return JSON.parse(raw);
    } catch {
      return { name: 'Alex', email: 'alex@student.ai' };
    }
  },

  setProfile: (profile: { name: string; email: string }) => {
    localStorage.setItem('user_profile', JSON.stringify(profile));
  },

  getTasks: (): Task[] => {
    const raw = localStorage.getItem('tasks');
    if (!raw) {
      db.setTasks(DEFAULT_TASKS);
      return DEFAULT_TASKS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return DEFAULT_TASKS;
    }
  },

  setTasks: (tasks: Task[]) => {
    localStorage.setItem('tasks', JSON.stringify(tasks));
  },

  updateTask: (updated: Task) => {
    const tasks = db.getTasks();
    const index = tasks.findIndex(t => t.id === updated.id);
    if (index !== -1) {
      tasks[index] = updated;
    } else {
      tasks.push(updated);
    }
    db.setTasks(tasks);
  },

  getFlashcards: (): Flashcard[] => {
    const raw = localStorage.getItem('flashcards');
    if (!raw) {
      db.setFlashcards(DEFAULT_FLASHCARDS);
      return DEFAULT_FLASHCARDS;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return DEFAULT_FLASHCARDS;
    }
  },

  setFlashcards: (cards: Flashcard[]) => {
    localStorage.setItem('flashcards', JSON.stringify(cards));
  },

  addFlashcard: (card: Flashcard) => {
    const cards = db.getFlashcards();
    cards.push(card);
    db.setFlashcards(cards);
  },

  getStudyPlan: (): StudyPlanItem[] => {
    const raw = localStorage.getItem('study_plan');
    if (!raw) {
      db.setStudyPlan(DEFAULT_STUDY_PLAN);
      return DEFAULT_STUDY_PLAN;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return DEFAULT_STUDY_PLAN;
    }
  },

  setStudyPlan: (plan: StudyPlanItem[]) => {
    localStorage.setItem('study_plan', JSON.stringify(plan));
  },

  getDocuments: (): DocumentItem[] => {
    const raw = localStorage.getItem('documents');
    if (!raw) {
      return [];
    }
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  setDocuments: (docs: DocumentItem[]) => {
    localStorage.setItem('documents', JSON.stringify(docs));
  },

  addDocument: (doc: DocumentItem) => {
    const docs = db.getDocuments();
    docs.push(doc);
    db.setDocuments(docs);
  },

  deleteDocument: (id: string) => {
    const docs = db.getDocuments().filter(d => d.id !== id);
    db.setDocuments(docs);
  },

  deleteFlashcard: (id: string) => {
    const cards = db.getFlashcards().filter(c => c.id !== id);
    db.setFlashcards(cards);
  },

  deleteTask: (id: string) => {
    const tasks = db.getTasks().filter(t => t.id !== id);
    db.setTasks(tasks);
  },

  addTask: (task: Task) => {
    const tasks = db.getTasks();
    tasks.unshift(task);
    db.setTasks(tasks);
  },

  getChatHistory: (): ChatMessage[] => {
    const raw = localStorage.getItem('chat_history');
    if (!raw) {
      db.setChatHistory(DEFAULT_CHAT_MESSAGES);
      return DEFAULT_CHAT_MESSAGES;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return DEFAULT_CHAT_MESSAGES;
    }
  },

  setChatHistory: (messages: ChatMessage[]) => {
    localStorage.setItem('chat_history', JSON.stringify(messages));
  }
};
