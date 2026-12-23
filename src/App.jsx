import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  Grid3X3,
  Settings2,
  Plus,
  Sun,
  Moon,
  Flame,
  TrendingUp,
  Award,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Pencil,
  Download,
  Upload,
  RotateCcw,
  Copy,
  Check,
  X,
  AlertTriangle,
  Sparkles,
  Calendar,
  Filter,
  Target,
  Activity,
  Zap,
  Trophy,
  Bot,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Flag,
  Clock,
  ShieldCheck,
  Bell,
  BellRing,
  CalendarPlus,
  ExternalLink,
  Sliders,
  LogOut,
  User,
  Cloud,
  Lock,
  Mail,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';

// All user profiles, habits, challenges, logs, and preferences are stored strictly in Neon PostgreSQL (zero localStorage).
// On Vercel, vercel.json rewrites /.netlify/functions/api -> /api/cadence automatically so both Vercel & Netlify work.
const API_BASE =
  typeof window !== 'undefined' && window.location.hostname.includes('netlify.app')
    ? '/.netlify/functions/api'
    : '/api/cadence';

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function normalizeUserData(raw) {
  if (raw && typeof raw === 'object' && Array.isArray(raw.habits) && raw.logs && typeof raw.logs === 'object') {
    return {
      habits: raw.habits,
      logs: raw.logs,
      challenges: Array.isArray(raw.challenges) ? raw.challenges : [],
      reminderSettings: raw.reminderSettings || { enabled: true, dailyCheckInTime: '20:00', lastFiredMap: {} },
      uiPrefs: raw.uiPrefs && typeof raw.uiPrefs === 'object' ? raw.uiPrefs : undefined,
      schemaVersion: 3,
    };
  }
  return createSampleData();
}

const CONSISTENCY_TIERS = [
  {
    name: 'Master',
    min: 90,
    max: 100,
    emoji: '👑',
    color: '#10b981',
    gradient: 'from-emerald-400 to-teal-500',
    lightBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    darkBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
  },
  {
    name: 'Committed',
    min: 80,
    max: 89,
    emoji: '🔥',
    color: '#6366f1',
    gradient: 'from-indigo-400 to-violet-500',
    lightBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    darkBg: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/25',
  },
  {
    name: 'Steady',
    min: 65,
    max: 79,
    emoji: '⚡',
    color: '#0ea5e9',
    gradient: 'from-sky-400 to-cyan-500',
    lightBg: 'bg-sky-50 text-sky-700 border-sky-200/80',
    darkBg: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
  },
  {
    name: 'Building',
    min: 40,
    max: 64,
    emoji: '🌱',
    color: '#f59e0b',
    gradient: 'from-amber-400 to-orange-500',
    lightBg: 'bg-amber-50 text-amber-700 border-amber-200/80',
    darkBg: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
  },
  {
    name: 'Starter',
    min: 0,
    max: 39,
    emoji: '✨',
    color: '#64748b',
    gradient: 'from-slate-400 to-slate-500',
    lightBg: 'bg-slate-100 text-slate-600 border-slate-200',
    darkBg: 'bg-white/5 text-slate-300 border-white/10',
  },
];

const CATEGORIES = ['Health', 'Focus', 'Mindfulness', 'Learning', 'Lifestyle'];
const TIMES = ['Morning', 'Afternoon', 'Evening', 'Anytime'];
const ICONS = ['💧', '🏃', '🎯', '📚', '🧘', '✍️', '🌙', '🥗', '💻', '🎸', '🚶', '🧠'];
const ACCENTS = [
  { label: 'Indigo', value: '#6366f1' },
  { label: 'Emerald', value: '#10b981' },
  { label: 'Sky', value: '#0ea5e9' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#f43f5e' },
];
const CATEGORY_COLORS = {
  Health: '#10b981',
  Focus: '#6366f1',
  Mindfulness: '#a855f7',
  Learning: '#0ea5e9',
  Lifestyle: '#f59e0b',
};

function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromISO(iso) {
  if (!iso || typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return new Date();
  }
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(iso, delta) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + delta);
  return toISO(d);
}

function todayISO() {
  return toISO(new Date());
}

function currentMonthISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthDateRange(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) {
    const t = todayISO();
    return { start: addDays(t, -13), end: t };
  }
  const [y, m] = ym.split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  return { start: toISO(start), end: toISO(end) };
}

function listDatesBetween(startIso, endIso) {
  let s = startIso;
  let e = endIso;
  if (!s || !e) {
    const t = todayISO();
    return [addDays(t, -13), t];
  }
  if (s > e) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  const out = [];
  let cursor = s;
  let safety = 0;
  while (cursor <= e && safety < 370) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    safety++;
  }
  return out.length ? out : [todayISO()];
}

function formatReadable(iso) {
  return fromISO(iso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShort(iso) {
  return fromISO(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function getTier(rate) {
  return CONSISTENCY_TIERS.find((t) => rate >= t.min) || CONSISTENCY_TIERS[CONSISTENCY_TIERS.length - 1];
}

function getNextTier(rate) {
  const asc = [...CONSISTENCY_TIERS].reverse();
  return asc.find((t) => t.min > rate) || null;
}

function unitToDays(count, unit) {
  const n = Math.max(1, Number(count) || 1);
  if (unit === 'week') return n * 7;
  if (unit === 'month') return n * 30;
  return n;
}

// Build a 1-tap Google Calendar URL so the user's phone gets real push notifications
function buildGoogleCalendarUrl({ title, timeHHMM = '08:00', details = '', repeatDays = 30 }) {
  const [hh, mm] = (timeHHMM || '08:00').split(':').map((v) => String(Number(v) || 0).padStart(2, '0'));
  const t = new Date();
  const y = t.getFullYear();
  const mo = String(t.getMonth() + 1).padStart(2, '0');
  const da = String(t.getDate()).padStart(2, '0');
  const startStr = `${y}${mo}${da}T${hh}${mm}00`;
  const endHour = String((Number(hh) + 0) % 24).padStart(2, '0');
  const endMin = String(Math.min(59, Number(mm) + 20)).padStart(2, '0');
  const endStr = `${y}${mo}${da}T${endHour}${endMin}00`;
  const recur = repeatDays > 1 ? `&recur=RRULE:FREQ=DAILY;COUNT=${Math.min(365, repeatDays)}` : '';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Cadence Reminder: ${title}`,
    dates: `${startStr}/${endStr}`,
    details: `${details || 'Check off your habit or challenge in Cadence.'}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}${recur}`;
}

// Download a standard .ics calendar alarm file (works on Android, iPhone, Windows, Mac)
function downloadICSReminder({ title, timeHHMM = '08:00', details = '', repeatDays = 30 }) {
  const [hh, mm] = (timeHHMM || '08:00').split(':').map((v) => String(Number(v) || 0).padStart(2, '0'));
  const t = new Date();
  const y = t.getFullYear();
  const mo = String(t.getMonth() + 1).padStart(2, '0');
  const da = String(t.getDate()).padStart(2, '0');
  const dtStart = `${y}${mo}${da}T${hh}${mm}00`;
  const uid = `cadence-${Date.now()}@local`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence Habit Studio//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dtStart}`,
    `RRULE:FREQ=DAILY;COUNT=${Math.min(365, Math.max(1, repeatDays))}`,
    `SUMMARY:Cadence: ${title}`,
    `DESCRIPTION:${(details || 'Daily reminder to update your Cadence tracker.').replace(/\n/g, ' ')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cadence-reminder-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

function createSampleChallenges() {
  const t = todayISO();
  return [
    {
      id: 'c_active_1',
      title: '7-Day Digital Detox',
      category: 'Lifestyle',
      icon: '📵',
      durationCount: 7,
      durationUnit: 'day',
      totalDays: 7,
      startDate: addDays(t, -2),
      completedDates: [addDays(t, -2), addDays(t, -1)],
      status: 'active',
      completedAt: null,
      reminderTime: '21:00',
      note: 'Zero social media scrolling after 9 PM',
    },
    {
      id: 'c_active_2',
      title: '2-Day Hydration Reset',
      category: 'Health',
      icon: '💧',
      durationCount: 2,
      durationUnit: 'day',
      totalDays: 2,
      startDate: t,
      completedDates: [],
      status: 'active',
      completedAt: null,
      reminderTime: '10:00',
      note: 'Hit 3L of water each day',
    },
    {
      id: 'c_done_1',
      title: '5-Day Morning Walk Streak',
      category: 'Health',
      icon: '🚶',
      durationCount: 5,
      durationUnit: 'day',
      totalDays: 5,
      startDate: addDays(t, -15),
      completedDates: [
        addDays(t, -15),
        addDays(t, -14),
        addDays(t, -13),
        addDays(t, -12),
        addDays(t, -11),
      ],
      status: 'completed',
      completedAt: addDays(t, -11),
      reminderTime: '07:00',
      note: 'Brisk 20-minute sunlight walk before breakfast',
    },
    {
      id: 'c_done_2',
      title: '1-Week No Added Sugar',
      category: 'Health',
      icon: '🥗',
      durationCount: 1,
      durationUnit: 'week',
      totalDays: 7,
      startDate: addDays(t, -28),
      completedDates: [
        addDays(t, -28),
        addDays(t, -27),
        addDays(t, -26),
        addDays(t, -25),
        addDays(t, -24),
        addDays(t, -23),
        addDays(t, -22),
      ],
      status: 'completed',
      completedAt: addDays(t, -22),
      reminderTime: '13:00',
      note: 'Swapped sweets for fresh fruit and herbal tea',
    },
  ];
}

function createSampleData() {
  const t = todayISO();
  const habits = [
    { id: 'h1', name: 'Morning Hydration', category: 'Health', time: 'Morning', icon: '💧', color: '#0ea5e9', reminderTime: '07:30', note: '500ml water right after waking up' },
    { id: 'h2', name: '30-Min Workout', category: 'Health', time: 'Morning', icon: '🏃', color: '#10b981', reminderTime: '08:00', note: 'Strength, run, or mobility flow' },
    { id: 'h3', name: 'Deep Work Sprint', category: 'Focus', time: 'Morning', icon: '🎯', color: '#6366f1', reminderTime: '10:00', note: '90 mins focused on #1 priority' },
    { id: 'h4', name: 'Read 25 Pages', category: 'Learning', time: 'Afternoon', icon: '📚', color: '#8b5cf6', reminderTime: '17:00', note: 'Non-fiction or skill building' },
    { id: 'h5', name: 'Mindful Meditation', category: 'Mindfulness', time: 'Evening', icon: '🧘', color: '#f43f5e', reminderTime: '20:30', note: '10 minutes breathing practice' },
    { id: 'h6', name: 'Evening Journal', category: 'Mindfulness', time: 'Evening', icon: '✍️', color: '#f59e0b', reminderTime: '21:30', note: '3 wins & tomorrow’s top task' },
    { id: 'h7', name: 'No Late Screens', category: 'Lifestyle', time: 'Evening', icon: '🌙', color: '#6366f1', reminderTime: '22:15', note: 'Phone away 45 mins before bed' },
  ];

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const prob = { h1: 0.94, h2: 0.82, h3: 0.85, h4: 0.72, h5: 0.66, h6: 0.58, h7: 0.49 };
  const logs = {};

  for (let offset = 89; offset >= 0; offset--) {
    const iso = addDays(t, -offset);
    const done = [];
    habits.forEach((h) => {
      if (offset === 0) {
        if (['h1', 'h2', 'h3'].includes(h.id)) done.push(h.id);
      } else if (rand() < Math.min(0.97, prob[h.id] + (offset < 21 ? 0.06 : 0))) {
        done.push(h.id);
      }
    });
    logs[iso] = done;
  }

  return {
    habits,
    logs,
    challenges: createSampleChallenges(),
    reminderSettings: {
      enabled: true,
      dailyCheckInTime: '20:00',
      lastFiredMap: {},
    },
    schemaVersion: 3,
  };
}

function loadInitialData() {
  return createSampleData();
}

function loadInitialTheme() {
  return 'dark';
}

function loadVoicePref() {
  return { gender: 'female', autoSpeak: true, wakePhrase: 'hey cadence', wakeEnabled: false };
}

function loadDashPref() {
  return { mode: 'preset', days: 14, month: currentMonthISO(), start: addDays(todayISO(), -13), end: todayISO() };
}

function ProgressRing({ percent = 0, size = 146, stroke = 12, isDark }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-sm">
        <defs>
          <linearGradient id="auraRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)'}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#auraRingGrad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.65s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold tracking-tight">{percent}%</span>
        <span className={`text-[10px] font-bold uppercase tracking-widest mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          Done today
        </span>
      </div>
    </div>
  );
}

function selectVoice(gender) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const english = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
  const pool = english.length ? english : voices;
  const femaleHints = ['samantha', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'zira', 'aria', 'jenny', 'nova', 'google us english', 'google uk english female', 'female', 'susan', 'eva', 'heera', 'veena'];
  const maleHints = ['daniel', 'alex', 'fred', 'david', 'mark', 'guy', 'george', 'oliver', 'ryan', 'google uk english male', 'male', 'arthur', 'ravi', 'rishi'];
  const hints = gender === 'male' ? maleHints : femaleHints;
  return pool.find((v) => hints.some((h) => v.name.toLowerCase().includes(h))) || pool[0];
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [authForm, setAuthForm] = useState({ fullName: '', email: '', password: '' });
  const [forgotStep, setForgotStep] = useState(1); // 1 = request code, 2 = verify & reset
  const [resetCodeDisplay, setResetCodeDisplay] = useState('');
  const [resetForm, setResetForm] = useState({ code: '', newPassword: '', confirmPassword: '' });
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showResetNewPwd, setShowResetNewPwd] = useState(false);
  const [showResetConfirmPwd, setShowResetConfirmPwd] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [changePwdForm, setChangePwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changePwdError, setChangePwdError] = useState('');
  const [changePwdSuccess, setChangePwdSuccess] = useState('');
  const [changePwdBusy, setChangePwdBusy] = useState(false);
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [syncStatus, setSyncStatus] = useState('syncing'); // 'synced' | 'syncing' | 'error'
  const [syncErrorMsg, setSyncErrorMsg] = useState('');
  const hasLoadedCloudRef = useRef(false);
  const skipNextSaveRef = useRef(false);
  const lastLocalEditRef = useRef(0);
  const lastUpdatedAtRef = useRef(null);
  const [data, setData] = useState(() => createSampleData());
  const [theme, setTheme] = useState(loadInitialTheme);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Dashboard Range / Default View
  const [defaultDashPref, setDefaultDashPref] = useState(loadDashPref);
  const [rangeMode, setRangeMode] = useState(() => loadDashPref().mode); // 'preset' | 'month' | 'custom'
  const [presetDays, setPresetDays] = useState(() => loadDashPref().days || 14);
  const [selectedMonth, setSelectedMonth] = useState(() => loadDashPref().month || currentMonthISO());
  const [customStart, setCustomStart] = useState(() => loadDashPref().start || addDays(todayISO(), -13));
  const [customEnd, setCustomEnd] = useState(() => loadDashPref().end || todayISO());

  const [matrixDays, setMatrixDays] = useState(14);
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [eraseDayDate, setEraseDayDate] = useState(todayISO());

  // Notification permission state
  const [notifPerm, setNotifPerm] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  // Habit modal
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState(null);
  const [formState, setFormState] = useState({
    name: '',
    category: 'Health',
    time: 'Morning',
    icon: '💧',
    color: '#6366f1',
    reminderTime: '08:00',
    note: '',
  });

  // Challenge modal
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [challengeForm, setChallengeForm] = useState({
    title: '',
    category: 'Health',
    icon: '🔥',
    durationCount: 7,
    durationUnit: 'day',
    reminderTime: '09:00',
    note: '',
  });

  // Confirm & Toast
  const [confirmState, setConfirmState] = useState(null);
  const [toast, setToast] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pasteCodeOpen, setPasteCodeOpen] = useState(false);
  const [pasteCodeValue, setPasteCodeValue] = useState('');
  const fileInputRef = useRef(null);

  // AI Assistant state
  const [aiOpen, setAiOpen] = useState(false);
  const [voicePref, setVoicePref] = useState(loadVoicePref);
  const [aiInput, setAiInput] = useState('');
  const [pendingAIFlow, setPendingAIFlow] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [wakeStatus, setWakeStatus] = useState('off'); // 'off' | 'armed' | 'error'
  const [wakeDraft, setWakeDraft] = useState(() => loadVoicePref().wakePhrase || 'hey cadence');
  const [showWakeSettings, setShowWakeSettings] = useState(false);
  const recognitionRef = useRef(null);
  const wakeRecRef = useRef(null);
  const processAIRef = useRef(null);
  const chatEndRef = useRef(null);
  const [messages, setMessages] = useState([
    {
      id: 'm_welcome',
      role: 'assistant',
      text: 'Hi! I’m Cadence AI. Speak or type to create a Day/Week/Month challenge, set reminders, add habits, check off today’s tasks, switch themes, or check your progress.',
      time: 'Now',
    },
  ]);

  const isDark = theme === 'dark';

  const applyRemoteData = (payload, updatedAt) => {
    if (!payload || typeof payload !== 'object') return;
    if (updatedAt && lastUpdatedAtRef.current === updatedAt) return;
    lastUpdatedAtRef.current = updatedAt || lastUpdatedAtRef.current;
    const normalized = normalizeUserData(payload);
    skipNextSaveRef.current = true;
    setData(normalized);
    if (normalized.uiPrefs) {
      if (normalized.uiPrefs.theme === 'light' || normalized.uiPrefs.theme === 'dark') {
        setTheme(normalized.uiPrefs.theme);
      }
      if (normalized.uiPrefs.voicePref && typeof normalized.uiPrefs.voicePref === 'object') {
        setVoicePref((prev) => ({
          ...prev,
          gender: normalized.uiPrefs.voicePref.gender === 'male' ? 'male' : 'female',
          autoSpeak: normalized.uiPrefs.voicePref.autoSpeak !== false,
          wakePhrase:
            typeof normalized.uiPrefs.voicePref.wakePhrase === 'string' && normalized.uiPrefs.voicePref.wakePhrase.trim()
              ? normalized.uiPrefs.voicePref.wakePhrase.trim().toLowerCase()
              : prev.wakePhrase,
        }));
      }
      if (normalized.uiPrefs.defaultDashPref && typeof normalized.uiPrefs.defaultDashPref === 'object') {
        setDefaultDashPref(normalized.uiPrefs.defaultDashPref);
      }
    }
  };

  // Restore existing DB session on page load via HttpOnly cookie (zero localStorage)
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const res = await fetch(`${API_BASE}?action=me&t=${Date.now()}`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!active) return;
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const json = await res.json();
          if (json?.user?.email) {
            hasLoadedCloudRef.current = true;
            setSession({ token: null, user: json.user, mode: 'neon' });
            if (json.data) applyRemoteData(json.data, json.updatedAt);
            setSyncStatus('synced');
            setSyncErrorMsg('');
          }
        }
      } catch {
        // Not signed in or DB endpoint unavailable in local preview
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    checkSession();
    return () => { active = false; };
  }, []);

  // Pull latest data from Neon PostgreSQL for instant cross-device sync
  const pullFromCloud = async (silent = false) => {
    if (!session?.user?.email) return;
    if (silent && Date.now() - lastLocalEditRef.current < 1500) return;
    try {
      if (!silent) setSyncStatus('syncing');
      const headers = {};
      if (session.token) headers.Authorization = `Bearer ${session.token}`;
      const res = await fetch(`${API_BASE}?action=data&t=${Date.now()}`, {
        method: 'GET',
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setSession(null);
        setAuthMode('login');
        setAuthError('Your session expired or your password was changed on another device. Please sign in again.');
        return;
      }
      if (!res.ok) {
        setSyncStatus('error');
        setSyncErrorMsg('Could not reach Neon database.');
        return;
      }
      const json = await res.json();
      if (json?.data && typeof json.data === 'object' && Array.isArray(json.data.habits)) {
        applyRemoteData(json.data, json.updatedAt);
      }
      hasLoadedCloudRef.current = true;
      setSyncStatus('synced');
      setSyncErrorMsg('');
      if (!silent) showToast('Synced latest data from Neon DB!', 'success');
    } catch {
      setSyncStatus('error');
      setSyncErrorMsg('Database connection lost. Changes will sync once reconnected.');
    }
  };

  // Real-time polling: sync on mount, window focus, tab return, and every 3 seconds
  useEffect(() => {
    if (!session?.user?.email) {
      hasLoadedCloudRef.current = false;
      return;
    }

    hasLoadedCloudRef.current = true;
    const onFocus = () => pullFromCloud(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullFromCloud(true);
    };
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') pullFromCloud(true);
    }, 3000);

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session?.user?.email, session?.token]);

  // Save EVERY change (habits, challenges, logs, deletes, resets, UI prefs) strictly to Neon DB (zero localStorage)
  useEffect(() => {
    if (!session?.user?.email) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    if (!hasLoadedCloudRef.current) return;

    lastLocalEditRef.current = Date.now();
    const timer = setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        const payload = {
          ...data,
          uiPrefs: {
            theme,
            voicePref: {
              gender: voicePref.gender,
              autoSpeak: voicePref.autoSpeak,
              wakePhrase: voicePref.wakePhrase,
            },
            defaultDashPref,
          },
        };
        const res = await fetch(`${API_BASE}?action=data`, {
          method: 'PUT',
          headers: getAuthHeaders(session.token),
          credentials: 'include',
          body: JSON.stringify({ data: payload }),
        });
        if (res.status === 401) {
          setSession(null);
          setAuthMode('login');
          setAuthError('Your session expired. Please sign in again.');
          return;
        }
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          if (json?.savedAt) lastUpdatedAtRef.current = json.savedAt;
          setSyncStatus('synced');
          setSyncErrorMsg('');
        } else {
          setSyncStatus('error');
          setSyncErrorMsg('Failed to save change to Neon DB.');
        }
      } catch {
        setSyncStatus('error');
        setSyncErrorMsg('Could not save to Neon DB. Check your connection.');
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [data, theme, voicePref.gender, voicePref.autoSpeak, voicePref.wakePhrase, defaultDashPref, session?.user?.email, session?.token]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const fullName = authForm.fullName.trim();
    const email = authForm.email.trim().toLowerCase();
    const password = authForm.password;

    if (!email || !password) {
      setAuthError('Please enter your email and password.');
      return;
    }
    if (authMode === 'register' && !fullName) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setAuthBusy(true);
    try {
      const endpoint = `${API_BASE}?action=${authMode}`;
      const body = authMode === 'register'
        ? { fullName, email, password, initialData: createSampleData() }
        : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setAuthError('Database API is unavailable here. Please open your deployed Vercel or Netlify app URL.');
        setAuthBusy(false);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Authentication failed.');
        setAuthBusy(false);
        return;
      }
      skipNextSaveRef.current = true;
      hasLoadedCloudRef.current = true;
      lastUpdatedAtRef.current = json.updatedAt || null;
      setSession({ token: json.token || null, user: json.user, mode: 'neon' });
      if (json.data && Array.isArray(json.data.habits)) {
        applyRemoteData(json.data, json.updatedAt);
      } else {
        setData(createSampleData());
      }
      setSyncStatus('synced');
      setSyncErrorMsg('');
      setAuthForm({ fullName: '', email: '', password: '' });
      setAuthBusy(false);
    } catch {
      setAuthError('Could not connect to Neon database. Please check your internet connection and DATABASE_URL.');
      setAuthBusy(false);
    }
  };

  const handleForgotRequest = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const email = authForm.email.trim().toLowerCase();
    if (!email) {
      setAuthError('Please enter your registered email address.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch(`${API_BASE}?action=forgot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(json.error || 'Could not generate reset code.');
        setAuthBusy(false);
        return;
      }
      setResetCodeDisplay(json.resetCode || '');
      setResetForm({ code: '', newPassword: '', confirmPassword: '' });
      setForgotStep(2);
      setAuthNotice('A 6-digit reset code was generated and stored securely in Neon DB (valid for 15 minutes).');
    } catch {
      setAuthError('Could not reach database server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const email = authForm.email.trim().toLowerCase();
    const { code, newPassword, confirmPassword } = resetForm;
    if (!code.trim()) {
      setAuthError('Please enter the 6-digit reset code.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setAuthError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch(`${API_BASE}?action=reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, code: code.trim(), newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(json.error || 'Reset failed.');
        setAuthBusy(false);
        return;
      }
      skipNextSaveRef.current = true;
      hasLoadedCloudRef.current = true;
      lastUpdatedAtRef.current = json.updatedAt || null;
      setSession({ token: json.token || null, user: json.user, mode: 'neon' });
      if (json.data && Array.isArray(json.data.habits)) applyRemoteData(json.data, json.updatedAt);
      setSyncStatus('synced');
      setForgotStep(1);
      setResetCodeDisplay('');
      setResetForm({ code: '', newPassword: '', confirmPassword: '' });
      showToast('Password reset! Old sessions logged out across all devices.', 'success');
    } catch {
      setAuthError('Could not reach database server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setChangePwdError('');
    setChangePwdSuccess('');
    const { currentPassword, newPassword, confirmPassword } = changePwdForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setChangePwdError('Please fill in all three password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setChangePwdError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangePwdError('New passwords do not match.');
      return;
    }
    setChangePwdBusy(true);
    try {
      const res = await fetch(`${API_BASE}?action=change-password`, {
        method: 'POST',
        headers: getAuthHeaders(session?.token),
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setChangePwdError(json.error || 'Could not change password.');
        setChangePwdBusy(false);
        return;
      }
      if (json.token) {
        setSession((prev) => (prev ? { ...prev, token: json.token } : prev));
      }
      setChangePwdSuccess('Password updated! Other devices were signed out for security.');
      setChangePwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password changed successfully!', 'success');
      setTimeout(() => {
        setChangePwdOpen(false);
        setChangePwdSuccess('');
      }, 1200);
    } catch {
      setChangePwdError('Could not connect to database server.');
    } finally {
      setChangePwdBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      const headers = {};
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      await fetch(`${API_BASE}?action=logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
    } catch { /* ignore */ }
    hasLoadedCloudRef.current = false;
    lastUpdatedAtRef.current = null;
    setSession(null);
    setData(createSampleData());
    setAuthMode('login');
    setAuthForm({ fullName: '', email: '', password: '' });
    setAuthError('');
    setAuthNotice('');
    showToast('Signed out securely.', 'info');
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, aiOpen]);

  // Escape key closes open modals cleanly
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setHabitModalOpen(false);
        setChallengeModalOpen(false);
        setConfirmState(null);
        setAiOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showToast = (message, tone = 'info') => {
    setToast({ message, tone, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && prev.message === message ? null : prev));
    }, 3000);
  };

  // Fire a real browser notification if granted, else show toast
  const triggerNotification = (title, body) => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
        return;
      } catch {
        // fallback to toast
      }
    }
    showToast(`🔔 ${title}: ${body}`, 'info');
  };

  // Live Reminder Checker (runs every 30s while app is open)
  useEffect(() => {
    if (!data.reminderSettings?.enabled) return;
    const interval = setInterval(() => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const hhmm = `${hh}:${mm}`;
      const t = todayISO();
      const fired = data.reminderSettings?.lastFiredMap || {};

      // Check daily check-in reminder
      const dailyKey = `daily_${t}_${hhmm}`;
      if (data.reminderSettings.dailyCheckInTime === hhmm && !fired[dailyKey]) {
        const done = getDayDoneCount(t);
        if (done < data.habits.length) {
          triggerNotification('Cadence Daily Check-In', `You have ${data.habits.length - done} habit(s) left to complete today!`);
          setData((prev) => ({
            ...prev,
            reminderSettings: {
              ...prev.reminderSettings,
              lastFiredMap: { ...(prev.reminderSettings?.lastFiredMap || {}), [dailyKey]: true },
            },
          }));
        }
      }

      // Check active habit reminders
      data.habits.forEach((h) => {
        const key = `h_${h.id}_${t}_${hhmm}`;
        if (h.reminderTime === hhmm && !isCompleted(h.id, t) && !fired[key]) {
          triggerNotification(`Habit Reminder: ${h.icon} ${h.name}`, h.note || 'Time to complete this habit!');
          setData((prev) => ({
            ...prev,
            reminderSettings: {
              ...prev.reminderSettings,
              lastFiredMap: { ...(prev.reminderSettings?.lastFiredMap || {}), [key]: true },
            },
          }));
        }
      });

      // Check active challenge reminders
      (data.challenges || []).forEach((c) => {
        if (c.status === 'completed') return;
        const key = `c_${c.id}_${t}_${hhmm}`;
        if (c.reminderTime === hhmm && !(c.completedDates || []).includes(t) && !fired[key]) {
          triggerNotification(`Challenge Reminder: ${c.icon} ${c.title}`, 'Keep your challenge streak alive today!');
          setData((prev) => ({
            ...prev,
            reminderSettings: {
              ...prev.reminderSettings,
              lastFiredMap: { ...(prev.reminderSettings?.lastFiredMap || {}), [key]: true },
            },
          }));
        }
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [data]);

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      showToast('Browser notifications are not supported here. Use Google Calendar buttons for phone alerts!', 'warning');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
      if (res === 'granted') {
        showToast('Notifications enabled!', 'success');
        triggerNotification('Cadence Reminders Active', 'You will receive alerts at your scheduled times while open.');
      } else {
        showToast('Permission denied — use Google Calendar 1-tap reminders for phone alerts.', 'warning');
      }
    } catch {
      showToast('Could not request permission — use Google Calendar sync.', 'warning');
    }
  };

  // Voice Output helpers
  const speakText = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}]/gu, ''));
      const voice = selectVoice(voicePref.gender);
      if (voice) utter.voice = voice;
      utter.rate = voicePref.gender === 'female' ? 1.02 : 0.96;
      utter.pitch = voicePref.gender === 'female' ? 1.08 : 0.92;
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  };

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  // Styling tokens
  const ui = useMemo(
    () => ({
      shell: isDark ? 'bg-[#070910] text-slate-100' : 'bg-[#f6f7fb] text-slate-900',
      sidebar: isDark
        ? 'bg-[#0b0e18]/90 border-white/[0.06] backdrop-blur-2xl'
        : 'bg-white/85 border-slate-200/70 backdrop-blur-2xl',
      card: isDark
        ? 'bg-[#0f1320]/85 border-white/[0.07] shadow-[0_12px_36px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl'
        : 'bg-white/95 border-slate-200/70 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.08)] backdrop-blur-xl',
      cardSoft: isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50/90 border-slate-200/70',
      textMuted: isDark ? 'text-slate-400' : 'text-slate-500',
      input: isDark
        ? 'bg-[#090c14] border-white/10 text-slate-100 placeholder-slate-500 focus:border-indigo-400'
        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-500',
      border: isDark ? 'border-white/[0.06]' : 'border-slate-200/70',
      hoverRow: isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/80',
      chartGrid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
      chartText: isDark ? '#94a3b8' : '#64748b',
      tooltipBg: isDark ? '#0f172a' : '#ffffff',
      tooltipBorder: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
    }),
    [isDark]
  );

  // Metric helpers (all guarded against zero habits / NaN)
  const isCompleted = (habitId, iso) => {
    const arr = data.logs[iso];
    return Array.isArray(arr) && arr.includes(habitId);
  };

  const getDayDoneCount = (iso) => {
    const arr = data.logs[iso] || [];
    return data.habits.filter((h) => arr.includes(h.id)).length;
  };

  const getDayRate = (iso) => {
    if (data.habits.length === 0) return 0;
    return Math.round((getDayDoneCount(iso) / data.habits.length) * 100);
  };

  const getHabitRate = (habitId, days = 30) => {
    const t = todayISO();
    let count = 0;
    for (let i = 0; i < days; i++) {
      if (isCompleted(habitId, addDays(t, -i))) count++;
    }
    return days > 0 ? Math.round((count / days) * 100) : 0;
  };

  const getHabitStreak = (habitId) => {
    const t = todayISO();
    let streak = 0;
    let cursor = isCompleted(habitId, t) ? t : addDays(t, -1);
    for (let i = 0; i < 365; i++) {
      if (isCompleted(habitId, cursor)) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  };

  const getHabitBestStreak = (habitId) => {
    const t = todayISO();
    let best = 0;
    let run = 0;
    for (let i = 90; i >= 0; i--) {
      if (isCompleted(habitId, addDays(t, -i))) {
        run++;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    return best;
  };

  const getAvgRate = (days, offset = 0) => {
    if (data.habits.length === 0 || days <= 0) return 0;
    const end = addDays(todayISO(), -offset);
    let sum = 0;
    for (let i = 0; i < days; i++) sum += getDayRate(addDays(end, -i));
    return Math.round(sum / days);
  };

  // Active Dashboard Range Dates
  const activeDates = useMemo(() => {
    const t = todayISO();
    if (rangeMode === 'month') {
      const { start, end } = getMonthDateRange(selectedMonth);
      return listDatesBetween(start, end);
    }
    if (rangeMode === 'custom') {
      return listDatesBetween(customStart, customEnd);
    }
    return listDatesBetween(addDays(t, -(presetDays - 1)), t);
  }, [rangeMode, presetDays, selectedMonth, customStart, customEnd]);

  const activeRangeLabel = useMemo(() => {
    if (rangeMode === 'month') return formatMonthLabel(selectedMonth);
    if (rangeMode === 'custom') {
      const s = customStart <= customEnd ? customStart : customEnd;
      const e = customStart <= customEnd ? customEnd : customStart;
      return `${formatShort(s)} – ${formatShort(e)}`;
    }
    return `Last ${presetDays} days`;
  }, [rangeMode, presetDays, selectedMonth, customStart, customEnd]);

  const saveCurrentAsDefault = () => {
    setDefaultDashPref({
      mode: rangeMode,
      days: presetDays,
      month: selectedMonth,
      start: customStart,
      end: customEnd,
    });
    showToast(`Default dashboard view saved (${activeRangeLabel})`, 'success');
  };

  const resetToDefaultView = () => {
    setRangeMode(defaultDashPref.mode);
    setPresetDays(defaultDashPref.days || 14);
    setSelectedMonth(defaultDashPref.month || currentMonthISO());
    setCustomStart(defaultDashPref.start || addDays(todayISO(), -13));
    setCustomEnd(defaultDashPref.end || todayISO());
    showToast('Restored your default dashboard view', 'info');
  };

  // Actions
  const toggleHabit = (habitId, iso) => {
    setData((prev) => {
      const current = Array.isArray(prev.logs[iso]) ? [...prev.logs[iso]] : [];
      const idx = current.indexOf(habitId);
      const adding = idx === -1;
      if (adding) current.push(habitId);
      else current.splice(idx, 1);

      const nextLogs = { ...prev.logs, [iso]: current };
      const doneAfter = prev.habits.filter((h) => current.includes(h.id)).length;
      if (adding && prev.habits.length > 0 && doneAfter === prev.habits.length) {
        showToast(`Perfect day! 100% completed for ${iso === todayISO() ? 'today' : formatShort(iso)} 🎉`, 'success');
      }
      return { ...prev, logs: nextLogs };
    });
  };

  const markAllForDate = (iso) => {
    setData((prev) => ({
      ...prev,
      logs: { ...prev.logs, [iso]: prev.habits.map((h) => h.id) },
    }));
    showToast('All habits checked off!', 'success');
  };

  const eraseSingleDayData = (iso) => {
    setData((prev) => {
      const nextLogs = { ...prev.logs };
      delete nextLogs[iso];
      const nextChallenges = (prev.challenges || []).map((c) => {
        const filteredDates = (c.completedDates || []).filter((d) => d !== iso);
        const stillDone = filteredDates.length >= c.totalDays;
        return {
          ...c,
          completedDates: filteredDates,
          status: stillDone ? 'completed' : 'active',
          completedAt: stillDone ? c.completedAt : null,
        };
      });
      return { ...prev, logs: nextLogs, challenges: nextChallenges };
    });
    showToast(`Erased data for ${formatShort(iso)}`, 'info');
  };

  const toggleChallengeCheckIn = (challengeId, iso = todayISO()) => {
    setData((prev) => {
      const challenges = (prev.challenges || []).map((c) => {
        if (c.id !== challengeId) return c;
        const dates = Array.isArray(c.completedDates) ? [...c.completedDates] : [];
        const idx = dates.indexOf(iso);
        if (idx === -1) dates.push(iso);
        else dates.splice(idx, 1);
        const doneNow = dates.length >= c.totalDays;
        if (doneNow && c.status !== 'completed') {
          showToast(`🏆 Achievement unlocked: "${c.title}"!`, 'success');
        }
        return {
          ...c,
          completedDates: dates,
          status: doneNow ? 'completed' : 'active',
          completedAt: doneNow ? iso : null,
        };
      });
      return { ...prev, challenges };
    });
  };

  const addChallengeDirect = ({ title, category = 'Health', icon = '🔥', durationCount = 7, durationUnit = 'day', reminderTime = '09:00', note = '' }) => {
    const totalDays = unitToDays(durationCount, durationUnit);
    const newChallenge = {
      id: 'c_' + Date.now(),
      title: title.trim(),
      category,
      icon,
      durationCount: Math.max(1, Number(durationCount) || 1),
      durationUnit,
      totalDays,
      startDate: todayISO(),
      completedDates: [],
      status: 'active',
      completedAt: null,
      reminderTime: reminderTime || '09:00',
      note: note.trim(),
    };
    setData((prev) => ({ ...prev, challenges: [newChallenge, ...(prev.challenges || [])] }));
    showToast(`Challenge created: ${newChallenge.title} (${totalDays}d)`, 'success');
    return newChallenge;
  };

  const handleSaveChallengeModal = (e) => {
    e.preventDefault();
    if (!challengeForm.title.trim()) return;
    addChallengeDirect(challengeForm);
    setChallengeModalOpen(false);
    setChallengeForm({ title: '', category: 'Health', icon: '🔥', durationCount: 7, durationUnit: 'day', reminderTime: '09:00', note: '' });
  };

  const requestDeleteChallenge = (challenge) => {
    setConfirmState({
      title: 'Delete Challenge',
      message: `Remove "${challenge.title}" permanently?`,
      onConfirm: () => {
        setData((prev) => ({ ...prev, challenges: (prev.challenges || []).filter((c) => c.id !== challenge.id) }));
        showToast('Challenge deleted', 'info');
      },
    });
  };

  const openAddModal = () => {
    setEditingHabit(null);
    setFormState({ name: '', category: 'Health', time: 'Morning', icon: '💧', color: '#6366f1', reminderTime: '08:00', note: '' });
    setHabitModalOpen(true);
  };

  const openEditModal = (habit) => {
    setEditingHabit(habit);
    setFormState({
      name: habit.name,
      category: habit.category,
      time: habit.time,
      icon: habit.icon,
      color: habit.color,
      reminderTime: habit.reminderTime || '08:00',
      note: habit.note || '',
    });
    setHabitModalOpen(true);
  };

  const handleSaveHabit = (e) => {
    e.preventDefault();
    const trimmed = formState.name.trim();
    if (!trimmed) return;
    if (editingHabit) {
      setData((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === editingHabit.id ? { ...h, ...formState, name: trimmed } : h)),
      }));
      showToast('Habit updated', 'success');
    } else {
      setData((prev) => ({
        ...prev,
        habits: [...prev.habits, { id: 'h_' + Date.now(), ...formState, name: trimmed }],
      }));
      showToast('New habit created!', 'success');
    }
    setHabitModalOpen(false);
  };

  const requestDeleteHabit = (habit) => {
    setConfirmState({
      title: 'Delete Habit',
      message: `Remove "${habit.name}" and its check-in history from this browser?`,
      onConfirm: () => {
        setData((prev) => {
          const nextLogs = {};
          Object.keys(prev.logs).forEach((k) => {
            nextLogs[k] = (prev.logs[k] || []).filter((id) => id !== habit.id);
          });
          return { ...prev, habits: prev.habits.filter((h) => h.id !== habit.id), logs: nextLogs };
        });
        showToast('Habit deleted', 'info');
      },
    });
  };

  const requestEraseAllData = () => {
    setConfirmState({
      title: 'Erase ALL Data',
      message: 'This permanently clears all habits, logs, challenges, and achievements on this browser. Export JSON first if you want a backup.',
      onConfirm: () => {
        setData({
          habits: [],
          logs: {},
          challenges: [],
          reminderSettings: { enabled: true, dailyCheckInTime: '20:00', lastFiredMap: {} },
          schemaVersion: 3,
        });
        showToast('All user data erased', 'info');
      },
    });
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded', 'success');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        if (!Array.isArray(parsed.habits) || !parsed.logs) throw new Error('Invalid format');
        setData({
          habits: parsed.habits,
          logs: parsed.logs,
          challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
          reminderSettings: parsed.reminderSettings || { enabled: true, dailyCheckInTime: '20:00', lastFiredMap: {} },
          schemaVersion: 3,
        });
        showToast('JSON backup restored!', 'success');
      } catch {
        showToast('Invalid JSON backup file', 'warning');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopySyncCode = () => {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = encoded;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(encoded).catch(fallback);
    else fallback();
    setCopiedCode(true);
    showToast('Sync code copied!', 'success');
    setTimeout(() => setCopiedCode(false), 2200);
  };

  const handleApplySyncCode = () => {
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(pasteCodeValue.trim()))));
      if (!Array.isArray(parsed.habits) || !parsed.logs) throw new Error('Invalid');
      setData({
        habits: parsed.habits,
        logs: parsed.logs,
        challenges: Array.isArray(parsed.challenges) ? parsed.challenges : [],
        reminderSettings: parsed.reminderSettings || { enabled: true, dailyCheckInTime: '20:00', lastFiredMap: {} },
        schemaVersion: 3,
      });
      setPasteCodeOpen(false);
      setPasteCodeValue('');
      showToast('Synced data loaded!', 'success');
    } catch {
      showToast('Invalid sync code', 'warning');
    }
  };

  const requestResetDemo = () => {
    setConfirmState({
      title: 'Reset to Sample Data',
      message: 'Replace current data with the default demo habits, reminders, and challenges?',
      onConfirm: () => {
        setData(createSampleData());
        showToast('Demo data restored', 'success');
      },
    });
  };

  // ==================== INTERACTIVE MULTILINGUAL AI ASSISTANT ENGINE ====================
  const formatTime12 = (hhmm) => {
    if (!hhmm || !hhmm.includes(':')) return hhmm || '';
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = String(mStr).padStart(2, '0');
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${period} (${hhmm})`;
  };

  const pushAIMessage = (text, actions = null) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const botMsg = { id: 'a_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), role: 'assistant', text, time: nowTime, actions };
    setMessages((prev) => [...prev, botMsg]);
    if (voicePref.autoSpeak) speakText(text.replace(/\*\*/g, ''));
  };

  const confirmPendingAI = (flowOverride = null) => {
    const flow = flowOverride || pendingAIFlow;
    if (!flow) return;
    const hhmm = flow.timeHHMM || '09:00';
    const cleanTitle = (flow.name || 'Daily Activity').trim();
    const lowerTitle = cleanTitle.toLowerCase();
    const icon = lowerTitle.includes('water') || lowerTitle.includes('pani') || lowerTitle.includes('પાણી')
      ? '💧'
      : lowerTitle.includes('read') || lowerTitle.includes('book') || lowerTitle.includes('study')
      ? '📚'
      : lowerTitle.includes('run') || lowerTitle.includes('walk') || lowerTitle.includes('gym') || lowerTitle.includes('workout') || lowerTitle.includes('yoga')
      ? '🏃'
      : lowerTitle.includes('medit')
      ? '🧘'
      : lowerTitle.includes('sleep') || lowerTitle.includes('night')
      ? '🌙'
      : '🎯';

    if (flow.type === 'daily_reminder') {
      setData((prev) => ({
        ...prev,
        reminderSettings: { ...(prev.reminderSettings || {}), enabled: true, dailyCheckInTime: hhmm },
      }));
      showToast(`Default in-app daily reminder saved for ${formatTime12(hhmm)}!`, 'success');
      setPendingAIFlow(null);
      pushAIMessage(`Done! Your default in-app daily check-in reminder is saved for ${formatTime12(hhmm)} and synced to Neon DB. No Google Calendar redirect needed.`);
      return;
    }

    // Add habit + default in-app reminder directly (NO redirect to Google Calendar!)
    const newHabit = {
      id: 'h_' + Date.now(),
      name: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
      category: lowerTitle.includes('study') || lowerTitle.includes('read') || lowerTitle.includes('work') ? 'Productivity' : 'Health',
      time: Number(hhmm.split(':')[0]) < 12 ? 'Morning' : Number(hhmm.split(':')[0]) < 17 ? 'Afternoon' : 'Evening',
      icon,
      color: '#6366f1',
      reminderTime: hhmm,
      note: 'Added via Cadence AI',
    };
    setData((prev) => ({
      ...prev,
      habits: [...prev.habits, newHabit],
      reminderSettings: { ...(prev.reminderSettings || {}), enabled: true },
    }));
    showToast(`Saved "${newHabit.name}" with in-app reminder at ${formatTime12(hhmm)}!`, 'success');
    setPendingAIFlow(null);
    pushAIMessage(`All set! Added "${newHabit.name}" with a default in-app reminder at ${formatTime12(hhmm)}. It's saved straight to Neon DB and active across your devices (no Google Alerts redirect).`);
  };

  const handleAIActionClick = (action) => {
    if (!action) return;
    if (action.kind === 'cancel') {
      setPendingAIFlow(null);
      pushAIMessage('Cancelled! Let me know whenever you want to add an activity or set a reminder.');
      return;
    }
    if (action.kind === 'set_time') {
      const base = pendingAIFlow || { type: 'activity_reminder', name: null };
      const updated = { ...base, timeHHMM: action.value };
      setPendingAIFlow(updated);
      if (!updated.name) {
        pushAIMessage(
          `Got it — time set to ${formatTime12(action.value)}. What activity or habit should I add for that time?`,
          [{ label: 'Cancel', kind: 'cancel', style: 'ghost' }]
        );
      } else {
        pushAIMessage(
          `Ready to save "${updated.name}" with a default in-app reminder at ${formatTime12(action.value)}? (No Google Calendar redirect — saves straight to Neon DB.)`,
          [
            { label: 'Confirm & Save', kind: 'confirm', style: 'primary' },
            { label: 'Change Time', kind: 'ask_ampm', style: 'secondary' },
            { label: 'Cancel', kind: 'cancel', style: 'ghost' },
          ]
        );
      }
      return;
    }
    if (action.kind === 'ask_ampm') {
      const base = pendingAIFlow || { type: 'activity_reminder', name: null };
      const h = base.hour12 || (base.timeHHMM ? (Number(base.timeHHMM.split(':')[0]) % 12 || 12) : 10);
      const m = base.minute || (base.timeHHMM ? Number(base.timeHHMM.split(':')[1]) : 0);
      const mm = String(m).padStart(2, '0');
      const amVal = `${String(h === 12 ? 0 : h).padStart(2, '0')}:${mm}`;
      const pmVal = `${String(h === 12 ? 12 : h + 12).padStart(2, '0')}:${mm}`;
      pushAIMessage(
        `Should I set "${base.name || 'this activity'}" for morning or night?`,
        [
          { label: `${h}:${mm} AM (${amVal})`, kind: 'set_time', value: amVal, style: 'secondary' },
          { label: `${h}:${mm} PM (${pmVal})`, kind: 'set_time', value: pmVal, style: 'secondary' },
          { label: 'Cancel', kind: 'cancel', style: 'ghost' },
        ]
      );
      return;
    }
    if (action.kind === 'confirm') {
      confirmPendingAI();
      return;
    }
    if (action.kind === 'prompt') {
      processAICommand(action.value);
    }
  };

  const extractTimeDetails = (text) => {
    const lower = text.toLowerCase();
    const isAM = /\b(am|a\.m\.|morning|subah|savare|savar|mañana|manana)\b|સવારે|સુબહ|सुबह/.test(lower);
    const isPM = /\b(pm|p\.m\.|evening|night|afternoon|shaam|sham|raat|rat|saanj|sanj|tarde|noche)\b|સાંજે|રાત્રે|रात|शाम/.test(lower);

    // Match HH:MM (e.g., 10:30, 22:00)
    const colonMatch = lower.match(/\b(\d{1,2})\s*:\s*(\d{2})\b/);
    if (colonMatch) {
      let h = Number(colonMatch[1]);
      const m = Math.min(59, Number(colonMatch[2]));
      const mm = String(m).padStart(2, '0');
      if (h > 12 && h <= 23) {
        return { hhmm: `${String(h).padStart(2, '0')}:${mm}`, hour12: h % 12 || 12, minute: m, ambiguous: false };
      }
      if (h === 0) return { hhmm: `00:${mm}`, hour12: 12, minute: m, ambiguous: false };
      if (h === 24) return { hhmm: `00:${mm}`, hour12: 12, minute: m, ambiguous: false };
      if (isAM) {
        const hh = String(h === 12 ? 0 : h).padStart(2, '0');
        return { hhmm: `${hh}:${mm}`, hour12: h, minute: m, ambiguous: false };
      }
      if (isPM) {
        const hh = String(h === 12 ? 12 : h + 12).padStart(2, '0');
        return { hhmm: `${hh}:${mm}`, hour12: h, minute: m, ambiguous: false };
      }
      return { hhmm: null, hour12: h === 12 ? 12 : h, minute: m, ambiguous: true };
    }

    // Match bare hour after time markers or words like "at 10", "10 baje", "10 vage", "10 વાગ્યે", "10 am/pm"
    const bareMatch = lower.match(/(?:\b(?:at|@|for|around|on|to|by)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:am|pm|a\.m\.|p\.m\.|baje|bje|vage|vaje|hrs|hours|o'clock|oclock|વાગ્યે|बजे))/);
    if (bareMatch) {
      let h = Number(bareMatch[1] || bareMatch[2]);
      if (h >= 0 && h <= 24) {
        if (h === 24) return { hhmm: '00:00', hour12: 12, minute: 0, ambiguous: false };
        if (h > 12) return { hhmm: `${String(h).padStart(2, '0')}:00`, hour12: h % 12 || 12, minute: 0, ambiguous: false };
        if (h === 0) return { hhmm: '00:00', hour12: 12, minute: 0, ambiguous: false };
        if (isAM) {
          const hh = String(h === 12 ? 0 : h).padStart(2, '0');
          return { hhmm: `${hh}:00`, hour12: h, minute: 0, ambiguous: false };
        }
        if (isPM) {
          const hh = String(h === 12 ? 12 : h + 12).padStart(2, '0');
          return { hhmm: `${hh}:00`, hour12: h, minute: 0, ambiguous: false };
        }
        return { hhmm: null, hour12: h, minute: 0, ambiguous: true };
      }
    }
    return null;
  };

  const extractActivityName = (text) => {
    let cleaned = text
      .replace(/\b(please|pls|plz|hey|hi|hello|cadence|can you|could you|i want to|i need to|set|add|create|make|schedule|remind|me|reminder|alarm|alert|activity|habit|task|daily|routine|at|for|around|on|to|by|the|a|an|my|this|is|called|named|thing|want|am|pm|morning|evening|night|afternoon|subah|savare|shaam|raat|baje|vage|yaad|dilao|dila|karo|karna|rakhna|lagao|add karo|set karo|recordar|agregar)\b/gi, ' ')
      .replace(/\b\d{1,2}\s*(:\s*\d{2})?\b/g, ' ')
      .replace(/[વાગ્યેયાદકરોસવારેસાંજેરાત્રેबजेयादसुबहशामरातकरो]/g, ' ')
      .replace(/[,?.!@:;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 2) return null;
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  };

  const processAICommand = (rawText) => {
    const text = rawText.trim();
    if (!text) return;
    const lower = text.toLowerCase();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg = { id: 'u_' + Date.now(), role: 'user', text, time: nowTime };
    setMessages((prev) => [...prev, userMsg]);

    // Multilingual intent flags
    const isCancel = /^(no|cancel|stop|nevermind|never mind|nahi|mat|na|nah|નો|ના|રદ|नहीं|मत)\b/.test(lower);
    const isConfirm = /^(yes|yeah|yep|ok|okay|confirm|save|sure|do it|done|haa|ha|haan|theek|thik|sahi|done karo|save karo|હા|કરો|si|sí)\b/.test(lower);

    // Handle active multi-turn conversational flow FIRST!
    if (pendingAIFlow) {
      if (isCancel) {
        setPendingAIFlow(null);
        pushAIMessage('Okay, cancelled! What else can I help you with?');
        return;
      }

      if (isConfirm && pendingAIFlow.name && pendingAIFlow.timeHHMM) {
        confirmPendingAI(pendingAIFlow);
        return;
      }

      const timeInfo = extractTimeDetails(text);
      let updated = { ...pendingAIFlow };
      let resolvedTime = false;

      if (timeInfo) {
        if (timeInfo.hhmm) {
          updated.timeHHMM = timeInfo.hhmm;
          updated.hour12 = timeInfo.hour12;
          updated.minute = timeInfo.minute;
          resolvedTime = true;
        } else if (timeInfo.ambiguous) {
          updated.hour12 = timeInfo.hour12;
          updated.minute = timeInfo.minute;
        }
      } else if (/\b(am|morning|subah|savare|savar)\b|સવારે|सुबह/.test(lower) && updated.hour12) {
        const hh = String(updated.hour12 === 12 ? 0 : updated.hour12).padStart(2, '0');
        updated.timeHHMM = `${hh}:${String(updated.minute || 0).padStart(2, '0')}`;
        resolvedTime = true;
      } else if (/\b(pm|evening|night|shaam|raat|saanj|afternoon)\b|સાંજે|રાત્રે|रात|शाम/.test(lower) && updated.hour12) {
        const hh = String(updated.hour12 === 12 ? 12 : updated.hour12 + 12).padStart(2, '0');
        updated.timeHHMM = `${hh}:${String(updated.minute || 0).padStart(2, '0')}`;
        resolvedTime = true;
      }

      // If user sent an activity name (not just AM/PM or bare time)
      const possibleName = extractActivityName(text);
      if (possibleName && !updated.name) {
        updated.name = possibleName;
      } else if (possibleName && resolvedTime && possibleName.length > 2) {
        updated.name = possibleName;
      }

      setPendingAIFlow(updated);

      if (!updated.timeHHMM && updated.hour12) {
        const h = updated.hour12;
        const mm = String(updated.minute || 0).padStart(2, '0');
        const amVal = `${String(h === 12 ? 0 : h).padStart(2, '0')}:${mm}`;
        const pmVal = `${String(h === 12 ? 12 : h + 12).padStart(2, '0')}:${mm}`;
        pushAIMessage(
          updated.name
            ? `Almost done! Is "${updated.name}" at ${h}:${mm} AM (${amVal}) or ${h}:${mm} PM (${pmVal})?`
            : `Got it! Two quick questions: 1) What activity should I add? And 2) Is ${h}:${mm} AM (${amVal}) or PM (${pmVal})?`,
          [
            { label: `${h}:${mm} AM (${amVal})`, kind: 'set_time', value: amVal, style: 'secondary' },
            { label: `${h}:${mm} PM (${pmVal})`, kind: 'set_time', value: pmVal, style: 'secondary' },
            { label: 'Cancel', kind: 'cancel', style: 'ghost' },
          ]
        );
        return;
      }

      if (!updated.name) {
        pushAIMessage(
          `Time locked in for ${formatTime12(updated.timeHHMM)}! What activity or habit should I add for that time?`,
          [{ label: 'Cancel', kind: 'cancel', style: 'ghost' }]
        );
        return;
      }

      // Both name and time are ready -> ask for confirmation before saving default in-app reminder
      pushAIMessage(
        `Ready to save "${updated.name}" with a default in-app reminder at ${formatTime12(updated.timeHHMM)}? (Saves straight to Neon DB — no Google Alerts redirect.)`,
        [
          { label: 'Confirm & Save', kind: 'confirm', style: 'primary' },
          { label: 'Change Time', kind: 'ask_ampm', style: 'secondary' },
          { label: 'Cancel', kind: 'cancel', style: 'ghost' },
        ]
      );
      return;
    }

    // Standard single-turn & intent-aware routing (multilingual)
    const isReminderOrSchedule = /\b(remind|alarm|alert|activity|schedule|timer|yaad|notification|baje|vage|set|add|create)\b|યાદ|વાગ્યે|याद|बजे|recordar|agregar/.test(lower);
    const isChallenge = lower.includes('challenge') || lower.includes('challange') || lower.includes('goal for');
    const isDelete = /\b(delete|remove|hata|hatao|drop|erase)\b|કાઢો|हटाओ/.test(lower);
    const isProgress = /\b(score|progress|status|summary|report|stats|how am i|kitna)\b|પ્રગતિ|प्रगति/.test(lower);
    const isSync = /\b(sync|refresh|reload)\b/.test(lower);
    const isLogout = /\b(logout|log out|sign out|exit account)\b/.test(lower);

    if (isDelete) {
      const matchedHabit = data.habits.find((h) => lower.includes(h.name.toLowerCase()));
      const matchedChallenge = (data.challenges || []).find((c) => lower.includes(c.title.toLowerCase()));
      if (matchedChallenge && isChallenge) {
        setData((prev) => ({ ...prev, challenges: (prev.challenges || []).filter((c) => c.id !== matchedChallenge.id) }));
        pushAIMessage(`Deleted challenge "${matchedChallenge.title}" and synced to Neon DB.`);
      } else if (matchedHabit) {
        setData((prev) => {
          const nextLogs = {};
          Object.entries(prev.logs || {}).forEach(([k, v]) => {
            const copy = { ...(v || {}) };
            delete copy[matchedHabit.id];
            nextLogs[k] = copy;
          });
          return { ...prev, habits: prev.habits.filter((h) => h.id !== matchedHabit.id), logs: nextLogs };
        });
        pushAIMessage(`Deleted habit "${matchedHabit.name}" across all your devices.`);
      } else {
        pushAIMessage('Which habit or challenge should I delete? Tell me its exact name (e.g., "Delete Reading").');
      }
      return;
    }

    if (isChallenge) {
      const numMatch = lower.match(/(\d+)\s*(day|days|week|weeks|month|months|din|hafta|mahina)/);
      const count = numMatch ? Number(numMatch[1]) : 7;
      const rawUnit = numMatch ? numMatch[2] : 'day';
      const unit = rawUnit.startsWith('week') || rawUnit.startsWith('hafta') ? 'week' : rawUnit.startsWith('month') || rawUnit.startsWith('mahina') ? 'month' : 'day';
      let title = text
        .replace(/create|add|make|start|set|me|a|an|new|one|please|challenge|challange|goal|for|of|to|karo|banao/gi, ' ')
        .replace(/\d+\s*(day|days|week|weeks|month|months|din|hafta|mahina)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!title || title.length < 2) title = `${count}-${unit} Consistency Sprint`;
      else title = title.charAt(0).toUpperCase() + title.slice(1);
      const icon = lower.includes('water') || lower.includes('pani') ? '💧' : lower.includes('read') ? '📚' : lower.includes('run') || lower.includes('walk') ? '🏃' : lower.includes('sugar') ? '🥗' : '🔥';
      const created = addChallengeDirect({ title, icon, durationCount: count, durationUnit: unit, note: 'Created via Cadence AI' });
      setActiveTab('challenges');
      pushAIMessage(`Created your ${created.totalDays}-day challenge: "${created.title}" with a default in-app reminder at 09:00 AM (saved to Neon DB — no redirect).`);
      return;
    }

    if (isReminderOrSchedule && !isProgress && !lower.includes('achievement') && !lower.includes('dashboard') && !lower.includes('dark mode') && !lower.includes('light mode')) {
      const timeInfo = extractTimeDetails(text);
      const activityName = extractActivityName(text);

      // Case 1: User gave a time (e.g., "set activity at 10")
      if (timeInfo) {
        if (timeInfo.ambiguous) {
          const h = timeInfo.hour12;
          const mm = String(timeInfo.minute || 0).padStart(2, '0');
          const amVal = `${String(h === 12 ? 0 : h).padStart(2, '0')}:${mm}`;
          const pmVal = `${String(h === 12 ? 12 : h + 12).padStart(2, '0')}:${mm}`;
          const isDailyCheckin = /\b(check[- ]?in|daily reminder)\b/.test(lower) && !activityName;
          setPendingAIFlow({
            type: isDailyCheckin ? 'daily_reminder' : 'activity_reminder',
            name: activityName,
            hour12: h,
            minute: timeInfo.minute || 0,
            timeHHMM: null,
          });
          pushAIMessage(
            activityName
              ? `Sure! Before I save "${activityName}", did you mean ${h}:${mm} AM (${amVal}) or ${h}:${mm} PM (${pmVal})?`
              : `Happy to set that! Two quick details: 1) What activity/habit should I add? And 2) Is ${h}:${mm} morning (${h}:${mm} AM / ${amVal}) or night (${h}:${mm} PM / ${pmVal})?`,
            [
              { label: `${h}:${mm} AM (${amVal})`, kind: 'set_time', value: amVal, style: 'secondary' },
              { label: `${h}:${mm} PM (${pmVal})`, kind: 'set_time', value: pmVal, style: 'secondary' },
              { label: 'Cancel', kind: 'cancel', style: 'ghost' },
            ]
          );
          return;
        }

        // Unambiguous time (e.g. 22:00 or 10 PM)
        const isDailyCheckin = /\b(check[- ]?in|daily reminder)\b/.test(lower) && !activityName;
        if (isDailyCheckin) {
          setPendingAIFlow({ type: 'daily_reminder', name: 'Daily Check-In', timeHHMM: timeInfo.hhmm, hour12: timeInfo.hour12, minute: timeInfo.minute });
          pushAIMessage(
            `Confirm setting your default in-app daily check-in reminder to ${formatTime12(timeInfo.hhmm)}? (No Google Alerts redirect.)`,
            [
              { label: 'Confirm & Save', kind: 'confirm', style: 'primary' },
              { label: 'Cancel', kind: 'cancel', style: 'ghost' },
            ]
          );
          return;
        }

        if (!activityName) {
          setPendingAIFlow({ type: 'activity_reminder', name: null, timeHHMM: timeInfo.hhmm, hour12: timeInfo.hour12, minute: timeInfo.minute });
          pushAIMessage(
            `Got the time (${formatTime12(timeInfo.hhmm)})! What activity or habit would you like me to add for that time?`,
            [{ label: 'Cancel', kind: 'cancel', style: 'ghost' }]
          );
          return;
        }

        // Both unambiguous time AND activity name present -> confirm before saving default in-app reminder!
        setPendingAIFlow({ type: 'activity_reminder', name: activityName, timeHHMM: timeInfo.hhmm, hour12: timeInfo.hour12, minute: timeInfo.minute });
        pushAIMessage(
          `Ready to save "${activityName}" with a default in-app reminder at ${formatTime12(timeInfo.hhmm)}? (Saves straight to Neon DB — no Google Alerts redirect.)`,
          [
            { label: 'Confirm & Save', kind: 'confirm', style: 'primary' },
            { label: 'Change Time', kind: 'ask_ampm', style: 'secondary' },
            { label: 'Cancel', kind: 'cancel', style: 'ghost' },
          ]
        );
        return;
      }

      // Case 2: User asked to add an activity/habit without giving a time
      if (activityName && (lower.includes('add') || lower.includes('create') || lower.includes('new') || lower.includes('habit') || lower.includes('activity'))) {
        setPendingAIFlow({ type: 'activity_reminder', name: activityName, timeHHMM: null, hour12: null, minute: 0 });
        pushAIMessage(
          `Great! What time should I set the in-app reminder for "${activityName}"? (You can type a time like "8:00 AM", "10 PM", or "21:30".)`,
          [
            { label: '08:00 AM', kind: 'set_time', value: '08:00', style: 'secondary' },
            { label: '10:00 AM', kind: 'set_time', value: '10:00', style: 'secondary' },
            { label: '09:00 PM (21:00)', kind: 'set_time', value: '21:00', style: 'secondary' },
            { label: 'Cancel', kind: 'cancel', style: 'ghost' },
          ]
        );
        return;
      }

      setActiveTab('reminders');
      pushAIMessage('What activity and time would you like to set a reminder for? Example: "Set activity Drink water at 10 PM".');
      return;
    }

    if (lower.includes('complete all') || lower.includes('mark all')) {
      markAllForDate(todayISO());
      pushAIMessage(`Done! Marked all ${data.habits.length} habits complete for today.`);
    } else if (lower.includes('dark mode')) {
      setTheme('dark');
      pushAIMessage('Switched to dark mode.');
    } else if (lower.includes('light mode')) {
      setTheme('light');
      pushAIMessage('Switched to light mode.');
    } else if (lower.includes('achievement') || lower.includes('trophy')) {
      setActiveTab('achievements');
      pushAIMessage(`Showing your trophy shelf! You've earned ${completedChallenges.length} trophies.`);
    } else if (lower.includes('checklist')) {
      setActiveTab('checklist');
      pushAIMessage('Opening your daily checklist.');
    } else if (lower.includes('grid') || lower.includes('matrix')) {
      setActiveTab('matrix');
      pushAIMessage('Opening the consistency grid.');
    } else if (lower.includes('dashboard') || lower.includes('overview')) {
      setActiveTab('dashboard');
      pushAIMessage('Back on your dashboard overview.');
    } else if (lower.includes('data') || lower.includes('backup') || lower.includes('export')) {
      setActiveTab('habits');
      pushAIMessage('Opening Data & Sync settings.');
    } else if (lower.includes('male voice')) {
      setVoicePref((p) => ({ ...p, gender: 'male' }));
      pushAIMessage('Switched to male voice.');
    } else if (lower.includes('female voice')) {
      setVoicePref((p) => ({ ...p, gender: 'female' }));
      pushAIMessage('Switched to female voice.');
    } else if (isSync) {
      pullFromCloud(false);
      pushAIMessage('Syncing the latest data from Neon DB right now!');
    } else if (isLogout) {
      pushAIMessage('Signing you out securely.');
      setTimeout(() => handleLogout(), 400);
    } else if (isProgress) {
      const chAll = data.challenges || [];
      const chAvg = chAll.length
        ? Math.round(chAll.reduce((a, c) => a + Math.min(100, Math.round(((c.status === 'completed' ? Math.max(1, c.totalDays || 1) : (c.completedDates || []).length) / Math.max(1, c.totalDays || 1)) * 100)), 0) / chAll.length)
        : 0;
      const combined = chAll.length ? Math.round((todayPct + chAvg) / 2) : todayPct;
      pushAIMessage(`Habits today: ${todayDone}/${todayTotal} (${todayPct}%). Challenges: ${completedChallenges.length}/${chAll.length} trophies (${chAvg}% avg). Combined overall: ${combined}%. Range (${activeRangeLabel}) averages ${consistencyRange}%.`);
    } else {
      const matched = data.habits.find((h) => lower.includes(h.name.toLowerCase()));
      if (matched && /\b(done|mark|complete|check|finish|ho gaya|thai gayu)\b/.test(lower)) {
        toggleHabit(matched.id, todayISO());
        pushAIMessage(`Marked "${matched.name}" for today and synced to Neon DB!`);
      } else if (/\b(hi|hello|hey|namaste|kem cho|hola)\b/.test(lower)) {
        pushAIMessage(
          `Hey ${session?.user?.fullName?.split(' ')[0] || 'there'}! I understand English, Hindi, Hinglish, and Gujarati. Try saying "Set activity at 10" or tap a quick action below!`,
          [
            { label: 'Set activity at 10', kind: 'prompt', value: 'Set activity at 10', style: 'secondary' },
            { label: 'My progress', kind: 'prompt', value: 'What is my progress?', style: 'secondary' },
          ]
        );
      } else {
        pushAIMessage(
          'I can help manage your entire app! Try "Set activity at 10", "Remind me to drink water at 9 PM", "Create a 7 day reading challenge", "Delete habit Reading", or "What is my progress?"',
          [
            { label: 'Set activity at 10', kind: 'prompt', value: 'Set activity at 10', style: 'secondary' },
            { label: 'My progress', kind: 'prompt', value: 'What is my progress?', style: 'secondary' },
          ]
        );
      }
    }
  };

  useEffect(() => {
    processAIRef.current = processAICommand;
  });

  // Hands-free Wake Phrase Listener (default: "hey cadence")
  useEffect(() => {
    if (!voicePref.wakeEnabled) {
      try { wakeRecRef.current?.stop(); } catch { /* ignore */ }
      wakeRecRef.current = null;
      setWakeStatus('off');
      return;
    }
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setWakeStatus('error');
      showToast('Wake-word listening requires Chrome, Edge, or Safari.', 'warning');
      return;
    }

    let cancelled = false;
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';

    rec.onstart = () => {
      if (!cancelled) setWakeStatus('armed');
    };
    rec.onerror = () => {
      if (!cancelled) setWakeStatus('error');
    };
    rec.onend = () => {
      if (!cancelled && voicePref.wakeEnabled) {
        try {
          setTimeout(() => { if (!cancelled) rec.start(); }, 500);
        } catch { /* ignore */ }
      }
    };
    rec.onresult = (event) => {
      const idx = event.results.length - 1;
      const transcript = (event.results[idx]?.[0]?.transcript || '').trim();
      const lower = transcript.toLowerCase();
      const phrase = (voicePref.wakePhrase || 'hey cadence').trim().toLowerCase();
      if (!phrase || !lower.includes(phrase)) return;

      const afterPhrase = lower.slice(lower.indexOf(phrase) + phrase.length).replace(/^[,.\s]+/, '').trim();
      setAiOpen(true);

      if (afterPhrase.length > 2) {
        processAIRef.current?.(afterPhrase);
      } else {
        const greet = `Yes, I'm listening! What would you like me to do?`;
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages((prev) => [...prev, { id: 'a_wake_' + Date.now(), role: 'assistant', text: greet, time: nowTime }]);
        speakText(greet);
      }
    };

    try {
      rec.start();
      wakeRecRef.current = rec;
    } catch {
      setWakeStatus('error');
    }

    return () => {
      cancelled = true;
      try { rec.stop(); } catch { /* ignore */ }
      wakeRecRef.current = null;
    };
  }, [voicePref.wakeEnabled, voicePref.wakePhrase]);

  const saveWakePhrase = () => {
    const cleaned = wakeDraft.trim().toLowerCase() || 'hey cadence';
    setWakeDraft(cleaned);
    setVoicePref((p) => ({ ...p, wakePhrase: cleaned }));
    showToast(`Wake command updated to "${cleaned}"`, 'success');
  };

  const handleSendAI = (e) => {
    e?.preventDefault();
    if (!aiInput.trim()) return;
    processAICommand(aiInput);
    setAiInput('');
  };

  const toggleVoiceListen = () => {
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      showToast('Voice input requires Chrome, Edge, or Safari.', 'warning');
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    try { wakeRecRef.current?.stop(); } catch { /* ignore */ }
    stopSpeaking();
    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => {
        setIsListening(false);
        if (voicePref.wakeEnabled) {
          setTimeout(() => { try { wakeRecRef.current?.start(); } catch { /* ignore */ } }, 400);
        }
      };
      recognition.onerror = (ev) => {
        setIsListening(false);
        const msg = ev?.error === 'not-allowed'
          ? 'Microphone permission was blocked. Please allow mic access in your browser settings.'
          : ev?.error === 'no-speech'
          ? 'No speech detected. Tap the orb and speak clearly.'
          : 'Microphone unavailable right now. You can type your command below instead.';
        setMessages((prev) => [...prev, { id: 'a_err_' + Date.now(), role: 'assistant', text: msg, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
        showToast(msg, 'warning');
      };
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) processAICommand(transcript);
      };
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      showToast('Could not start microphone. Type your command below instead.', 'warning');
    }
  };

  // Derived Analytics driven by activeDates (Date / Month / Preset Picker)
  const today = todayISO();
  const todayDone = getDayDoneCount(today);
  const todayTotal = data.habits.length;
  const todayPct = getDayRate(today);
  const consistency30 = getAvgRate(30);
  const currentTier = getTier(consistency30);
  const nextTier = getNextTier(consistency30);
  const weeklyNow = getAvgRate(7, 0);
  const weeklyPrev = getAvgRate(7, 7);
  const weeklyDelta = weeklyNow - weeklyPrev;

  const consistencyRange = useMemo(() => {
    if (data.habits.length === 0 || activeDates.length === 0) return 0;
    const sum = activeDates.reduce((acc, iso) => acc + getDayRate(iso), 0);
    return Math.round(sum / activeDates.length);
  }, [data, activeDates]);

  const totalCheckInsRange = useMemo(() => {
    return activeDates.reduce((acc, iso) => acc + getDayDoneCount(iso), 0);
  }, [data, activeDates]);

  const trendData = useMemo(() => {
    return activeDates.map((iso) => ({ iso, label: formatShort(iso), rate: getDayRate(iso) }));
  }, [data, activeDates]);

  const categoryData = useMemo(() => {
    const counts = {};
    CATEGORIES.forEach((c) => (counts[c] = 0));
    activeDates.forEach((iso) => {
      data.habits.forEach((h) => {
        if (isCompleted(h.id, iso)) counts[h.category] = (counts[h.category] || 0) + 1;
      });
    });
    return CATEGORIES.map((name) => ({ name, value: counts[name], color: CATEGORY_COLORS[name] }));
  }, [data, activeDates]);

  const activeChallenges = useMemo(() => (data.challenges || []).filter((c) => c.status !== 'completed'), [data.challenges]);
  const completedChallenges = useMemo(() => (data.challenges || []).filter((c) => c.status === 'completed'), [data.challenges]);
  const totalChallengesCount = (data.challenges || []).length;
  const challengeAvgPct = useMemo(() => {
    const all = data.challenges || [];
    if (all.length === 0) return 0;
    const sum = all.reduce((acc, c) => {
      const done = c.status === 'completed' ? Math.max(1, c.totalDays || 1) : (c.completedDates || []).length;
      const pct = Math.min(100, Math.round((done / Math.max(1, c.totalDays || 1)) * 100));
      return acc + pct;
    }, 0);
    return Math.round(sum / all.length);
  }, [data.challenges]);
  const combinedProgressPct = useMemo(() => {
    if (totalChallengesCount === 0 && todayTotal === 0) return 0;
    if (totalChallengesCount === 0) return todayPct;
    if (todayTotal === 0) return challengeAvgPct;
    return Math.round((todayPct + challengeAvgPct) / 2);
  }, [todayPct, challengeAvgPct, totalChallengesCount, todayTotal]);

  const { topStreak, topStreakHabit, bestEver } = useMemo(() => {
    let ts = 0;
    let th = '—';
    let be = 0;
    data.habits.forEach((h) => {
      const s = getHabitStreak(h.id);
      const b = getHabitBestStreak(h.id);
      if (s > ts) {
        ts = s;
        th = h.name;
      }
      if (b > be) be = b;
    });
    return { topStreak: ts, topStreakHabit: th, bestEver: be };
  }, [data]);

  const heatmapDays = useMemo(() => {
    const list = [];
    for (let i = 83; i >= 0; i--) {
      const iso = addDays(today, -i);
      list.push({ iso, rate: getDayRate(iso), done: getDayDoneCount(iso), total: data.habits.length });
    }
    return list;
  }, [data, today]);

  const filteredChecklistHabits = useMemo(() => {
    return data.habits.filter((h) => {
      const done = isCompleted(h.id, selectedDate);
      if (statusFilter === 'pending' && done) return false;
      if (statusFilter === 'completed' && !done) return false;
      if (categoryFilter !== 'all' && h.category !== categoryFilter) return false;
      if (timeFilter !== 'all' && h.time !== timeFilter) return false;
      return true;
    });
  }, [data, selectedDate, statusFilter, categoryFilter, timeFilter]);

  const tierProgressPct = useMemo(() => {
    if (!nextTier) return 100;
    const span = nextTier.min - currentTier.min;
    if (span <= 0) return 100;
    return Math.min(100, Math.max(0, Math.round(((consistency30 - currentTier.min) / span) * 100)));
  }, [consistency30, currentTier, nextTier]);

  const navItems = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'checklist', label: 'Checklist', icon: CheckSquare },
    { id: 'challenges', label: 'Challenges', icon: Flag },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'achievements', label: 'Trophies', icon: Trophy },
    { id: 'matrix', label: 'Grid', icon: Grid3X3 },
    { id: 'habits', label: 'Data & Sync', icon: Settings2 },
  ];

  const getTierBadgeClass = (tier) => (isDark ? tier.darkBg : tier.lightBg);

  const matrixDates = useMemo(() => {
    const list = [];
    for (let i = matrixDays - 1; i >= 0; i--) list.push(addDays(today, -i));
    return list;
  }, [matrixDays, today]);

  const stripDates = useMemo(() => {
    const list = [];
    for (let i = -3; i <= 3; i++) list.push(addDays(selectedDate, i));
    return list;
  }, [selectedDate]);

  const last7Dates = useMemo(() => {
    const arr = [];
    for (let i = 6; i >= 0; i--) arr.push(addDays(today, -i));
    return arr;
  }, [today]);

  const heroMessage =
    todayPct === 100
      ? 'Perfect day locked in. Incredible discipline!'
      : todayPct >= 70
      ? 'Strong momentum — finish the last few!'
      : todayPct >= 40
      ? 'Halfway there. Keep your streak alive.'
      : 'Start with one small win right now.';

  if (authChecking) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 ${ui.shell}`}>
        <div className={`rounded-3xl border px-8 py-6 flex items-center gap-3 shadow-xl ${ui.card}`}>
          <div className="w-5 h-5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          <span className="text-sm font-bold">Connecting to Neon database...</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className={`min-h-screen relative flex items-center justify-center p-4 overflow-hidden transition-colors duration-300 ${ui.shell}`}>
        {/* Ambient Aura */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div className={`absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full blur-[120px] ${isDark ? 'bg-indigo-600/25' : 'bg-indigo-300/40'}`} />
          <div className={`absolute bottom-0 -right-32 w-[480px] h-[480px] rounded-full blur-[120px] ${isDark ? 'bg-fuchsia-600/20' : 'bg-violet-300/35'}`} />
        </div>

        <div className={`relative z-10 w-full max-w-md rounded-[32px] border p-7 sm:p-8 shadow-2xl space-y-6 ${ui.card}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/35">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
                  Cadence
                </h1>
                <p className={`text-[11px] font-medium ${ui.textMuted}`}>Habit & Challenge AI</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className={`w-9 h-9 rounded-full border flex items-center justify-center ${ui.cardSoft}`}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              {authMode === 'register'
                ? 'Create your profile'
                : authMode === 'forgot'
                ? 'Reset your password'
                : 'Welcome back'}
            </h2>
            <p className={`text-xs mt-1 leading-relaxed ${ui.textMuted}`}>
              {authMode === 'register'
                ? 'One unique email per account. All habits, challenges, and logs save strictly in Neon DB.'
                : authMode === 'forgot'
                ? 'Recover your account securely with a one-time 6-digit code stored in Neon DB.'
                : 'Sign in to access your synced habits, challenges, and progress across mobile & PC.'}
            </p>
          </div>

          {authMode !== 'forgot' && (
            <div className={`grid grid-cols-2 p-1 rounded-2xl border ${ui.cardSoft}`}>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); setAuthNotice(''); }}
                className={`py-2 rounded-xl text-xs font-bold transition-all ${authMode === 'login' ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md' : ui.textMuted}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthError(''); setAuthNotice(''); }}
                className={`py-2 rounded-xl text-xs font-bold transition-all ${authMode === 'register' ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md' : ui.textMuted}`}
              >
                Register Profile
              </button>
            </div>
          )}

          {authMode !== 'forgot' ? (
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'register' && (
                <div>
                  <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>Full Name</label>
                  <div className="relative">
                    <User className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${ui.textMuted}`} />
                    <input
                      type="text"
                      required
                      value={authForm.fullName}
                      onChange={(e) => setAuthForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="e.g., Rahul Patel"
                      className={`w-full h-11 pl-10 pr-4 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>Email Address (Unique ID)</label>
                <div className="relative">
                  <Mail className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${ui.textMuted}`} />
                  <input
                    type="email"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    className={`w-full h-11 pl-10 pr-4 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={`text-[11px] font-bold ${ui.textMuted}`}>Password</label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('forgot'); setForgotStep(1); setResetCodeDisplay(''); setAuthError(''); setAuthNotice(''); }}
                      className="text-[11px] font-bold text-indigo-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${ui.textMuted}`} />
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={authForm.password}
                    onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Minimum 6 characters"
                    className={`w-full h-11 pl-10 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((v) => !v)}
                    aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authNotice && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-400">
                  {authNotice}
                </div>
              )}

              {authError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-400">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white text-sm font-bold shadow-lg shadow-indigo-500/30 active:scale-[0.99] transition-all disabled:opacity-60"
              >
                {authBusy ? 'Connecting to Neon DB...' : authMode === 'register' ? 'Create Profile & Start Tracking' : 'Sign In to Cadence'}
              </button>
            </form>
          ) : forgotStep === 1 ? (
            <form onSubmit={handleForgotRequest} className="space-y-3.5">
              <div>
                <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>Registered Email Address</label>
                <div className="relative">
                  <Mail className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${ui.textMuted}`} />
                  <input
                    type="email"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    className={`w-full h-11 pl-10 pr-4 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                </div>
              </div>
              {authError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-400">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg disabled:opacity-60"
              >
                {authBusy ? 'Generating Code...' : 'Get One-Time Reset Code'}
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); setAuthNotice(''); }}
                className={`w-full text-xs font-bold py-2 ${ui.textMuted} hover:underline`}
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              {resetCodeDisplay && (
                <div className="rounded-2xl bg-indigo-500/15 border border-indigo-400/40 px-4 py-3 text-center">
                  <p className="text-[11px] font-semibold text-indigo-300">Your One-Time Reset Code (valid 15 min)</p>
                  <p className="text-2xl font-extrabold tracking-[0.28em] text-indigo-400 mt-1">{resetCodeDisplay}</p>
                  <p className={`text-[10px] mt-1 ${ui.textMuted}`}>No email server is configured, so your code is shown here.</p>
                </div>
              )}
              <div>
                <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>6-Digit Reset Code</label>
                <input
                  type="text"
                  required
                  value={resetForm.code}
                  onChange={(e) => setResetForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Enter 6-digit code"
                  className={`w-full h-11 px-4 rounded-xl border text-sm font-mono tracking-widest focus:outline-none ${ui.input}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>New Password</label>
                <div className="relative">
                  <input
                    type={showResetNewPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={resetForm.newPassword}
                    onChange={(e) => setResetForm((f) => ({ ...f, newPassword: e.target.value }))}
                    placeholder="Minimum 6 characters"
                    className={`w-full h-11 pl-4 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetNewPwd((v) => !v)}
                    aria-label={showResetNewPwd ? 'Hide password' : 'Show password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showResetNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1.5 ${ui.textMuted}`}>Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showResetConfirmPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={resetForm.confirmPassword}
                    onChange={(e) => setResetForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    placeholder="Re-enter new password"
                    className={`w-full h-11 pl-4 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetConfirmPwd((v) => !v)}
                    aria-label={showResetConfirmPwd ? 'Hide password' : 'Show password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showResetConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {authNotice && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-400">
                  {authNotice}
                </div>
              )}
              {authError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-400">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-bold shadow-lg disabled:opacity-60"
              >
                {authBusy ? 'Resetting...' : 'Reset Password & Sign In'}
              </button>
              <button
                type="button"
                onClick={() => { setForgotStep(1); setAuthMode('login'); setAuthError(''); setAuthNotice(''); }}
                className={`w-full text-xs font-bold py-2 ${ui.textMuted} hover:underline`}
              >
                Cancel & Back to Sign In
              </button>
            </form>
          )}

          <p className={`text-[11px] text-center leading-relaxed ${ui.textMuted}`}>
            <strong>Neon PostgreSQL Only</strong> — Zero browser localStorage. Works live across phone & PC.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${ui.shell}`}>
      {/* Ambient Radial Aura Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className={`absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full blur-[120px] ${isDark ? 'bg-indigo-600/20' : 'bg-indigo-300/35'}`} />
        <div className={`absolute top-12 -right-32 w-[460px] h-[460px] rounded-full blur-[120px] ${isDark ? 'bg-fuchsia-600/15' : 'bg-violet-300/30'}`} />
        <div className={`absolute bottom-0 left-1/3 w-[520px] h-[420px] rounded-full blur-[130px] ${isDark ? 'bg-emerald-600/12' : 'bg-emerald-200/35'}`} />
      </div>

      <div className="relative z-10 flex min-h-screen">
        {/* Desktop Glass Sidebar */}
        <aside className={`hidden lg:flex flex-col w-[264px] shrink-0 border-r sticky top-0 h-screen p-5 ${ui.sidebar}`}>
          <div className="flex items-center gap-3 px-2 mb-7">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center text-white shadow-[0_10px_25px_-6px_rgba(99,102,241,0.55)] shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight leading-none bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
                Cadence
              </h1>
              <p className={`text-[11px] font-medium mt-1 ${ui.textMuted}`}>Habit & Challenge AI</p>
            </div>
          </div>

          <nav className="space-y-1 flex-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 text-white shadow-[0_8px_22px_-6px_rgba(99,102,241,0.55)]'
                      : `${ui.textMuted} ${isDark ? 'hover:bg-white/[0.05] hover:text-white' : 'hover:bg-slate-100 hover:text-slate-900'}`
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.id === 'challenges' && activeChallenges.length > 0 && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-white/25 text-white' : 'bg-indigo-500/20 text-indigo-400'}`}>
                      {activeChallenges.length}
                    </span>
                  )}
                  {item.id === 'achievements' && completedChallenges.length > 0 && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-white/25 text-white' : 'bg-emerald-500/20 text-emerald-400'}`}>
                      {completedChallenges.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setAiOpen(true)}
            className="mb-3 w-full rounded-2xl p-3 bg-gradient-to-r from-violet-600/20 via-indigo-600/20 to-fuchsia-600/20 border border-indigo-400/30 hover:border-indigo-400/60 flex items-center gap-3 text-left transition-all"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 flex items-center justify-center text-white shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold">AI Voice Studio</p>
              <p className={`text-[10px] truncate ${ui.textMuted}`}>
                {voicePref.wakeEnabled ? `Listening: "${voicePref.wakePhrase}"` : `Say "${voicePref.wakePhrase}"`}
              </p>
            </div>
            {voicePref.wakeEnabled && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />}
          </button>

          <div className={`rounded-2xl border p-3 space-y-2 ${ui.cardSoft}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center text-xs font-extrabold shrink-0">
                {(session?.user?.fullName || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">{session?.user?.fullName || 'User'}</p>
                <p className={`text-[10px] truncate ${ui.textMuted}`}>{session?.user?.email}</p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-white/5">
              <button
                type="button"
                onClick={() => pullFromCloud(false)}
                title="Sync latest changes from Neon database"
                className={`text-[10px] font-semibold flex items-center gap-1 hover:underline ${
                  syncStatus === 'error' ? 'text-rose-400' : syncStatus === 'syncing' ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                <Cloud className="w-3 h-3" />
                {syncStatus === 'synced' ? 'Neon DB Live' : syncStatus === 'syncing' ? 'Syncing...' : 'DB Offline'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setChangePwdError(''); setChangePwdSuccess(''); setChangePwdOpen(true); }}
                  title="Change password"
                  className={`text-[10px] font-bold flex items-center gap-1 ${ui.textMuted} hover:text-indigo-400`}
                >
                  <KeyRound className="w-3 h-3" /> Password
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`text-[10px] font-bold flex items-center gap-1 ${ui.textMuted} hover:text-rose-400`}
                >
                  <LogOut className="w-3 h-3" /> Out
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className={`sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 border-b backdrop-blur-2xl ${isDark ? 'bg-[#070910]/70 border-white/[0.06]' : 'bg-[#f6f7fb]/75 border-slate-200/70'}`}>
            <div className="flex items-center gap-2.5 lg:hidden min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-md shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <span className="font-extrabold tracking-tight text-base truncate">Cadence</span>
            </div>

            <div className="hidden lg:flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-indigo-400" />
              <span className={`text-sm font-medium ${ui.textMuted}`}>{formatReadable(today)}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className={`h-9 px-3 rounded-full border flex items-center gap-1.5 text-xs font-bold ${ui.card} text-indigo-400`}
              >
                <Bot className="w-4 h-4" />
                <span className="hidden sm:inline">AI Coach</span>
              </button>

              <button
                type="button"
                onClick={() => pullFromCloud(false)}
                aria-label="Sync with Neon DB"
                title="Tap to refresh from Neon DB"
                className={`lg:hidden h-9 px-2.5 rounded-full border flex items-center gap-1 text-[10px] font-bold ${ui.card} ${
                  syncStatus === 'error' ? 'text-rose-400' : syncStatus === 'syncing' ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                <Cloud className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{syncStatus === 'synced' ? 'Synced' : syncStatus === 'syncing' ? '...' : 'Retry'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                aria-label="Toggle theme"
                className={`w-9 h-9 rounded-full border flex items-center justify-center ${ui.card} ${isDark ? 'text-amber-300' : 'text-indigo-600'}`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => { setChangePwdError(''); setChangePwdSuccess(''); setChangePwdOpen(true); }}
                aria-label="Change password"
                title="Change password"
                className={`lg:hidden w-9 h-9 rounded-full border flex items-center justify-center text-indigo-400 ${ui.card}`}
              >
                <KeyRound className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title={`Sign out (${session?.user?.email || ''})`}
                className={`lg:hidden w-9 h-9 rounded-full border flex items-center justify-center text-rose-400 ${ui.card}`}
              >
                <LogOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => (activeTab === 'challenges' ? setChallengeModalOpen(true) : openAddModal())}
                className="h-9 px-3.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-lg active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">{activeTab === 'challenges' ? 'New Challenge' : 'New Habit'}</span>
              </button>
            </div>
          </header>

          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-12 space-y-6">
            {/* ==================== DASHBOARD ==================== */}
            {activeTab === 'dashboard' && (
              <>
                {/* Dashboard Range / Month Picker & Default View Bar */}
                <div className={`rounded-3xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${ui.card}`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Sliders className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="text-xs font-extrabold mr-1">View Range:</span>
                    {[7, 14, 30].map((d) => (
                      <button
                        key={d}
                        onClick={() => { setRangeMode('preset'); setPresetDays(d); }}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                          rangeMode === 'preset' && presetDays === d
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : `${ui.cardSoft} ${ui.textMuted} border`
                        }`}
                      >
                        {d}D
                      </button>
                    ))}
                    <button
                      onClick={() => setRangeMode('month')}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                        rangeMode === 'month' ? 'bg-indigo-600 text-white' : `${ui.cardSoft} ${ui.textMuted} border`
                      }`}
                    >
                      Month
                    </button>
                    <button
                      onClick={() => setRangeMode('custom')}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                        rangeMode === 'custom' ? 'bg-indigo-600 text-white' : `${ui.cardSoft} ${ui.textMuted} border`
                      }`}
                    >
                      Custom Range
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {rangeMode === 'month' && (
                      <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                        className={`h-8 px-3 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`}
                      />
                    )}
                    {rangeMode === 'custom' && (
                      <>
                        <input
                          type="date"
                          value={customStart}
                          onChange={(e) => e.target.value && setCustomStart(e.target.value)}
                          className={`h-8 px-2.5 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`}
                        />
                        <span className={`text-xs ${ui.textMuted}`}>to</span>
                        <input
                          type="date"
                          value={customEnd}
                          onChange={(e) => e.target.value && setCustomEnd(e.target.value)}
                          className={`h-8 px-2.5 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`}
                        />
                      </>
                    )}
                    <button
                      onClick={saveCurrentAsDefault}
                      className="h-8 px-3 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-colors"
                      title="Save this range as your default dashboard view"
                    >
                      Set Default
                    </button>
                    <button
                      onClick={resetToDefaultView}
                      className={`h-8 px-3 rounded-full text-[11px] font-bold border ${ui.cardSoft} ${ui.textMuted}`}
                      title="Jump back to your saved default view"
                    >
                      Default View
                    </button>
                  </div>
                </div>

                {/* Hero Ring + 2x2 KPIs */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <div className={`xl:col-span-5 rounded-3xl border p-6 flex flex-col sm:flex-row items-center gap-6 relative overflow-hidden ${ui.card}`}>
                    <div className={`pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full blur-3xl ${isDark ? 'bg-indigo-500/20' : 'bg-indigo-300/35'}`} />
                    <ProgressRing percent={todayPct} size={146} stroke={12} isDark={isDark} />
                    <div className="text-center sm:text-left relative z-10 min-w-0">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border mb-2.5 ${getTierBadgeClass(currentTier)}`}>
                        {currentTier.emoji} {currentTier.name} Tier
                      </span>
                      <h2 className="text-2xl font-extrabold tracking-tight leading-tight">
                        {todayDone} of {todayTotal} done
                      </h2>
                      <p className={`text-xs sm:text-sm mt-1.5 leading-relaxed ${ui.textMuted}`}>{heroMessage}</p>
                      <div className="mt-4 flex flex-wrap justify-center sm:justify-start gap-3">
                        <button onClick={() => setActiveTab('checklist')} className="text-xs font-bold text-indigo-400 hover:underline flex items-center gap-1">
                          Checklist <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setActiveTab('reminders')} className="text-xs font-bold text-amber-400 hover:underline flex items-center gap-1">
                          Reminders <Bell className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="xl:col-span-7 grid grid-cols-2 gap-4">
                    <div className={`rounded-3xl border p-5 flex flex-col justify-between ${ui.card}`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Consistency</span>
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center"><Target className="w-4 h-4" /></div>
                      </div>
                      <div className="mt-3">
                        <span className="text-3xl font-extrabold">{consistencyRange}%</span>
                        <p className={`text-[11px] mt-1 truncate ${ui.textMuted}`}>{activeRangeLabel}</p>
                      </div>
                    </div>

                    <div className={`rounded-3xl border p-5 flex flex-col justify-between ${ui.card}`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Best Streak</span>
                        <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center"><Flame className="w-4 h-4" /></div>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-extrabold">{topStreak}d</span>
                          <span className="text-[11px] font-bold text-amber-400">Best {bestEver}d</span>
                        </div>
                        <p className={`text-[11px] mt-1 truncate ${ui.textMuted}`}>{topStreakHabit}</p>
                      </div>
                    </div>

                    <div className={`rounded-3xl border p-5 flex flex-col justify-between ${ui.card}`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Momentum</span>
                        <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center"><TrendingUp className="w-4 h-4" /></div>
                      </div>
                      <div className="mt-3 flex items-baseline gap-2 flex-wrap">
                        <span className="text-3xl font-extrabold">{weeklyNow}%</span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${weeklyDelta > 0 ? 'bg-emerald-500/15 text-emerald-400' : weeklyDelta < 0 ? 'bg-rose-500/15 text-rose-400' : 'bg-slate-500/15 text-slate-400'}`}>
                          {weeklyDelta >= 0 ? '+' : ''}{weeklyDelta}%
                        </span>
                      </div>
                    </div>

                    <div className={`rounded-3xl border p-5 flex flex-col justify-between ${ui.card}`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Check-Ins</span>
                        <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center"><Zap className="w-4 h-4" /></div>
                      </div>
                      <div className="mt-3">
                        <span className="text-3xl font-extrabold">{totalCheckInsRange}</span>
                        <p className={`text-[11px] mt-1 truncate ${ui.textMuted}`}>{activeDates.length} day window</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* DB Connection Warning Banner */}
                {syncStatus === 'error' && (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-rose-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{syncErrorMsg || 'Could not reach Neon database. Changes cannot sync until reconnected.'}</span>
                    </div>
                    <button onClick={() => pullFromCloud(false)} className="px-3 py-1 rounded-full bg-rose-500 text-white text-xs font-bold shrink-0">
                      Retry
                    </button>
                  </div>
                )}

                {/* Habits, Challenges & Combined Progress Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className={`rounded-3xl border p-5 flex flex-col justify-between gap-3 ${ui.card}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Habits Progress</p>
                        <p className="text-2xl font-extrabold mt-1">{todayPct}%</p>
                      </div>
                      <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                        <CheckSquare className="w-5 h-5" />
                      </div>
                    </div>
                    <div>
                      <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                        <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500" style={{ width: `${todayPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px]">
                        <span className={ui.textMuted}>{todayDone} / {todayTotal} done today</span>
                        <button onClick={() => setActiveTab('checklist')} className="font-bold text-emerald-400 hover:underline">Open</button>
                      </div>
                    </div>
                  </div>

                  <div className={`rounded-3xl border p-5 flex flex-col justify-between gap-3 ${ui.card}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Challenges Progress</p>
                        <p className="text-2xl font-extrabold mt-1">{challengeAvgPct}%</p>
                      </div>
                      <div className="w-10 h-10 rounded-2xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
                        <Flag className="w-5 h-5" />
                      </div>
                    </div>
                    <div>
                      <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all duration-500" style={{ width: `${challengeAvgPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px]">
                        <span className={ui.textMuted}>{completedChallenges.length} / {totalChallengesCount} trophies ({activeChallenges.length} active)</span>
                        <button onClick={() => setActiveTab('challenges')} className="font-bold text-violet-400 hover:underline">Open</button>
                      </div>
                    </div>
                  </div>

                  <div className={`rounded-3xl border p-5 flex flex-col justify-between gap-3 sm:col-span-2 lg:col-span-1 ${ui.card}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${ui.textMuted}`}>Combined Overall</p>
                        <p className="text-2xl font-extrabold mt-1">{combinedProgressPct}%</p>
                      </div>
                      <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                        <Trophy className="w-5 h-5" />
                      </div>
                    </div>
                    <div>
                      <div className={`h-2.5 rounded-full overflow-hidden flex ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                        <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${Math.round(todayPct / 2)}%` }} title={`Habits: ${todayPct}%`} />
                        <div className="h-full bg-violet-500 transition-all duration-500" style={{ width: `${Math.round(challengeAvgPct / 2)}%` }} title={`Challenges: ${challengeAvgPct}%`} />
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px]">
                        <span className={ui.textMuted}>Habits + Challenges score</span>
                        <button onClick={() => setActiveTab('achievements')} className="font-bold text-indigo-400 hover:underline">Trophies</button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className={`lg:col-span-2 rounded-3xl border p-5 sm:p-6 ${ui.card}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                      <div>
                        <h3 className="text-base font-extrabold tracking-tight">Completion Rhythm</h3>
                        <p className={`text-xs ${ui.textMuted}`}>{activeRangeLabel}</p>
                      </div>
                      <span className={`text-xs font-bold px-3 py-1 rounded-full border ${ui.cardSoft}`}>Avg: {consistencyRange}%</span>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="auraGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.42} />
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke={ui.chartGrid} vertical={false} />
                          <XAxis dataKey="label" tick={{ fill: ui.chartText, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                          <YAxis domain={[0, 100]} tick={{ fill: ui.chartText, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                          <Tooltip contentStyle={{ backgroundColor: ui.tooltipBg, borderColor: ui.tooltipBorder, borderRadius: 14, fontSize: 12 }} formatter={(val) => [`${val}%`, 'Completed']} />
                          <Area type="monotone" dataKey="rate" stroke="#8b5cf6" strokeWidth={3} fill="url(#auraGrad)" activeDot={{ r: 5, fill: '#a855f7', strokeWidth: 0 }} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className={`rounded-3xl border p-5 sm:p-6 ${ui.card}`}>
                    <div className="mb-5">
                      <h3 className="text-base font-extrabold tracking-tight">Focus Balance</h3>
                      <p className={`text-xs ${ui.textMuted}`}>By category ({activeRangeLabel})</p>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={ui.chartGrid} horizontal={false} />
                          <XAxis type="number" hide />
                          <YAxis type="category" dataKey="name" width={82} tick={{ fill: ui.chartText, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: ui.tooltipBg, borderColor: ui.tooltipBorder, borderRadius: 14, fontSize: 12 }} />
                          <Bar dataKey="value" radius={[0, 10, 10, 0]} barSize={22}>
                            {categoryData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Today's Rituals + Consistency Tiers */}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                  <div className={`lg:col-span-3 rounded-3xl border p-5 sm:p-6 ${ui.card}`}>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-base font-extrabold tracking-tight">Today's Rituals</h3>
                        <p className={`text-xs ${ui.textMuted}`}>Tap to check off · bars show last 7 days</p>
                      </div>
                      <button onClick={() => setActiveTab('checklist')} className="text-xs font-bold text-indigo-400 hover:underline flex items-center gap-1">
                        See all <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-2.5">
                      {data.habits.length === 0 ? (
                        <div className={`p-8 text-center rounded-2xl border border-dashed ${ui.border} ${ui.textMuted} text-xs`}>No habits yet. Click <strong>New Habit</strong> to begin!</div>
                      ) : (
                        data.habits.map((h) => {
                          const done = isCompleted(h.id, today);
                          const streak = getHabitStreak(h.id);
                          const rate = getHabitRate(h.id, 30);
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => toggleHabit(h.id, today)}
                              className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${done ? (isDark ? 'bg-emerald-500/[0.08] border-emerald-400/25' : 'bg-emerald-50/75 border-emerald-200/80') : `${ui.cardSoft} hover:border-indigo-400/40`}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 ${done ? 'bg-gradient-to-br from-emerald-400 to-teal-500 border-transparent text-white' : isDark ? 'border-white/20' : 'border-slate-300 bg-white'}`}>
                                  {done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0" style={{ backgroundColor: `${h.color}22` }}>{h.icon}</div>
                                <div className="min-w-0">
                                  <p className={`text-sm font-bold truncate ${done ? `line-through ${ui.textMuted}` : ''}`}>{h.name}</p>
                                  <p className={`text-[11px] ${ui.textMuted}`}>{h.category} · {rate}% · ⏰ {h.reminderTime || '08:00'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <div className="hidden sm:flex items-center gap-1">
                                  {last7Dates.map((iso) => (
                                    <span key={iso} className={`w-1.5 h-4 rounded-full ${isCompleted(h.id, iso) ? 'bg-emerald-400' : isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
                                  ))}
                                </div>
                                <span className={`text-xs font-extrabold min-w-[36px] text-right ${streak > 0 ? 'text-amber-400' : ui.textMuted}`}>🔥 {streak}</span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className={`lg:col-span-2 rounded-3xl border p-5 sm:p-6 space-y-4 ${ui.card}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-base font-extrabold tracking-tight">Consistency Levels</h3>
                        <p className={`text-xs ${ui.textMuted}`}>30-day rolling mastery tiers</p>
                      </div>
                      <Award className="w-5 h-5 text-violet-400" />
                    </div>
                    <div className={`rounded-2xl p-4 border ${isDark ? 'bg-gradient-to-br from-indigo-600/20 via-violet-600/15 to-fuchsia-600/15 border-white/10' : 'bg-gradient-to-br from-indigo-50 via-violet-50 to-fuchsia-50/60 border-indigo-200/70'}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{currentTier.emoji}</span>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">Current Tier</p>
                            <p className="text-lg font-extrabold">{currentTier.name}</p>
                          </div>
                        </div>
                        <span className="text-2xl font-extrabold text-indigo-400">{consistency30}%</span>
                      </div>
                      <div className={`mt-3 h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-white'}`}>
                        <div className={`h-full rounded-full bg-gradient-to-r ${currentTier.gradient}`} style={{ width: `${tierProgressPct}%` }} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      {CONSISTENCY_TIERS.map((tier) => {
                        const count = data.habits.filter((h) => getTier(getHabitRate(h.id, 30)).name === tier.name).length;
                        const active = tier.name === currentTier.name;
                        return (
                          <div key={tier.name} className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${active ? (isDark ? 'border-indigo-400/40 bg-indigo-500/10' : 'border-indigo-300 bg-indigo-50/70') : ui.cardSoft}`}>
                            <div className="flex items-center gap-2.5">
                              <span>{tier.emoji}</span>
                              <span className="text-xs font-bold">{tier.name}</span>
                              <span className={`text-[10px] ${ui.textMuted}`}>{tier.min}–{tier.max}%</span>
                            </div>
                            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${getTierBadgeClass(tier)}`}>{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Heatmap */}
                <div className={`rounded-3xl border p-5 sm:p-6 ${ui.card}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-base font-extrabold tracking-tight">12-Week Consistency Heatmap</h3>
                      <p className={`text-xs ${ui.textMuted}`}>Tap any square to open that day's checklist</p>
                    </div>
                    <div className={`flex items-center gap-1.5 text-[11px] font-medium ${ui.textMuted}`}>
                      <span>Less</span>
                      <span className={`w-3 h-3 rounded-sm ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/80'}`} />
                      <span className={`w-3 h-3 rounded-sm ${isDark ? 'bg-indigo-900' : 'bg-indigo-200'}`} />
                      <span className={`w-3 h-3 rounded-sm ${isDark ? 'bg-indigo-600' : 'bg-indigo-400'}`} />
                      <span className="w-3 h-3 rounded-sm bg-violet-500" />
                      <span className="w-3 h-3 rounded-sm bg-emerald-400" />
                      <span>More</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto pb-1">
                    <div className="inline-grid grid-rows-7 grid-flow-col gap-1.5 min-w-max">
                      {heatmapDays.map((cell) => {
                        let cls = isDark ? 'bg-white/[0.06]' : 'bg-slate-200/75';
                        if (cell.rate === 100 && cell.total > 0) cls = 'bg-emerald-400';
                        else if (cell.rate >= 70) cls = 'bg-violet-500';
                        else if (cell.rate >= 40) cls = isDark ? 'bg-indigo-600' : 'bg-indigo-400';
                        else if (cell.rate > 0) cls = isDark ? 'bg-indigo-900' : 'bg-indigo-200';
                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            onClick={() => { setSelectedDate(cell.iso); setActiveTab('checklist'); }}
                            title={`${formatReadable(cell.iso)}: ${cell.done}/${cell.total} (${cell.rate}%)`}
                            className={`w-4 h-4 sm:w-5 sm:h-5 rounded-[5px] transition-transform hover:scale-125 ${cls}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ==================== REMINDERS & PHONE ALERTS ==================== */}
            {activeTab === 'reminders' && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Never Forget a Habit</p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">Reminders & Phone Alerts</h2>
                </div>

                {/* Permission & Daily Check-In Card */}
                <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${ui.card}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-extrabold flex items-center gap-2">
                        <BellRing className="w-5 h-5 text-amber-400" />
                        Browser & Phone Notification Center
                      </h3>
                      <p className={`text-xs mt-1 leading-relaxed ${ui.textMuted}`}>
                        All reminders are saved as <strong>default in-app alerts directly in Neon DB</strong> — no Google Calendar or Google Alerts redirect needed. Enable browser notifications below for live pop-up alerts across devices.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        onClick={requestNotificationPermission}
                        className="h-9 px-4 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-md"
                      >
                        {notifPerm === 'granted' ? 'Alerts Enabled ✓' : 'Enable Browser Alerts'}
                      </button>
                      <button
                        onClick={() => triggerNotification('Cadence Test Alert', 'Your habit reminders are working properly!')}
                        className={`h-9 px-3.5 rounded-full border text-xs font-bold ${ui.cardSoft}`}
                      >
                        Test Alert
                      </button>
                    </div>
                  </div>

                  <div className={`pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ui.border}`}>
                    <div>
                      <p className="text-sm font-bold">Daily App Check-In Reminder</p>
                      <p className={`text-xs ${ui.textMuted}`}>Reminds you once per day if any habits are still unchecked</p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="time"
                        value={data.reminderSettings?.dailyCheckInTime || '20:00'}
                        onChange={(e) => setData((prev) => ({
                          ...prev,
                          reminderSettings: { ...(prev.reminderSettings || {}), dailyCheckInTime: e.target.value },
                        }))}
                        className={`h-9 px-3 rounded-full border text-xs font-bold focus:outline-none ${ui.input}`}
                      />
                      <a
                        href={buildGoogleCalendarUrl({
                          title: 'Daily Habit Check-In',
                          timeHHMM: data.reminderSettings?.dailyCheckInTime || '20:00',
                          details: 'Open Cadence to check off today’s habits and challenges.',
                          repeatDays: 60,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-400/30 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-500/25"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" /> Google Calendar
                      </a>
                      <button
                        onClick={() => downloadICSReminder({
                          title: 'Daily Habit Check-In',
                          timeHHMM: data.reminderSettings?.dailyCheckInTime || '20:00',
                          details: 'Open Cadence to update today’s habits.',
                          repeatDays: 60,
                        })}
                        className={`h-9 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 ${ui.cardSoft}`}
                      >
                        <Download className="w-3.5 h-3.5" /> .ics
                      </button>
                    </div>
                  </div>
                </div>

                {/* Challenge Reminders */}
                <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${ui.card}`}>
                  <h3 className="text-base font-extrabold flex items-center gap-2">
                    <Flag className="w-4 h-4 text-indigo-400" />
                    Challenge Reminders ({activeChallenges.length})
                  </h3>
                  {activeChallenges.length === 0 ? (
                    <p className={`text-xs ${ui.textMuted}`}>No active challenges.</p>
                  ) : (
                    activeChallenges.map((c) => (
                      <div key={c.id} className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ui.cardSoft}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xl">{c.icon}</span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{c.title}</p>
                            <p className={`text-[11px] ${ui.textMuted}`}>{c.totalDays}-day goal</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <input
                            type="time"
                            value={c.reminderTime || '09:00'}
                            onChange={(e) => setData((prev) => ({
                              ...prev,
                              challenges: prev.challenges.map((x) => (x.id === c.id ? { ...x, reminderTime: e.target.value } : x)),
                            }))}
                            className={`h-8 px-2.5 rounded-full border text-xs font-bold focus:outline-none ${ui.input}`}
                          />
                          <a
                            href={buildGoogleCalendarUrl({ title: c.title, timeHHMM: c.reminderTime || '09:00', details: c.note, repeatDays: c.totalDays })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-3 rounded-full bg-indigo-500/15 text-indigo-400 text-xs font-bold flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" /> Google Alert
                          </a>
                          <button
                            onClick={() => downloadICSReminder({ title: c.title, timeHHMM: c.reminderTime || '09:00', details: c.note, repeatDays: c.totalDays })}
                            className={`h-8 px-2.5 rounded-full border text-xs font-bold ${ui.card}`}
                          >
                            .ics
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Habit Reminders */}
                <div className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${ui.card}`}>
                  <h3 className="text-base font-extrabold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    Daily Habit Reminders ({data.habits.length})
                  </h3>
                  {data.habits.length === 0 ? (
                    <p className={`text-xs ${ui.textMuted}`}>No habits created yet.</p>
                  ) : (
                    data.habits.map((h) => (
                      <div key={h.id} className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ui.cardSoft}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xl">{h.icon}</span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{h.name}</p>
                            <p className={`text-[11px] ${ui.textMuted}`}>{h.category} · {h.time}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <input
                            type="time"
                            value={h.reminderTime || '08:00'}
                            onChange={(e) => setData((prev) => ({
                              ...prev,
                              habits: prev.habits.map((x) => (x.id === h.id ? { ...x, reminderTime: e.target.value } : x)),
                            }))}
                            className={`h-8 px-2.5 rounded-full border text-xs font-bold focus:outline-none ${ui.input}`}
                          />
                          <a
                            href={buildGoogleCalendarUrl({ title: h.name, timeHHMM: h.reminderTime || '08:00', details: h.note, repeatDays: 90 })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-3 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" /> Google Alert
                          </a>
                          <button
                            onClick={() => downloadICSReminder({ title: h.name, timeHHMM: h.reminderTime || '08:00', details: h.note, repeatDays: 90 })}
                            className={`h-8 px-2.5 rounded-full border text-xs font-bold ${ui.card}`}
                          >
                            .ics
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ==================== DAILY CHECKLIST ==================== */}
            {activeTab === 'checklist' && (
              <div className="space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Day-by-Day Rituals</p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                      {selectedDate === today ? `Today · ${formatShort(selectedDate)}` : formatReadable(selectedDate)}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button onClick={() => setSelectedDate(addDays(selectedDate, -1))} className={`w-9 h-9 rounded-full border flex items-center justify-center ${ui.card}`}><ChevronLeft className="w-4 h-4" /></button>
                    <input type="date" value={selectedDate} onChange={(e) => e.target.value && setSelectedDate(e.target.value)} className={`h-9 px-3 rounded-full border text-xs sm:text-sm font-semibold focus:outline-none ${ui.input}`} />
                    <button onClick={() => setSelectedDate(addDays(selectedDate, 1))} className={`w-9 h-9 rounded-full border flex items-center justify-center ${ui.card}`}><ChevronRight className="w-4 h-4" /></button>
                    <button onClick={() => setSelectedDate(today)} className="h-9 px-3.5 rounded-full bg-indigo-500/15 text-indigo-400 text-xs font-bold">Today</button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2">
                  {stripDates.map((iso) => {
                    const d = fromISO(iso);
                    const rate = getDayRate(iso);
                    const selected = iso === selectedDate;
                    return (
                      <button key={iso} onClick={() => setSelectedDate(iso)} className={`flex flex-col items-center py-3 px-1 rounded-2xl border transition-all ${selected ? 'bg-gradient-to-b from-indigo-600 to-violet-600 text-white border-indigo-400/50 shadow-lg -translate-y-0.5' : ui.card}`}>
                        <span className={`text-[10px] font-bold uppercase ${selected ? 'text-indigo-100' : ui.textMuted}`}>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                        <span className="text-base font-extrabold mt-0.5">{d.getDate()}</span>
                        <span className={`mt-1.5 w-2 h-2 rounded-full ${selected ? 'bg-white' : rate === 100 && data.habits.length > 0 ? 'bg-emerald-400' : rate > 0 ? 'bg-indigo-400' : isDark ? 'bg-white/10' : 'bg-slate-200'}`} />
                      </button>
                    );
                  })}
                </div>

                <div className={`rounded-3xl border p-5 space-y-4 ${ui.card}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-extrabold">{getDayRate(selectedDate)}%</span>
                      <span className={`text-xs font-medium ${ui.textMuted}`}>{getDayDoneCount(selectedDate)} of {data.habits.length} completed</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => markAllForDate(selectedDate)} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400">Mark all done</button>
                      <button
                        onClick={() => setConfirmState({ title: `Erase ${formatShort(selectedDate)}?`, message: `Clear all habit & challenge check-ins on ${formatReadable(selectedDate)}?`, onConfirm: () => eraseSingleDayData(selectedDate) })}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-400"
                      >
                        Erase this day
                      </button>
                    </div>
                  </div>
                  <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-100'}`}>
                    <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400 transition-all duration-300" style={{ width: `${getDayRate(selectedDate)}%` }} />
                  </div>
                  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t ${ui.border}`}>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {['all', 'pending', 'completed'].map((st) => (
                        <button key={st} onClick={() => setStatusFilter(st)} className={`px-3.5 py-1 rounded-full text-xs font-bold capitalize ${statusFilter === st ? 'bg-indigo-600 text-white' : `${ui.cardSoft} ${ui.textMuted} border`}`}>{st}</button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Filter className={`w-3.5 h-3.5 ${ui.textMuted} hidden sm:block`} />
                      <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`h-8 px-3 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`}>
                        <option value="all">All Categories</option>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className={`h-8 px-3 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`}>
                        <option value="all">Any Time</option>
                        {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredChecklistHabits.length === 0 ? (
                    <div className={`rounded-3xl border border-dashed p-12 text-center ${ui.border} ${ui.textMuted}`}>No habits match this filter.</div>
                  ) : (
                    filteredChecklistHabits.map((h) => {
                      const done = isCompleted(h.id, selectedDate);
                      const streak = getHabitStreak(h.id);
                      const rate = getHabitRate(h.id, 30);
                      const tier = getTier(rate);
                      return (
                        <div key={h.id} className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${done ? (isDark ? 'bg-emerald-500/[0.08] border-emerald-400/25' : 'bg-emerald-50/75 border-emerald-200') : ui.card}`}>
                          <button type="button" onClick={() => toggleHabit(h.id, selectedDate)} className="flex items-center gap-3.5 text-left flex-1 min-w-0">
                            <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 ${done ? 'bg-gradient-to-br from-emerald-400 to-teal-500 border-transparent text-white' : isDark ? 'border-white/20' : 'border-slate-300 bg-white'}`}>
                              {done && <Check className="w-4 h-4 stroke-[3]" />}
                            </div>
                            <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0" style={{ backgroundColor: `${h.color}22` }}>{h.icon}</div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className={`text-sm font-bold ${done ? `line-through ${ui.textMuted}` : ''}`}>{h.name}</p>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ui.cardSoft}`}>{h.category}</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400">⏰ {h.reminderTime || '08:00'}</span>
                              </div>
                              {h.note && <p className={`text-xs mt-0.5 truncate ${ui.textMuted}`}>{h.note}</p>}
                            </div>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="hidden sm:flex flex-col items-end">
                              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${getTierBadgeClass(tier)}`}>{tier.emoji} {tier.name} · {rate}%</span>
                              <span className="text-[11px] font-bold text-amber-400 mt-1">🔥 {streak}d streak</span>
                            </div>
                            <button type="button" onClick={() => openEditModal(h)} className={`w-8 h-8 rounded-full flex items-center justify-center ${ui.textMuted} hover:text-indigo-400`}><Pencil className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ==================== CHALLENGES ==================== */}
            {activeTab === 'challenges' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Day / Week / Month Goals</p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">Active Challenges</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setAiOpen(true)} className={`h-9 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 ${ui.card} text-indigo-400`}>
                      <Bot className="w-3.5 h-3.5" /> Ask AI
                    </button>
                    <button onClick={() => setChallengeModalOpen(true)} className="h-9 px-4 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md">
                      <Plus className="w-4 h-4" /> New Challenge
                    </button>
                  </div>
                </div>
                {activeChallenges.length === 0 ? (
                  <div className={`rounded-3xl border border-dashed p-12 text-center ${ui.border} ${ui.card}`}>
                    <Flag className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
                    <p className="text-sm font-bold">No active challenges</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeChallenges.map((c) => {
                      const dates = c.completedDates || [];
                      const doneToday = dates.includes(today);
                      const pct = Math.min(100, Math.round((dates.length / Math.max(1, c.totalDays)) * 100));
                      return (
                        <div key={c.id} className={`rounded-3xl border p-5 sm:p-6 flex flex-col justify-between gap-4 ${ui.card}`}>
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 flex items-center justify-center text-2xl shrink-0">{c.icon}</div>
                                <div className="min-w-0">
                                  <h3 className="text-base font-extrabold truncate">{c.title}</h3>
                                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 uppercase">{c.totalDays}d</span>
                                    <span className={`text-[10px] font-semibold ${ui.textMuted}`}>⏰ {c.reminderTime || '09:00'}</span>
                                  </div>
                                </div>
                              </div>
                              <button onClick={() => requestDeleteChallenge(c)} className={`p-1.5 rounded-lg ${ui.textMuted} hover:text-rose-400`}><Trash2 className="w-4 h-4" /></button>
                            </div>
                            {c.note && <p className={`text-xs mt-3 ${ui.textMuted}`}>{c.note}</p>}
                            <div className="mt-4">
                              <div className="flex justify-between text-xs font-bold mb-1.5">
                                <span>{dates.length} / {c.totalDays} days</span>
                                <span className="text-indigo-400">{pct}%</span>
                              </div>
                              <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-100'}`}>
                                <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          </div>
                          <div className={`pt-3 border-t flex items-center justify-between gap-2 flex-wrap ${ui.border}`}>
                            <a
                              href={buildGoogleCalendarUrl({ title: c.title, timeHHMM: c.reminderTime || '09:00', details: c.note, repeatDays: c.totalDays })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-bold text-indigo-400 hover:underline flex items-center gap-1"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" /> Add phone alert
                            </a>
                            <button
                              onClick={() => toggleChallengeCheckIn(c.id, today)}
                              className={`px-4 py-2 rounded-full text-xs font-bold ${doneToday ? 'bg-emerald-500 text-white' : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'}`}
                            >
                              {doneToday ? 'Checked in ✓' : 'Complete Today'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== ACHIEVEMENTS ==================== */}
            {activeTab === 'achievements' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Hall of Fame</p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">Achievements & Trophies</h2>
                  </div>
                  <div className={`px-4 py-2 rounded-full border text-xs font-bold flex items-center gap-2 self-start ${ui.card}`}>
                    <Trophy className="w-4 h-4 text-amber-400" /> {completedChallenges.length} Completed
                  </div>
                </div>
                {completedChallenges.length === 0 ? (
                  <div className={`rounded-3xl border border-dashed p-12 text-center ${ui.border} ${ui.card}`}>No trophies yet. Finish a challenge to earn one!</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {completedChallenges.map((c) => (
                      <div key={c.id} className={`rounded-3xl border p-5 ${isDark ? 'bg-gradient-to-br from-amber-500/10 via-[#0f1320] to-emerald-500/10 border-amber-400/25' : 'bg-gradient-to-br from-amber-50 via-white to-emerald-50/70 border-amber-200'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center text-2xl shadow-lg">{c.icon}</div>
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-400/25">🏆 Completed</span>
                        </div>
                        <h3 className="text-base font-extrabold mt-4">{c.title}</h3>
                        {c.note && <p className={`text-xs mt-1 ${ui.textMuted}`}>{c.note}</p>}
                        <div className={`mt-4 pt-3 border-t flex items-center justify-between text-[11px] font-semibold ${ui.border}`}>
                          <span className={ui.textMuted}>{c.totalDays}-day goal · {c.category}</span>
                          <span className="text-amber-400">{c.completedAt ? formatShort(c.completedAt) : 'Earned'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== CONSISTENCY GRID ==================== */}
            {activeTab === 'matrix' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Multi-Day Matrix</p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">Consistency Grid</h2>
                  </div>
                  <div className={`inline-flex p-1 rounded-full border self-start ${ui.cardSoft}`}>
                    {[7, 14].map((d) => (
                      <button key={d} onClick={() => setMatrixDays(d)} className={`px-3.5 py-1 rounded-full text-xs font-bold ${matrixDays === d ? 'bg-indigo-600 text-white' : ui.textMuted}`}>{d} Days</button>
                    ))}
                  </div>
                </div>
                <div className={`rounded-3xl border overflow-hidden ${ui.card}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className={`border-b ${ui.border} ${isDark ? 'bg-white/[0.03]' : 'bg-slate-50'}`}>
                        <tr>
                          <th className={`px-5 py-3.5 text-xs font-bold sticky left-0 z-10 min-w-[190px] ${isDark ? 'bg-[#0f1320]' : 'bg-slate-50'}`}>Habit</th>
                          {matrixDates.map((iso) => {
                            const d = fromISO(iso);
                            const isT = iso === today;
                            return (
                              <th key={iso} className="px-1.5 py-3 text-center min-w-[44px]">
                                <div className={`text-[10px] font-bold uppercase ${isT ? 'text-indigo-400' : ui.textMuted}`}>{d.toLocaleDateString('en-US', { weekday: 'narrow' })}</div>
                                <div className={`text-xs font-extrabold mt-0.5 ${isT ? 'text-indigo-400' : ''}`}>{d.getDate()}</div>
                              </th>
                            );
                          })}
                          <th className="px-3 py-3.5 text-xs font-bold text-center">Streak</th>
                          <th className="px-3 py-3.5 text-xs font-bold text-center">30D</th>
                          <th className="px-5 py-3.5 text-xs font-bold text-right">Tier</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-100'}`}>
                        {data.habits.map((h) => {
                          const rate = getHabitRate(h.id, 30);
                          const streak = getHabitStreak(h.id);
                          const tier = getTier(rate);
                          return (
                            <tr key={h.id} className={ui.hoverRow}>
                              <td className={`px-5 py-3.5 sticky left-0 z-10 ${isDark ? 'bg-[#0f1320]' : 'bg-white'}`}>
                                <div className="flex items-center gap-3">
                                  <span className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0" style={{ backgroundColor: `${h.color}22` }}>{h.icon}</span>
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold truncate max-w-[145px]">{h.name}</p>
                                    <p className={`text-[10px] ${ui.textMuted}`}>{h.category}</p>
                                  </div>
                                </div>
                              </td>
                              {matrixDates.map((iso) => {
                                const done = isCompleted(h.id, iso);
                                return (
                                  <td key={iso} className="px-1 py-2 text-center">
                                    <button type="button" onClick={() => toggleHabit(h.id, iso)} className={`w-7 h-7 mx-auto rounded-lg border flex items-center justify-center ${done ? 'bg-gradient-to-br from-emerald-400 to-teal-500 border-transparent text-white' : isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                                      {done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                    </button>
                                  </td>
                                );
                              })}
                              <td className="px-3 py-3 text-center text-xs font-extrabold text-amber-400">🔥 {streak}</td>
                              <td className="px-3 py-3 text-center text-xs font-extrabold">{rate}%</td>
                              <td className="px-5 py-3 text-right whitespace-nowrap">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getTierBadgeClass(tier)}`}>{tier.emoji} {tier.name}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== DATA & SYNC ==================== */}
            {activeTab === 'habits' && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Safe Browser Storage</p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">Data, Backup & Privacy</h2>
                </div>

                <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${ui.card}`}>
                  <h3 className="text-base font-extrabold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-400" />
                    Export, Import & Device Transfer
                  </h3>
                  <p className={`text-xs leading-relaxed ${ui.textMuted}`}>
                    Pushing updates to GitHub/Netlify never erases saved data. Download a JSON backup or copy a sync code anytime to transfer between mobile and laptop.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleExportJSON} className="h-9 px-4 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md">
                      <Download className="w-3.5 h-3.5" /> Download JSON Backup
                    </button>
                    <button onClick={() => fileInputRef.current?.click()} className={`h-9 px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 ${ui.cardSoft}`}>
                      <Upload className="w-3.5 h-3.5" /> Upload JSON Backup
                    </button>
                    <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
                    <button onClick={handleCopySyncCode} className={`h-9 px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 ${ui.cardSoft}`}>
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied!' : 'Copy Sync Code'}
                    </button>
                    <button onClick={() => setPasteCodeOpen((v) => !v)} className={`h-9 px-4 rounded-full border text-xs font-bold ${ui.cardSoft}`}>Paste Sync Code</button>
                  </div>
                  {pasteCodeOpen && (
                    <div className="pt-2 space-y-2">
                      <textarea rows={3} value={pasteCodeValue} onChange={(e) => setPasteCodeValue(e.target.value)} placeholder="Paste your sync code here..." className={`w-full p-3 rounded-2xl border text-xs font-mono focus:outline-none ${ui.input}`} />
                      <div className="flex justify-end gap-2">
                        <button onClick={() => { setPasteCodeOpen(false); setPasteCodeValue(''); }} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${ui.textMuted}`}>Cancel</button>
                        <button onClick={handleApplySyncCode} className="px-4 py-1.5 rounded-full bg-emerald-500 text-white text-xs font-bold">Restore</button>
                      </div>
                    </div>
                  )}
                </div>

                <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${ui.card}`}>
                  <h3 className="text-base font-extrabold flex items-center gap-2 text-rose-400">
                    <ShieldCheck className="w-4 h-4" /> User-Controlled Data Deletion
                  </h3>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <input type="date" value={eraseDayDate} onChange={(e) => e.target.value && setEraseDayDate(e.target.value)} className={`h-9 px-3 rounded-full border text-xs font-semibold focus:outline-none ${ui.input}`} />
                      <button
                        onClick={() => setConfirmState({ title: `Erase ${formatShort(eraseDayDate)}`, message: `Permanently delete logs on ${formatReadable(eraseDayDate)}?`, onConfirm: () => eraseSingleDayData(eraseDayDate) })}
                        className="h-9 px-4 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs font-bold"
                      >
                        Erase Selected Day
                      </button>
                    </div>
                    <button onClick={requestResetDemo} className={`h-9 px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 ${ui.cardSoft}`}>
                      <RotateCcw className="w-3.5 h-3.5" /> Restore Demo Data
                    </button>
                    <button onClick={requestEraseAllData} className="h-9 px-4 rounded-full bg-rose-600/15 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5">
                      <Trash2 className="w-3.5 h-3.5" /> Erase ALL Data
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {data.habits.map((h) => {
                    const rate = getHabitRate(h.id, 30);
                    const tier = getTier(rate);
                    return (
                      <div key={h.id} className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 ${ui.card}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shrink-0" style={{ backgroundColor: `${h.color}22` }}>{h.icon}</div>
                            <div className="min-w-0">
                              <h4 className="text-sm font-extrabold truncate">{h.name}</h4>
                              <p className={`text-[11px] ${ui.textMuted}`}>{h.category} · ⏰ {h.reminderTime || '08:00'}</p>
                            </div>
                          </div>
                          <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${getTierBadgeClass(tier)}`}>{tier.emoji} {rate}%</span>
                        </div>
                        <div className={`pt-3 border-t flex justify-end gap-2 ${ui.border}`}>
                          <button onClick={() => openEditModal(h)} className={`px-3 py-1.5 rounded-full text-xs font-bold border ${ui.cardSoft}`}>Edit</button>
                          <button onClick={() => requestDeleteHabit(h)} className="px-3 py-1.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-400">Delete</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Floating Glass Pill Dock */}
      <div className="lg:hidden fixed bottom-4 inset-x-3 z-40 flex justify-center pointer-events-none">
        <nav className={`pointer-events-auto flex items-center gap-1 p-1.5 rounded-full border backdrop-blur-2xl shadow-2xl overflow-x-auto max-w-full ${isDark ? 'bg-[#0f1320]/95 border-white/10' : 'bg-white/95 border-slate-200'}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1 px-2.5 py-2 rounded-full text-[11px] font-bold shrink-0 transition-all ${active ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md' : ui.textMuted}`}
              >
                <Icon className="w-4 h-4" />
                {active && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Modern Glassmorphic AI Assistant & Interactive Chat UI */}
      {aiOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/65 backdrop-blur-lg"
          onClick={() => { stopSpeaking(); setAiOpen(false); }}
        >
          <div
            className={`w-full sm:max-w-[460px] h-[88vh] sm:h-[680px] sm:max-h-[90vh] rounded-t-[30px] sm:rounded-[30px] border flex flex-col overflow-hidden shadow-[0_32px_90px_-18px_rgba(99,102,241,0.55)] relative ${
              isDark ? 'bg-[#0a0d18]/95 border-white/10 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Subtle glowing top aura */}
            <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-44 rounded-full blur-[80px] bg-gradient-to-r from-indigo-500/35 via-violet-500/30 to-fuchsia-500/25" />

            {/* Modern Header */}
            <div className={`relative z-10 px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 ${isDark ? 'border-white/[0.07] bg-white/[0.02]' : 'border-slate-200/80 bg-slate-50/70'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`relative w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 ${
                  isListening
                    ? 'bg-gradient-to-br from-rose-500 to-fuchsia-600 animate-pulse'
                    : isSpeaking
                    ? 'bg-gradient-to-br from-emerald-500 to-cyan-500'
                    : 'bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-500'
                }`}>
                  <Sparkles className="w-5 h-5" />
                  <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${isDark ? 'border-[#0a0d18]' : 'border-white'} ${
                    isListening ? 'bg-rose-400' : isSpeaking ? 'bg-emerald-400' : 'bg-emerald-400'
                  }`} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-extrabold tracking-tight truncate">Cadence AI</h3>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400">LIVE</span>
                  </div>
                  <p className={`text-[11px] truncate ${ui.textMuted}`}>
                    {isListening
                      ? 'Listening to your voice...'
                      : isSpeaking
                      ? 'Speaking reply...'
                      : pendingAIFlow
                      ? 'Waiting for your answer...'
                      : 'Understands any language'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking) stopSpeaking();
                    setVoicePref((p) => ({ ...p, autoSpeak: !p.autoSpeak }));
                  }}
                  title={voicePref.autoSpeak ? 'Mute AI voice' : 'Unmute AI voice'}
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${ui.cardSoft}`}
                >
                  {voicePref.autoSpeak ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWakeSettings((v) => !v)}
                  title="Voice & wake word settings"
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                    showWakeSettings ? 'bg-indigo-600 text-white border-indigo-500' : `${ui.cardSoft} ${ui.textMuted}`
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => { stopSpeaking(); setAiOpen(false); }}
                  aria-label="Close AI Chat"
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center ${ui.cardSoft} ${ui.textMuted} hover:text-rose-400`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Collapsible Voice & Wake Settings Drawer */}
            {showWakeSettings && (
              <div className={`relative z-10 px-4 py-3 border-b space-y-2.5 ${isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-indigo-50/50 border-slate-200'}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className={`inline-flex p-0.5 rounded-full border ${ui.cardSoft}`}>
                    <button
                      type="button"
                      onClick={() => setVoicePref((p) => ({ ...p, gender: 'female' }))}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${voicePref.gender === 'female' ? 'bg-fuchsia-600 text-white' : ui.textMuted}`}
                    >
                      ♀ Female
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoicePref((p) => ({ ...p, gender: 'male' }))}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${voicePref.gender === 'male' ? 'bg-indigo-600 text-white' : ui.textMuted}`}
                    >
                      ♂ Male
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoicePref((p) => ({ ...p, wakeEnabled: !p.wakeEnabled }))}
                    className={`px-3 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
                      voicePref.wakeEnabled ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400/35' : `${ui.cardSoft} ${ui.textMuted}`
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${voicePref.wakeEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
                    {voicePref.wakeEnabled ? 'Hands-Free ON' : 'Hands-Free OFF'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={wakeDraft}
                    onChange={(e) => setWakeDraft(e.target.value)}
                    placeholder="Wake word (e.g., hey cadence)"
                    className={`flex-1 h-8 px-3 rounded-xl border text-xs font-semibold focus:outline-none ${ui.input}`}
                  />
                  <button type="button" onClick={saveWakePhrase} className="h-8 px-3 rounded-xl bg-indigo-600 text-white text-[11px] font-bold">
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Chat Conversation Stream */}
            <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`flex items-end gap-2 max-w-[90%] ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    {m.role === 'assistant' && (
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0 mb-1 shadow-sm">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm ${
                        m.role === 'user'
                          ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white rounded-br-md'
                          : isDark
                          ? 'bg-white/[0.07] border border-white/10 text-slate-100 rounded-bl-md'
                          : 'bg-slate-100 border border-slate-200/80 text-slate-800 rounded-bl-md'
                      }`}
                    >
                      <p>{m.text}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] opacity-65">
                        <span>{m.time}</span>
                        {m.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => speakText(m.text)}
                            className="hover:opacity-100 font-bold flex items-center gap-0.5"
                          >
                            <Volume2 className="w-3 h-3" /> Listen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Inline Action Buttons (AM/PM, Confirm & Save, Cancel, etc.) */}
                  {Array.isArray(m.actions) && m.actions.length > 0 && (
                    <div className="mt-2 ml-8 flex flex-wrap gap-1.5 max-w-[85%]">
                      {m.actions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleAIActionClick(act)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all active:scale-95 ${
                            act.style === 'primary'
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25'
                              : act.style === 'ghost'
                              ? `${ui.textMuted} border ${ui.border} hover:text-rose-400`
                              : 'bg-indigo-500/15 text-indigo-400 border border-indigo-400/35 hover:bg-indigo-500/25'
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Suggestion Chips */}
            <div className={`relative z-10 px-4 pt-2 pb-1 flex gap-1.5 overflow-x-auto border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/70'}`}>
              {[
                'Set activity at 10',
                'My progress',
                'Create 7 day water challenge',
                'Remind me at 20:30',
                'Sync DB',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => processAICommand(chip)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all hover:border-indigo-400 hover:text-indigo-400 ${ui.cardSoft}`}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Floating Modern Pill Composer */}
            <form onSubmit={handleSendAI} className="relative z-10 p-3 sm:p-4 flex items-center gap-2">
              <button
                type="button"
                onClick={toggleVoiceListen}
                aria-label="Speak command"
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 shadow-md ${
                  isListening
                    ? 'bg-rose-500 text-white ring-4 ring-rose-500/30 animate-pulse'
                    : isDark
                    ? 'bg-white/10 text-indigo-300 hover:bg-white/15 border border-white/10'
                    : 'bg-slate-100 text-indigo-600 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder={pendingAIFlow ? 'Reply here or tap a button above...' : 'Ask in any language (e.g., "Set activity at 10")...'}
                className={`flex-1 h-11 px-4 rounded-full border text-xs sm:text-sm font-medium focus:outline-none focus:border-indigo-500 ${ui.input}`}
              />
              <button
                type="submit"
                aria-label="Send command"
                className="w-11 h-11 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/30 active:scale-95 transition-transform"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {changePwdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
          onClick={() => setChangePwdOpen(false)}
        >
          <div
            className={`w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl ${ui.card}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between ${ui.border}`}>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-400" />
                Change Password
              </h3>
              <button
                type="button"
                onClick={() => setChangePwdOpen(false)}
                className={`p-1.5 rounded-full ${ui.textMuted} hover:text-rose-400`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Current Password</label>
                <div className="relative">
                  <input
                    type={showCurPwd ? 'text' : 'password'}
                    required
                    value={changePwdForm.currentPassword}
                    onChange={(e) => setChangePwdForm((f) => ({ ...f, currentPassword: e.target.value }))}
                    placeholder="Enter current password"
                    className={`w-full h-11 pl-4 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurPwd((v) => !v)}
                    aria-label={showCurPwd ? 'Hide current password' : 'Show current password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showCurPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>New Password</label>
                <div className="relative">
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={changePwdForm.newPassword}
                    onChange={(e) => setChangePwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                    placeholder="Minimum 6 characters"
                    className={`w-full h-11 pl-4 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={changePwdForm.confirmPassword}
                    onChange={(e) => setChangePwdForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    placeholder="Re-enter new password"
                    className={`w-full h-11 pl-4 pr-11 rounded-xl border text-sm focus:outline-none ${ui.input}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 ${ui.textMuted} hover:text-indigo-400`}
                  >
                    {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {changePwdSuccess && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-400">
                  {changePwdSuccess}
                </div>
              )}
              {changePwdError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-400">
                  {changePwdError}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setChangePwdOpen(false)}
                  className={`flex-1 h-11 rounded-xl border text-xs font-bold ${ui.cardSoft}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={changePwdBusy}
                  className="flex-1 h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-lg disabled:opacity-60"
                >
                  {changePwdBusy ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Challenge Modal */}
      {challengeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md" onClick={() => setChallengeModalOpen(false)}>
          <div className={`w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl ${ui.card}`} onClick={(e) => e.stopPropagation()}>
            <div className={`px-6 py-4 border-b flex items-center justify-between ${ui.border}`}>
              <h3 className="text-base font-extrabold">Create Goal / Challenge</h3>
              <button onClick={() => setChallengeModalOpen(false)} className={`p-1.5 rounded-full ${ui.textMuted}`}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveChallengeModal} className="p-6 space-y-4">
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Challenge Name</label>
                <input type="text" required maxLength={60} value={challengeForm.title} onChange={(e) => setChallengeForm((s) => ({ ...s, title: e.target.value }))} placeholder="e.g., 2-Day Zero Sugar Sprint" className={`w-full h-10 px-3.5 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Duration</label>
                  <input type="number" min="1" max="365" required value={challengeForm.durationCount} onChange={(e) => setChallengeForm((s) => ({ ...s, durationCount: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Unit</label>
                  <select value={challengeForm.durationUnit} onChange={(e) => setChallengeForm((s) => ({ ...s, durationUnit: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`}>
                    <option value="day">Day(s)</option>
                    <option value="week">Week(s)</option>
                    <option value="month">Month(s)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Category</label>
                  <select value={challengeForm.category} onChange={(e) => setChallengeForm((s) => ({ ...s, category: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Reminder Time</label>
                  <input type="time" value={challengeForm.reminderTime} onChange={(e) => setChallengeForm((s) => ({ ...s, reminderTime: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
                </div>
              </div>
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Note (optional)</label>
                <input type="text" maxLength={100} value={challengeForm.note} onChange={(e) => setChallengeForm((s) => ({ ...s, note: e.target.value }))} className={`w-full h-10 px-3.5 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setChallengeModalOpen(false)} className={`h-10 px-4 rounded-full text-sm font-semibold ${ui.textMuted}`}>Cancel</button>
                <button type="submit" className="h-10 px-5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg">Start Challenge</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Habit Add / Edit Modal */}
      {habitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md" onClick={() => setHabitModalOpen(false)}>
          <div className={`w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl ${ui.card}`} onClick={(e) => e.stopPropagation()}>
            <div className={`px-6 py-4 border-b flex items-center justify-between ${ui.border}`}>
              <h3 className="text-base font-extrabold">{editingHabit ? 'Edit Habit' : 'Create New Habit'}</h3>
              <button onClick={() => setHabitModalOpen(false)} className={`p-1.5 rounded-full ${ui.textMuted}`}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveHabit} className="p-6 space-y-4">
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Habit Name</label>
                <input type="text" required maxLength={60} value={formState.name} onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))} placeholder="e.g., Morning Walk (30m)" className={`w-full h-10 px-3.5 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Category</label>
                  <select value={formState.category} onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Reminder Time</label>
                  <input type="time" value={formState.reminderTime} onChange={(e) => setFormState((s) => ({ ...s, reminderTime: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Icon</label>
                  <select value={formState.icon} onChange={(e) => setFormState((s) => ({ ...s, icon: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`}>
                    {ICONS.map((ic) => <option key={ic} value={ic}>{ic} Icon</option>)}
                  </select>
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Accent</label>
                  <select value={formState.color} onChange={(e) => setFormState((s) => ({ ...s, color: e.target.value }))} className={`w-full h-10 px-3 rounded-xl border text-sm focus:outline-none ${ui.input}`}>
                    {ACCENTS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className={`block text-xs font-bold mb-1.5 ${ui.textMuted}`}>Note / Target (optional)</label>
                <input type="text" maxLength={100} value={formState.note} onChange={(e) => setFormState((s) => ({ ...s, note: e.target.value }))} className={`w-full h-10 px-3.5 rounded-xl border text-sm focus:outline-none ${ui.input}`} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setHabitModalOpen(false)} className={`h-10 px-4 rounded-full text-sm font-semibold ${ui.textMuted}`}>Cancel</button>
                <button type="submit" className="h-10 px-5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white text-sm font-bold shadow-lg">Save Habit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md" onClick={() => setConfirmState(null)}>
          <div className={`w-full max-w-sm rounded-3xl border p-6 space-y-4 shadow-2xl ${ui.card}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0"><AlertTriangle className="w-5 h-5" /></div>
              <div>
                <h4 className="text-sm font-extrabold">{confirmState.title}</h4>
                <p className={`text-xs mt-1 ${ui.textMuted}`}>{confirmState.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmState(null)} className={`h-9 px-4 rounded-full text-xs font-bold ${ui.textMuted}`}>Cancel</button>
              <button onClick={() => { confirmState.onConfirm(); setConfirmState(null); }} className="h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 lg:bottom-6 right-4 z-50 pointer-events-none">
          <div className={`px-4 py-2.5 rounded-full shadow-2xl text-xs font-bold ${toast.tone === 'success' ? 'bg-emerald-500 text-white' : toast.tone === 'warning' ? 'bg-amber-500 text-white' : isDark ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'}`}>
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
