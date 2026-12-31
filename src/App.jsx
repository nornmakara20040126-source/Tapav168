import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer, CheckCircle, Circle, Truck, Scissors, Shirt, Package, Tag,
  Clock, User, Phone, FileText, Upload, Image as ImageIcon, Palette,
  Save, History, RefreshCw, Trash2, AlertCircle, Shield, Lock, Search,
  ArrowLeft, LayoutList, Calculator, QrCode, FileDown, Play, CheckSquare,
  X, Home, PlusCircle, Settings, LogOut, Eye, Inbox, ArrowRight, ScanLine, AlertTriangle, Camera, Edit3, Grid, Ruler, Box, Send, CornerDownRight, Archive, Mic
} from 'lucide-react';
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from "firebase/auth";
import { getFirestore, doc, setDoc, getDocs, collection, onSnapshot, deleteDoc, query, addDoc } from "firebase/firestore";

// =====================================================================
// ការកំណត់ Firebase និងការសម្អាត App ID ដើម្បីការពារ Error
// =====================================================================
const fallbackFirebaseConfig = {
  apiKey: 'AIzaSyCDd9XJxAPA5xWf-k6G_ddBCZ9m4kFeMZ0',
  authDomain: 'tapav-taking.firebaseapp.com',
  projectId: 'tapav-taking',
  storageBucket: 'tapav-taking.firebasestorage.app',
  messagingSenderId: '283415310081',
  appId: '1:283415310081:web:7801d86cea35ae665eb500',
  measurementId: 'G-X2DD8KQM2S',
};

let firebaseConfig = fallbackFirebaseConfig;
try {
  if (globalThis.__firebase_config) {
    firebaseConfig = JSON.parse(globalThis.__firebase_config);
  }
} catch (e) {
  console.error("Firebase config parsing error:", e);
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
// បំប្លែង App ID ឱ្យមានសុវត្ថិភាព (លុបសញ្ញា / ចេញដើម្បីការពារ Error Collection Path)
const inferredAppId = firebaseConfig?.appId || firebaseConfig?.projectId || 'default-app-id';
const rawAppId = globalThis.__app_id ? String(globalThis.__app_id) : inferredAppId;
const safeAppId = rawAppId.replace(/[^a-zA-Z0-9_-]/g, '-');
const sharedOrdersCollectionRef = collection(db, 'artifacts', safeAppId, 'public', 'data', 'orders');
const sharedOrdersCollectionPath = ['artifacts', safeAppId, 'public', 'data', 'orders'].join('/');
const getSharedOrderDocRef = (poNumber) => doc(sharedOrdersCollectionRef, poNumber);
const getLegacyOrdersCollectionRef = (uid) => collection(db, 'artifacts', safeAppId, 'users', uid, 'orders');

const TelegramCustomerIcon = ({ phone, size = 18, showLabel = false }) => {
  const normalizedPhone = String(phone || '').replace(/[^\d+]/g, '');
  if (!normalizedPhone) return null;

  return (
    <a
      href={`https://t.me/${encodeURIComponent(normalizedPhone)}`}
      target="_blank"
      rel="noreferrer"
      aria-label="Open customer in Telegram"
      className="inline-flex items-center gap-1 text-sky-500 transition hover:text-sky-700"
    >
      <Send size={size} />
      {showLabel && <span className="text-xs font-medium">Telegram</span>}
    </a>
  );
};

const SIZE_ORDERS = {
  adult: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
  kids: ['2', '4', '6', '8', '10', '12'],
};

const getOrderedSizeKeys = (sizeMap, category) => {
  const preferredOrder = category.includes('kids') ? SIZE_ORDERS.kids : SIZE_ORDERS.adult;
  const keys = Object.keys(sizeMap || {});
  return [
    ...preferredOrder.filter((size) => keys.includes(size)),
    ...keys.filter((size) => !preferredOrder.includes(size)),
  ];
};

const renderMixedText = (value) => String(value || '').split(/([A-Za-z0-9]+)/g).map((part, index) => (
  /[A-Za-z0-9]/.test(part)
    ? <span key={index} style={{ display: 'inline-block', marginInline: '0.12em', fontFamily: 'Arial, sans-serif' }}>{part}</span>
    : <React.Fragment key={index}>{part}</React.Fragment>
));

// តួនាទីអ្នកប្រើប្រាស់ (User Roles)
const ROLES = {
  ADMIN: { id: 'admin', label: 'Admin (អ្នកគ្រប់គ្រង)', permissions: 'all' },
  FOLLOW_UP: { id: 'follow_up', label: 'Follow Up', permissions: [] },
  OPERATION: { id: 'operation', label: 'Operation (ប្រតិបត្តិការ)', permissions: ['approve'] },
  STOCK: { id: 'stock', label: '1. ស្តុក (Stock)', permissions: [0] },
  NECK_ARMS: { id: 'neck_arms', label: '2. កនិងចុងដៃ (Neck & Arms)', permissions: [1] },
  CUTTING: { id: 'cutting', label: '3. តុកាត់ (Cutting)', permissions: [2] },
  SUBLIMATION: { id: 'sublimation', label: '4. Sublimation', permissions: [3] },
  EMBROIDERY_BACK: { id: 'embroidery_back', label: '5. ប៉ាក់ក្រោយ (Embroidery Back)', permissions: [4] },
  PRINTING_BACK: { id: 'printing_back', label: '6. បោះពុម្ភក្រោយ (Printing Back)', permissions: [5] },
  SEWING: { id: 'sewing', label: '7. ដេរ (Sewing)', permissions: [6] },
  QC: { id: 'qc', label: '8. ត្រួតពិនិត្យ (QC)', permissions: [7] },
  BUTTON: { id: 'button', label: '9. វៃនិងស្រេសឡេវ (Button)', permissions: [8] },
  PRINTING_FRONT: { id: 'printing_front', label: '10. បោះពុម្ភមុខ (Printing Front)', permissions: [9] },
  EMBROIDERY_FRONT: { id: 'embroidery_front', label: '11. ប៉ាក់មុខ (Embroidery Front)', permissions: [10] },
  IRONING_PACK: { id: 'ironing_pack', label: '12. អ៊ុតបត់ច្រក (Ironing & Pack)', permissions: [11] },
  DELIVERY: { id: 'delivery', label: '13. ដឹកជញ្ជូន (Delivery)', permissions: [12] },
};

// ជំហាននៃការផលិត (Production Steps)
const ROLE_PASSWORDS_STORAGE_KEY = 'tshirt_role_passwords';
const ROLE_ENABLED_STORAGE_KEY = 'tshirt_role_enabled';
const ROLE_SESSION_STORAGE_KEY = 'tshirt_role_session';
const DEFAULT_ROLE_PASSWORDS = {
  admin: '123',
  follow_up: '123',
  operation: '123',
  stock: '123',
  neck_arms: '123',
  cutting: '123',
  sublimation: '123',
  embroidery_back: '123',
  printing_back: '123',
  sewing: '123',
  qc: '123',
  button: '123',
  printing_front: '123',
  embroidery_front: '123',
  ironing_pack: '123',
  delivery: '123',
};
const DEFAULT_ROLE_ENABLED = Object.fromEntries(
  Object.values(ROLES).map((role) => [role.id, true])
);

const getRolePasswords = () => {
  if (typeof window === 'undefined') return DEFAULT_ROLE_PASSWORDS;
  try {
    const raw = window.localStorage.getItem(ROLE_PASSWORDS_STORAGE_KEY);
    if (!raw) return DEFAULT_ROLE_PASSWORDS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_ROLE_PASSWORDS;
    return { ...DEFAULT_ROLE_PASSWORDS, ...parsed };
  } catch {
    return DEFAULT_ROLE_PASSWORDS;
  }
};

const getRoleEnabled = () => {
  if (typeof window === 'undefined') return DEFAULT_ROLE_ENABLED;
  try {
    const raw = window.localStorage.getItem(ROLE_ENABLED_STORAGE_KEY);
    if (!raw) return DEFAULT_ROLE_ENABLED;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_ROLE_ENABLED;
    return { ...DEFAULT_ROLE_ENABLED, ...parsed, admin: true };
  } catch {
    return DEFAULT_ROLE_ENABLED;
  }
};

const persistRolePasswords = (passwords) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ROLE_PASSWORDS_STORAGE_KEY, JSON.stringify(passwords));
};

const persistRoleEnabled = (enabled) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ROLE_ENABLED_STORAGE_KEY, JSON.stringify({ ...enabled, admin: true }));
};

const findRoleById = (roleId) => Object.values(ROLES).find((role) => role.id === roleId) || null;

const getDefaultListFilterForRole = (roleId) => (
  roleId === 'admin' || roleId === 'operation' ? 'all' : 'my_tasks'
);

const getPersistedRoleId = () => {
  if (typeof window === 'undefined') return null;
  try {
    const storedRoleId = window.localStorage.getItem(ROLE_SESSION_STORAGE_KEY);
    return findRoleById(storedRoleId)?.id || null;
  } catch {
    return null;
  }
};

const persistRoleSession = (roleId) => {
  if (typeof window === 'undefined') return;
  try {
    if (roleId) {
      window.localStorage.setItem(ROLE_SESSION_STORAGE_KEY, roleId);
    } else {
      window.localStorage.removeItem(ROLE_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures and continue with the in-memory session.
  }
};

const getPersistedRoleSession = () => {
  const persistedRoleId = getPersistedRoleId();
  return {
    isLoggedIn: Boolean(persistedRoleId),
    currentRole: findRoleById(persistedRoleId) || ROLES.ADMIN,
    listFilter: persistedRoleId ? getDefaultListFilterForRole(persistedRoleId) : 'all',
  };
};

const STEPS = [
  { id: 1, label: '1. ស្តុក (Stock)', icon: Box, role: 'stock' },
  { id: 2, label: '2. កនិងចុងដៃ (Neck & Arms)', icon: Shirt, role: 'neck_arms' },
  { id: 3, label: '3. តុកាត់ (Cutting)', icon: Scissors, role: 'cutting' },
  { id: 4, label: '4. Sublimation', icon: Printer, role: 'sublimation' },
  { id: 5, label: '5. ប៉ាក់ក្រោយ (Embroidery Back)', icon: Palette, role: 'embroidery_back' },
  { id: 6, label: '6. បោះពុម្ភក្រោយ (Printing Back)', icon: Printer, role: 'printing_back' },
  { id: 7, label: '7. ដេរ (Sewing)', icon: Shirt, role: 'sewing' },
  { id: 8, label: '8. ត្រួតពិនិត្យ (QC)', icon: CheckCircle, role: 'qc' },
  { id: 9, label: '9. វៃនិងស្រេសឡេវ (Button)', icon: Circle, role: 'button' },
  { id: 10, label: '10. បោះពុម្ភមុខ (Printing Front)', icon: Printer, role: 'printing_front' },
  { id: 11, label: '11. ប៉ាក់មុខ (Embroidery Front)', icon: Palette, role: 'embroidery_front' },
  { id: 12, label: '12. អ៊ុតបត់ច្រក (Ironing & Pack)', icon: Package, role: 'ironing_pack' },
  { id: 13, label: '13. ដឹកជញ្ជូន (Delivery)', icon: Truck, role: 'delivery' },
];

// ពណ៌អាវ (Shirt Colors)
const PRESET_COLORS = [
  { name: 'ស', value: '#FFFFFF', border: 'border-gray-200' },
  { name: 'ខ្មៅ', value: '#1F2937', border: 'border-gray-800' },
  { name: 'ក្រហម', value: '#EF4444', border: 'border-red-600' },
  { name: 'ខៀវ', value: '#3B82F6', border: 'border-blue-600' },
  { name: 'លឿង', value: '#EAB308', border: 'border-yellow-600' },
  { name: 'បៃតង', value: '#22C55E', border: 'border-green-600' },
  { name: 'ទឹកក្រូច', value: '#F97316', border: 'border-orange-600' },
  { name: 'ប្រផេះ', value: '#6B7280', border: 'border-gray-500' },
];

const STYLE_OPTIONS = [
  "None", "Lead", "IND(1)", "IND(2)", "IND IAA", "3 INIAA", "3S",
  "2S", "BD", "BONG TAI", "XDT", "1S",
  "3 MM(1)", "4 M", "3 MM", "2MM", "3 M"
];

const DEFAULT_SPECS = {
  colorValue: PRESET_COLORS[0].value,
  colorName: PRESET_COLORS[0].name,
  styleOption: 'IND(1)',
  collarType: '',
  placketType: '',
  cuffStripe: '',
  fabricType: '',
  logoFrontSize: '',
  logoBackSize: '',
  logoColor: '',
  description: '',
  technicalNotes: '',
};

const DEFAULT_SLEEVE_TYPES = {
  male: 'short',
  female: 'short',
  kids_male: 'short',
  kids_female: 'short',
};

const SLEEVE_OPTIONS = [
  { value: 'short', label: 'អាវដៃខ្លី (Short Sleeve)' },
  { value: 'long', label: 'អាវដៃវែង (Long Sleeve)' },
];

const MAX_UPLOAD_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const FIRESTORE_DOC_SAFE_LIMIT_BYTES = 950000;
const DEFAULT_IMAGE_DATA_URL_TARGET_BYTES = 190 * 1024;
const SAVE_RECOVERY_IMAGE_DATA_URL_TARGET_BYTES = 130 * 1024;
const MAX_COMPRESSED_IMAGE_MAX_SIDE = 1600;
const MIN_COMPRESSED_IMAGE_MAX_SIDE = 720;
const MIN_COMPRESSED_IMAGE_QUALITY = 0.45;

const getByteSize = (value) => new Blob([value]).size;

const flattenAuditValues = (value, prefix = '', output = {}) => {
  if (prefix === 'uploadedImages' || prefix.startsWith('uploadedImages.') || prefix === 'savedAt' || prefix === 'id' || prefix === 'auditTrail' || prefix.startsWith('auditTrail.')) return output;
  if (value === null || value === undefined || typeof value !== 'object') {
    output[prefix] = value ?? null;
    return output;
  }
  if (Array.isArray(value)) {
    output[prefix] = JSON.stringify(value);
    return output;
  }
  Object.entries(value).forEach(([key, nestedValue]) => {
    flattenAuditValues(nestedValue, prefix ? `${prefix}.${key}` : key, output);
  });
  return output;
};

const getAuditChanges = (previousOrder, nextOrder) => {
  const previousValues = flattenAuditValues(previousOrder);
  const nextValues = flattenAuditValues(nextOrder);
  const paths = new Set([...Object.keys(previousValues), ...Object.keys(nextValues)]);
  return [...paths]
    .filter((path) => JSON.stringify(previousValues[path]) !== JSON.stringify(nextValues[path]))
    .map((path) => ({ path, from: previousValues[path] ?? '', to: nextValues[path] ?? '' }));
};

const readFileAsDataURL = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onloadend = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
  reader.readAsDataURL(file);
});

const loadImageElement = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Failed to load image.'));
  image.src = src;
});

const fitImageWithinMaxSide = (width, height, maxSide) => {
  const longest = Math.max(width, height);
  if (!longest || longest <= maxSide) {
    return { width, height };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

const encodeImageAsJpegDataURL = (image, width, height, quality) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  // Keep transparent source images readable after JPEG conversion.
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
};

const compressImageSourceForFirestore = async (imageSource, targetBytes = DEFAULT_IMAGE_DATA_URL_TARGET_BYTES) => {
  const image = await loadImageElement(imageSource);
  let { width, height } = fitImageWithinMaxSide(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    MAX_COMPRESSED_IMAGE_MAX_SIDE
  );

  let quality = 0.86;
  let compressedImage = encodeImageAsJpegDataURL(image, width, height, quality);
  let compressedSize = getByteSize(compressedImage);

  const lowerQuality = () => {
    while (compressedSize > targetBytes && quality > MIN_COMPRESSED_IMAGE_QUALITY) {
      quality = Math.max(MIN_COMPRESSED_IMAGE_QUALITY, quality - 0.08);
      compressedImage = encodeImageAsJpegDataURL(image, width, height, quality);
      compressedSize = getByteSize(compressedImage);
      if (quality === MIN_COMPRESSED_IMAGE_QUALITY) break;
    }
  };

  lowerQuality();

  while (compressedSize > targetBytes && Math.max(width, height) > MIN_COMPRESSED_IMAGE_MAX_SIDE) {
    const currentMaxSide = Math.max(width, height);
    const nextMaxSide = Math.max(Math.round(currentMaxSide * 0.88), MIN_COMPRESSED_IMAGE_MAX_SIDE);
    const scale = nextMaxSide / currentMaxSide;
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    quality = Math.min(quality, 0.82);
    compressedImage = encodeImageAsJpegDataURL(image, width, height, quality);
    compressedSize = getByteSize(compressedImage);
    lowerQuality();
  }

  return compressedImage;
};

const hasOwnEnvVar = (key) =>
  typeof import.meta !== 'undefined' &&
  !!import.meta.env &&
  Object.prototype.hasOwnProperty.call(import.meta.env, key);

const TELEGRAM_PROXY_URL =
  typeof import.meta !== 'undefined'
    ? hasOwnEnvVar('VITE_TELEGRAM_PROXY_URL')
      ? String(import.meta.env.VITE_TELEGRAM_PROXY_URL || '').trim()
      : '/telegram/send'
    : '/telegram/send';

const TELEGRAM_ROLE_CHAT_IDS =
  typeof import.meta !== 'undefined'
    ? (() => {
      try {
        const raw = import.meta.env?.VITE_TELEGRAM_ROLE_CHAT_IDS || '{}';
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (error) {
        console.warn('Invalid VITE_TELEGRAM_ROLE_CHAT_IDS JSON:', error);
        return {};
      }
    })()
    : {};

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const getTelegramHealthUrl = (proxyUrl) => {
  if (!proxyUrl) return '';

  try {
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const url = new URL(proxyUrl, baseOrigin);

    if (url.pathname.endsWith('/telegram/send')) {
      url.pathname = url.pathname.replace(/\/telegram\/send$/, '/health');
    } else {
      url.pathname = '/health';
    }

    return url.toString();
  } catch {
    return '';
  }
};

const base64ToBlob = (base64Data, contentType = '') => {
  const sliceSize = 1024;
  const base64WithoutHeader = base64Data.includes(';base64,')
    ? base64Data.split(';base64,')[1]
    : base64Data;

  const byteCharacters = atob(base64WithoutHeader);
  const byteArrays = [];

  for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
    const slice = byteCharacters.slice(offset, offset + sliceSize);
    const byteNumbers = new Array(slice.length);
    for (let i = 0; i < slice.length; i++) {
      byteNumbers[i] = slice.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    byteArrays.push(byteArray);
  }

  return new Blob(byteArrays, { type: contentType });
};

const telegramConfigDocRef = doc(sharedOrdersCollectionRef, '_config_telegram');
const roleLoginConfigDocRef = doc(sharedOrdersCollectionRef, '_config_role_logins');
const auditLogsCollectionRef = collection(db, 'artifacts', safeAppId, 'public', 'data', 'audit_logs');

const PO_NUMBER_PATTERN = /^PO(\d{5})$/i;
const formatPONumber = (sequence) => `PO${String(sequence).padStart(5, '0')}`;

const getNextPONumber = (orders = []) => {
  const maxSequence = (orders || []).reduce((max, order) => {
    const poNumber = String(order?.orderInfo?.poNumber || '').trim();
    const matched = poNumber.match(PO_NUMBER_PATTERN);
    if (!matched) return max;
    const sequence = parseInt(matched[1], 10);
    if (!Number.isFinite(sequence)) return max;
    return Math.max(max, sequence);
  }, 0);

  return formatPONumber(maxSequence + 1);
};

const EMPTY_CONFIRM_DIALOG = {
  show: false,
  title: '',
  message: '',
  onConfirm: null,
  isDangerous: false,
  nextRoleOptions: [],
  selectedNextRole: '',
  handoffNote: '',
  showHandoffNote: false,
};

const sanitizeForFirestore = (value) => {
  if (Array.isArray(value)) {
    return value.map(sanitizeForFirestore);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, sanitizeForFirestore(v)])
    );
  }
  return value;
};

// Helper: Format Date
const formatDate = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleDateString('km-KH') + ' ' + date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};


// Customer Tracking Portal
const CustomerTrackingPortal = ({ savedOrders, onBack }) => {
  const [searchPo, setSearchPo] = React.useState('');
  const [result, setResult] = React.useState(null);
  const [searched, setSearched] = React.useState(false);

  const handleSearch = () => {
    if (!searchPo.trim()) return;
    const found = savedOrders.find(o => o.orderInfo?.poNumber?.toLowerCase() === searchPo.trim().toLowerCase());
    setResult(found || null);
    setSearched(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center p-4 sm:p-8 font-sans">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden mt-2 sm:mt-10">
        <div className="bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 p-6 sm:p-8 text-white relative">
          <button onClick={onBack} className="absolute top-4 left-4 p-2 bg-white/20 hover:bg-white/30 rounded-xl transition-colors">
            <ArrowLeft size={20} />
          </button>
          <div className="text-center mt-4">
            <div className="w-16 h-16 bg-white/20 border border-white/30 rounded-2xl mx-auto flex items-center justify-center mb-4">
              <Package size={32} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">តាមដានការកុម្ម៉ង់</h1>
            <p className="text-blue-100 text-sm">Customer Order Tracking Portal</p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex gap-2">
            <input 
              type="text"
              placeholder="វាយបញ្ចូលលេខ PO Number..."
              value={searchPo}
              onChange={(e) => setSearchPo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="flex-1 px-4 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none bg-slate-50 text-slate-800"
            />
            <button 
              onClick={handleSearch}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold transition-colors flex items-center gap-2 shadow-lg shadow-blue-600/20"
            >
              <Search size={20} />
              <span className="hidden sm:inline">ស្វែងរក</span>
            </button>
          </div>

          {searched && (
            <div className="mt-8 animate-in fade-in slide-in-from-bottom-4 duration-500 text-slate-800">
              {!result ? (
                <div className="text-center p-8 bg-red-50 rounded-2xl border border-red-100">
                  <AlertCircle size={40} className="text-red-500 mx-auto mb-3" />
                  <p className="text-red-700 font-bold">រកមិនឃើញអូដឺរនេះទេ!</p>
                  <p className="text-red-500 text-sm mt-1">សូមពិនិត្យមើលលេខ PO ម្ដងទៀត។</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex justify-between items-center flex-wrap gap-4 shadow-inner">
                    <div>
                      <p className="text-xs text-slate-500 uppercase font-bold mb-1">អតិថិជន (Customer)</p>
                      <p className="font-bold text-lg text-slate-800">{result.orderInfo.customer || '-'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 uppercase font-bold mb-1">លេខ PO</p>
                      <p className="font-bold text-blue-600 text-lg">{result.orderInfo.poNumber}</p>
                    </div>
                    <div className="w-full h-px bg-slate-200 my-1" />
                    <div>
                      <p className="text-xs text-slate-500 uppercase font-bold mb-1">ចំនួនសរុប</p>
                      <p className="font-bold text-slate-800">{result.orderInfo.quantity} pcs</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 uppercase font-bold mb-1">ថ្ងៃប្រគល់ (Deadline)</p>
                      <p className="font-bold text-red-600">{formatDate(result.orderInfo.deadline).split(' ')[0] || '-'}</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-700 mb-5 flex items-center gap-2">
                      <LayoutList size={18} className="text-blue-600" /> ដំណើរការផលិតកម្ម (Production Status)
                    </h3>
                    <div className="relative border-l-2 border-slate-200 ml-4 space-y-6 py-2">
                      {STEPS.map((step, index) => {
                        const stepData = result.stepsData?.[index];
                        const isCompleted = stepData?.status === 'completed';
                        const isInProgress = stepData?.status === 'in_progress';
                        const forwardedFromIndex = Number.isInteger(stepData?.fromStepIndex)
                          ? stepData.fromStepIndex
                          : Object.keys(result.stepsData || {}).map((key) => parseInt(key, 10)).find((sourceIndex) => result.stepsData?.[sourceIndex]?.nextStepIndex === index);
                        const forwardedFromStep = Number.isInteger(forwardedFromIndex) ? STEPS[forwardedFromIndex] : null;
                        const forwardedToIndex = Number.isInteger(stepData?.nextStepIndex) ? stepData.nextStepIndex : null;
                        const forwardedToStep = forwardedToIndex !== null ? STEPS[forwardedToIndex] : null;
                        const forwardedToData = forwardedToIndex !== null ? result.stepsData?.[forwardedToIndex] : null;
                        
                        let stepState = 'pending';
                        if (isCompleted) stepState = 'completed';
                        else if (isInProgress) stepState = 'active';
                        else {
                           const isReady = index === (result.orderInfo.startStep || 0) || (index > 0 && result.stepsData?.[index-1]?.status === 'completed');
                           if (isReady && result.orderInfo.status === 'production') stepState = 'ready';
                        }
                        
                        return (
                          <div key={index} className="relative pl-6">
                            <div className={`absolute -left-[9px] top-4 w-4 h-4 rounded-full border-2 bg-white transition-colors duration-300
                              ${stepState === 'completed' ? 'border-green-500 bg-green-500' : 
                                stepState === 'active' || stepState === 'ready' ? 'border-blue-500 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]' : 
                                'border-slate-300'}`} 
                            />
                            <div className={`p-4 rounded-xl border transition-all duration-300 ${
                                stepState === 'completed' ? 'bg-green-50 border-green-200 shadow-sm' :
                                stepState === 'active' || stepState === 'ready' ? 'bg-blue-50 border-blue-200 shadow-md ring-1 ring-blue-500/20' :
                                'bg-slate-50 border-slate-100 opacity-60'
                              }`}>
                              <p className={`font-bold ${
                                stepState === 'completed' ? 'text-green-700' :
                                stepState === 'active' || stepState === 'ready' ? 'text-blue-700' :
                                'text-slate-500'
                              }`}>{step.label}</p>
                              {stepState === 'completed' && stepData?.completedAt && (
                                <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1.5 font-medium">
                                  <CheckCircle size={14} /> បញ្ចប់នៅ {formatDate(stepData.completedAt)}
                                </p>
                              )}
                              {stepState === 'completed' && forwardedToStep && (
                                <p className="text-xs text-amber-700 mt-1.5 font-bold">
                                  បញ្ជូនទៅ: {forwardedToStep.label} · {forwardedToData?.receivedAt ? 'បានទទួល' : 'មិនទាន់ទទួល'}
                                </p>
                              )}
                              {(stepState === 'active' || stepState === 'ready') && (
                                <>
                                  <p className="text-xs text-blue-600 mt-1.5 flex items-center gap-1.5 font-medium">
                                    <Clock size={14} /> កំពុងដំណើរការ (In Progress)
                                  </p>
                                  {forwardedFromStep && <p className="text-xs text-amber-700 mt-1 font-bold">បញ្ជូនពី: {forwardedFromStep.label} · មិនទាន់ទទួល</p>}
                                </>
                              )}
                              {stepState === 'pending' && <p className="text-xs text-slate-500 mt-1.5 font-medium">រង់ចាំដំណើរការ</p>}
                            </div>
                          </div>
                        )
                      })}
                      {result.orderInfo.status === 'pending_operation' && (
                        <div className="relative pl-6">
                          <div className="absolute -left-[9px] top-4 w-4 h-4 rounded-full border-2 bg-white border-blue-500 bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
                          <div className="p-4 rounded-xl border bg-blue-50 border-blue-200 shadow-md">
                            <p className="font-bold text-blue-700">រង់ចាំការអនុម័ត (Pending Approval)</p>
                            <p className="text-xs text-blue-600 mt-1.5 flex items-center gap-1.5 font-medium">
                              <Clock size={14} /> កំពុងរង់ចាំចាត់ចែងការងារចូលផលិតកម្ម...
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Login Screen Component
const LoginScreen = ({ onLogin, authError, onCustomerTrack }) => {
  const [selectedRole, setSelectedRole] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const enabledRoles = getRoleEnabled();
  const loginRoles = Object.values(ROLES).filter((role) => role.id === 'admin' || enabledRoles[role.id] !== false);
  const selectedRoleInfo = loginRoles.find((role) => role.id === selectedRole) || loginRoles[0];

  const submitLogin = () => {
    const ok = onLogin(selectedRoleInfo?.id || 'admin', password);
    if (!ok) {
      setLoginError('Invalid password for selected role.');
      return;
    }
    setLoginError('');
    setPassword('');
  };

  const selectRole = (roleId) => {
    setSelectedRole(roleId);
    setLoginError('');
    setPassword('');
  };

  return (
    <div className="min-h-screen bg-slate-100 relative overflow-hidden font-sans">
      <div className="absolute -top-24 -left-16 h-72 w-72 rounded-full bg-blue-200/70 blur-3xl" />
      <div className="absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-cyan-200/70 blur-3xl" />

      <div className="relative min-h-screen flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-5xl bg-white/95 backdrop-blur rounded-3xl border border-slate-200 shadow-2xl overflow-hidden grid md:grid-cols-[1.05fr_1fr]">
          <section className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 text-white p-10">
            <div>
              <div className="w-16 h-16 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center mb-6">
                <Shirt size={34} />
              </div>
              <h1 className="text-4xl font-extrabold leading-tight">Production Manager</h1>
              <p className="mt-3 text-blue-100 text-sm">Secure access for each department role.</p>
            </div>

            <div className="rounded-2xl bg-white/15 border border-white/20 p-4">
              <p className="text-xs uppercase tracking-widest text-blue-100">Selected Role</p>
              <p className="mt-1 font-bold text-lg">{selectedRoleInfo?.label}</p>
            </div>
          </section>

          <section className="p-6 md:p-10">
            <div className="mb-7">
              <h2 className="text-3xl font-black text-slate-800">Sign In</h2>
              <p className="text-slate-500 mt-1 text-sm">Choose your role and enter password.</p>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-3">Role</label>
              <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-1">
                {loginRoles.map((role) => (
                  <button
                    key={role.id}
                    onClick={() => selectRole(role.id)}
                    className={`w-full p-3 rounded-xl text-sm border-2 transition-all flex items-center gap-3 text-left
                      ${selectedRole === role.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-md'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                  >
                    <div className={`p-2 rounded-full ${selectedRole === role.id ? 'bg-blue-100' : 'bg-slate-100'}`}>
                      <Shield size={18} className={selectedRole === role.id ? 'text-blue-600' : 'text-slate-400'} />
                    </div>
                    <span className="flex-1 font-semibold">{role.label}</span>
                    {selectedRole === role.id && <CheckCircle size={18} className="text-blue-600" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <label className="block text-sm font-bold text-slate-700 mb-2">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && submitLogin()}
                  className="w-full p-3 pr-20 rounded-xl border-2 border-slate-200 focus:border-blue-600 focus:ring-0 outline-none"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {loginError && <p className="text-xs text-red-600 mt-2">{loginError}</p>}
              {authError && <p className="text-xs text-red-600 mt-2">{authError}</p>}
            </div>

            <button
              onClick={submitLogin}
              className="mt-6 w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold text-lg hover:bg-blue-700 shadow-lg hover:shadow-xl transition-all"
            >
              <span className="inline-flex items-center justify-center gap-2">
                <ArrowRight size={16} />
                Login
              </span>
            </button>

            <p className="mt-3 text-center text-xs font-medium text-slate-400">
              This device will remember the selected role until you tap Logout.
            </p>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-400">&copy; 2024 T-Shirt Factory System</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

// T-Shirt SVG Component
const TShirtMockup = ({ uploadedImage, color }) => {
  if (uploadedImage) {
    return (
      <div className="relative w-full h-full flex items-center justify-center">
        <img src={uploadedImage} className="max-h-full max-w-full object-contain p-2" crossOrigin="anonymous" />
      </div>
    );
  }

  // System SVG (Simplified)
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg viewBox="0 0 240 300" className="w-full h-full drop-shadow-lg" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
        <path d="M75,50 L95,70 L115,50 L200,50 L220,100 L180,120 L180,280 L60,280 L60,120 L20,100 L40,50 Z" fill={color || '#FFFFFF'} stroke="#333" strokeWidth="2" />
        <path d="M95,50 Q120,80 145,50" fill="none" stroke="#333" strokeWidth="2" />
        <line x1="60" y1="120" x2="60" y2="280" stroke="none" />
        <line x1="180" y1="120" x2="180" y2="280" stroke="none" />
      </svg>
    </div>
  );
};

export default function App() {
  const [persistedRoleSession] = useState(() => getPersistedRoleSession());
  const [telegramConfig, setTelegramConfig] = useState({
    enabled: true,
    botToken: '8758472072:AAFu4RY9qCUCu7YjTMVYZY4622--lHWswvo',
    defaultChatId: '886119797',
    useProxy: false,
    proxyUrl: '',
    scheduleEnabled: false,
    scheduleTime: '17:00',
    lastScheduledDate: '',
  });
  const [savingTelegramSettings, setSavingTelegramSettings] = useState(false);
  const [testingTelegramConnection, setTestingTelegramConnection] = useState(false);
  const [isListeningDescription, setIsListeningDescription] = useState(false);
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(persistedRoleSession.isLoggedIn);
  const [currentRole, setCurrentRole] = useState(persistedRoleSession.currentRole);
  const [saving, setSaving] = useState(false);
  const [savedOrders, setSavedOrders] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [backupImporting, setBackupImporting] = useState(false);
  const [notification, setNotification] = useState(null);
  const [viewMode, setViewMode] = useState('list');
  const [listFilter, setListFilter] = useState(persistedRoleSession.listFilter);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [rolePasswords, setRolePasswords] = useState(() => getRolePasswords());
  const [roleEnabled, setRoleEnabled] = useState(() => getRoleEnabled());

  // Printing & Modal States
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isCustomerPortal, setIsCustomerPortal] = useState(false);
  const contentRef = useRef(null);
  const [receiveModal, setReceiveModal] = useState({ show: false, order: null, stepIndex: null, quantity: 0, sizes: {} });
  const [confirmDialog, setConfirmDialog] = useState({ ...EMPTY_CONFIRM_DIALOG });
  // Operation Approve Modal
  const [approveModal, setApproveModal] = useState({ show: false, order: null, startStep: 0 });
  const [showScanner, setShowScanner] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const desktopSearchInputRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const notificationTimeoutRef = useRef(null);
  const previousReadyTaskKeysRef = useRef(new Set());
  const hasInitializedReadyTasksRef = useRef(false);
  const telegramProxyWarmupPromiseRef = useRef(null);
  const migratedLegacyUidsRef = useRef(new Set());
  const qrScannerRef = useRef(null);
  const qrScannerClosingRef = useRef(false);
  const backupFileInputRef = useRef(null);
  const voiceRecognitionRef = useRef(null);
  const descriptionTextareaRef = useRef(null);
  const closeConfirmDialog = () => setConfirmDialog({ ...EMPTY_CONFIRM_DIALOG });

  const recordAuditLog = async (action, poNumber = '', details = '') => {
    try {
      await addDoc(auditLogsCollectionRef, sanitizeForFirestore({
        action,
        poNumber: poNumber || '',
        details: details || '',
        role: currentRole.id,
        timestamp: new Date().toISOString(),
      }));
    } catch (error) {
      console.warn('Audit log failed:', error);
    }
  };

  const recordAuditChanges = async (poNumber, changes) => {
    if (!changes.length) return;
    await Promise.all(changes.map((change) => recordAuditLog(
      'EDIT_FIELD',
      poNumber,
      `${change.path}: ${String(change.from)} → ${String(change.to)}`
    )));
  };

  const downloadJsonFile = (filename, data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const toggleDescriptionVoiceInput = () => {
    if (isListeningDescription) {
      voiceRecognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      descriptionTextareaRef.current?.focus();
      showNotification('សូមចុច Microphone លើ keyboard របស់ iPhone ដើម្បីនិយាយជំនួស។', 'warning');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'km-KH';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setIsListeningDescription(true);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        setSpecs((prev) => ({
          ...prev,
          description: prev.description ? `${prev.description.trim()} ${transcript}` : transcript,
        }));
      }
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted' && event.error !== 'no-speech') {
        showNotification(`Voice typing មិនបានសម្រេច: ${event.error}`, 'error');
      }
      setIsListeningDescription(false);
    };
    recognition.onend = () => {
      setIsListeningDescription(false);
      voiceRecognitionRef.current = null;
    };
    voiceRecognitionRef.current = recognition;
    recognition.start();
  };

  const getPreferredSearchInput = () => {
    if (typeof window === 'undefined') {
      return mobileSearchInputRef.current || desktopSearchInputRef.current;
    }

    const prefersMobileLayout = window.matchMedia('(max-width: 767px)').matches;
    return prefersMobileLayout
      ? mobileSearchInputRef.current || desktopSearchInputRef.current
      : desktopSearchInputRef.current || mobileSearchInputRef.current;
  };

  const focusSearchInput = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
      return;
    }

    getPreferredSearchInput()?.focus({ preventScroll: true });
  };

  const warmTelegramProxy = async () => {
    if (!TELEGRAM_PROXY_URL) return false;
    if (telegramProxyWarmupPromiseRef.current) {
      return telegramProxyWarmupPromiseRef.current;
    }

    const healthUrl = getTelegramHealthUrl(TELEGRAM_PROXY_URL);
    if (!healthUrl) return false;

    const warmupPromise = (async () => {
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          const response = await fetch(healthUrl, {
            method: 'GET',
            cache: 'no-store',
            mode: 'cors',
          });

          if (response.ok) {
            return true;
          }
        } catch (error) {
          console.error('Telegram proxy warm-up failed:', error);
        }

        if (attempt < 2) {
          await wait(4000);
        }
      }

      return false;
    })();

    telegramProxyWarmupPromiseRef.current = warmupPromise;
    const isReady = await warmupPromise;

    if (!isReady) {
      telegramProxyWarmupPromiseRef.current = null;
    }

    return isReady;
  };

  const [orderInfo, setOrderInfo] = useState({
    customer: '', phone: '', date: new Date().toISOString().split('T')[0],
    deadline: '', poNumber: '',
    quantity: 0,
    status: 'pending_operation',
    startStep: 0,
    sleeveTypes: { ...DEFAULT_SLEEVE_TYPES },
    sizes: {
      male: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
      female: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
      kids_male: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 },
      kids_female: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 }
    },
    customItems: [{ name: '', quantity: 0 }]
  });

  const [stepsData, setStepsData] = useState({});
  const [specs, setSpecs] = useState({ ...DEFAULT_SPECS });

  const [imageCount, setImageCount] = useState(1);
  const [uploadedImages, setUploadedImages] = useState(Array(1).fill(null));
  const [mockupMode] = useState('svg');

  const isAdmin = currentRole.id === 'admin';
  const isOperation = currentRole.id === 'operation';
  const isFollowUp = currentRole.id === 'follow_up';

  // --- Inject scripts for PDF and QR Code ---
  useEffect(() => {
    const scriptPDF = document.createElement('script');
    scriptPDF.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
    scriptPDF.async = true;
    document.body.appendChild(scriptPDF);

    const scriptQR = document.createElement('script');
    scriptQR.src = "https://unpkg.com/html5-qrcode";
    scriptQR.async = true;
    document.body.appendChild(scriptQR);

    return () => {
      if (document.body.contains(scriptPDF)) document.body.removeChild(scriptPDF);
      if (document.body.contains(scriptQR)) document.body.removeChild(scriptQR);
    }
  }, []);

  useEffect(() => {
    if (!TELEGRAM_PROXY_URL) return;
    void warmTelegramProxy();
  }, []);

  // --- Auth & Data Loading ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (globalThis.__initial_auth_token) {
          await signInWithCustomToken(auth, globalThis.__initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
        setAuthError('');
      } catch (error) {
        console.error('Firebase auth failed:', error);
        const message = error?.message || 'Firebase sign-in failed. Check internet or authorized domains.';
        setAuthError(message);
        showNotification(`Firebase sign-in failed: ${message}`, 'error');
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !TELEGRAM_PROXY_URL) return;
    void warmTelegramProxy();
  }, [isLoggedIn, currentRole.id]);

  useEffect(() => {
    if (!user?.uid) return;
    if (migratedLegacyUidsRef.current.has(user.uid)) return;

    migratedLegacyUidsRef.current.add(user.uid);

    const migrateLegacyOrders = async () => {
      try {
        const legacyOrdersRef = getLegacyOrdersCollectionRef(user.uid);
        const [legacySnapshot, sharedSnapshot] = await Promise.all([
          getDocs(legacyOrdersRef),
          getDocs(sharedOrdersCollectionRef),
        ]);

        if (legacySnapshot.empty) return;

        const sharedIds = new Set(sharedSnapshot.docs.map((snapshotDoc) => snapshotDoc.id));
        const legacyOrdersToCopy = legacySnapshot.docs.filter((snapshotDoc) => !sharedIds.has(snapshotDoc.id));

        if (!legacyOrdersToCopy.length) return;

        await Promise.all(
          legacyOrdersToCopy.map((snapshotDoc) =>
            setDoc(getSharedOrderDocRef(snapshotDoc.id), snapshotDoc.data(), { merge: true })
          )
        );

        showNotification(`Migrated ${legacyOrdersToCopy.length} old order(s) to the shared database.`, 'info');
      } catch (error) {
        console.error('Legacy order migration failed:', error);
      }
    };

    void migrateLegacyOrders();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    // ប្រើ safeAppId ដើម្បីការពារកុំអោយ Error
    const q = query(sharedOrdersCollectionRef);
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const orders = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(order => !order.id.startsWith('_config_'));
      orders.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
      setSavedOrders(orders);

      const currentActiveOrder = orders.find(o => o.orderInfo.poNumber === orderInfo.poNumber);
      if (currentActiveOrder && viewMode === 'form') {
        setStepsData(currentActiveOrder.stepsData || {});
        if (currentActiveOrder.orderInfo) {
          setOrderInfo(prev => ({
            ...prev,
            status: currentActiveOrder.orderInfo.status,
            startStep: currentActiveOrder.orderInfo.startStep || 0
          }));
        }
      }
    }, (error) => {
      console.error("Error fetching:", error);
      if (error?.code === 'permission-denied') {
        showNotification(`Read blocked by Firestore rules (permission-denied). path=${sharedOrdersCollectionPath}`, 'error');
      } else {
        showNotification(`Database read failed: ${error?.message || 'Unknown error'}`, 'error');
      }
    });
    return () => unsubscribe();
  }, [user, orderInfo.poNumber, viewMode]);

  useEffect(() => {
    if (!user) return undefined;

    const unsubscribe = onSnapshot(roleLoginConfigDocRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() || {};
      if (data.passwords && typeof data.passwords === 'object') {
        const nextPasswords = { ...DEFAULT_ROLE_PASSWORDS, ...data.passwords };
        setRolePasswords(nextPasswords);
        persistRolePasswords(nextPasswords);
      }
      if (data.enabled && typeof data.enabled === 'object') {
        const nextEnabled = { ...DEFAULT_ROLE_ENABLED, ...data.enabled, admin: true };
        setRoleEnabled(nextEnabled);
        persistRoleEnabled(nextEnabled);
      }
    }, (error) => {
      console.warn('Role login settings sync failed:', error);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user || !isAdmin) {
      setAuditLogs([]);
      return undefined;
    }

    const unsubscribe = onSnapshot(query(auditLogsCollectionRef), (snapshot) => {
      const logs = snapshot.docs.map((logDoc) => ({ id: logDoc.id, ...logDoc.data() }));
      logs.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
      setAuditLogs(logs.slice(0, 200));
    }, (error) => {
      console.warn('Audit log read failed:', error);
    });

    return () => unsubscribe();
  }, [user, isAdmin]);

  useEffect(() => {
    let total = 0;
    if (orderInfo.sizes.male) total += Object.values(orderInfo.sizes.male).reduce((a, b) => a + (parseInt(b) || 0), 0);
    if (orderInfo.sizes.female) total += Object.values(orderInfo.sizes.female).reduce((a, b) => a + (parseInt(b) || 0), 0);
    if (orderInfo.sizes.kids_male) total += Object.values(orderInfo.sizes.kids_male).reduce((a, b) => a + (parseInt(b) || 0), 0);
    if (orderInfo.sizes.kids_female) total += Object.values(orderInfo.sizes.kids_female).reduce((a, b) => a + (parseInt(b) || 0), 0);
    if (orderInfo.customItems) {
      total += orderInfo.customItems.reduce((a, b) => a + (parseInt(b.quantity) || 0), 0);
    }
    setOrderInfo(prev => ({ ...prev, quantity: total }));
  }, [orderInfo.sizes, orderInfo.customItems]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(telegramConfigDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setTelegramConfig((prev) => ({
          ...prev,
          ...data,
        }));
      } else {
        // Fallback to env
        setTelegramConfig((prev) => ({
          ...prev,
          botToken: '8758472072:AAFu4RY9qCUCu7YjTMVYZY4622--lHWswvo',
          defaultChatId: '886119797',
          proxyUrl: typeof import.meta !== 'undefined' && import.meta.env?.VITE_TELEGRAM_PROXY_URL ? String(import.meta.env.VITE_TELEGRAM_PROXY_URL).trim() : '',
          enabled: true,
          useProxy: typeof import.meta !== 'undefined' && !!import.meta.env?.VITE_TELEGRAM_PROXY_URL,
          scheduleEnabled: false,
          scheduleTime: '17:00',
          lastScheduledDate: '',
        }));
      }
    });
    return () => unsubscribe();
  }, [user]);

  const handleSaveTelegramSettings = async () => {
    setSavingTelegramSettings(true);
    try {
      await setDoc(telegramConfigDocRef, sanitizeForFirestore({
        enabled: Boolean(telegramConfig.enabled),
        botToken: telegramConfig.botToken || '',
        defaultChatId: telegramConfig.defaultChatId || '',
        useProxy: Boolean(telegramConfig.useProxy),
        proxyUrl: telegramConfig.proxyUrl || '',
        scheduleEnabled: Boolean(telegramConfig.scheduleEnabled),
        scheduleTime: telegramConfig.scheduleTime || '17:00',
        lastScheduledDate: '', // Clear it so user can test the schedule immediately
        updatedAt: new Date().toISOString(),
      }));
      showNotification('ការកំណត់ Telegram ត្រូវបានរក្សាទុកដោយជោគជ័យ!', 'success');
    } catch (error) {
      console.error('Failed to save Telegram settings:', error);
      showNotification('រក្សាទុកការកំណត់ Telegram មិនបានសម្រេចទេ!', 'error');
    } finally {
      setSavingTelegramSettings(false);
    }
  };

  const handleTestTelegramConnection = async () => {
    if (testingTelegramConnection) return;
    setTestingTelegramConnection(true);
    try {
      const targetChatId = telegramConfig.defaultChatId;
      if (!targetChatId) {
        showNotification('សូមបញ្ចូល Chat ID លំនាំដើមដើម្បីធ្វើតេស្ត!', 'warning');
        setTestingTelegramConnection(false);
        return;
      }

      const testMessage = `🔔 <b>សាកល្បងការតភ្ជាប់ប្រព័ន្ធ Telegram (Test Connection)</b>\n━━━━━━━━━━━━━━━━━━━━\n✨ ម៉ោងតេស្ត៖ ${new Date().toLocaleTimeString()}\n\n✅ ការតភ្ជាប់ប្រព័ន្ធដំណើរការបានជោគជ័យ!`;

      await sendTelegramNotification(testMessage, { chatId: targetChatId, forceSend: true });
      showNotification('សារតេស្តត្រូវបានផ្ញើទៅ Telegram ហើយ!', 'success');
    } catch (error) {
      console.error('Test Telegram alert failed:', error);
      showNotification('ផ្ញើសារតេស្តបរាជ័យ! សូមពិនិត្យមើល Token ឬ Chat ID សារជាថ្មី។', 'error');
    } finally {
      setTestingTelegramConnection(false);
    }
  };

  const stopScanner = async () => {
    const scanner = qrScannerRef.current;
    qrScannerRef.current = null;
    if (!scanner) return;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch (error) {
      console.error('Failed to stop QR scanner.', error);
    }

    try {
      await scanner.clear();
    } catch (error) {
      console.error('Failed to clear QR scanner.', error);
    }
  };

  useEffect(() => {
    if (!showScanner) {
      void stopScanner();
      return undefined;
    }

    let cancelled = false;

    const startScanner = async () => {
      if (!window.Html5Qrcode) {
        showNotification('QR scanner is still loading. Please try again.', 'warning');
        setShowScanner(false);
        return;
      }

      const readerElement = document.getElementById('reader');
      if (readerElement) {
        readerElement.innerHTML = '';
      }

      const scanner = new window.Html5Qrcode('reader');
      qrScannerRef.current = scanner;

      const handleScanSuccess = async (decodedText) => {
        if (cancelled || qrScannerClosingRef.current) return;

        qrScannerClosingRef.current = true;
        const normalizedText = String(decodedText || '').trim();

        await stopScanner();

        if (cancelled) {
          qrScannerClosingRef.current = false;
          return;
        }

        setShowScanner(false);
        if (!normalizedText) {
          qrScannerClosingRef.current = false;
          return;
        }

        setSearchTerm(normalizedText);
        const loweredText = normalizedText.toLowerCase();
        const matchedOrders = savedOrders.filter((order) => {
          const customer = String(order.orderInfo.customer || '').toLowerCase();
          const poNumber = String(order.orderInfo.poNumber || '').trim().toLowerCase();
          return customer.includes(loweredText) || poNumber.includes(loweredText);
        });
        const exactMatch = matchedOrders.find(
          (order) => String(order.orderInfo.poNumber || '').trim().toLowerCase() === loweredText
        );
        const matchedOrder = exactMatch || (matchedOrders.length === 1 ? matchedOrders[0] : null);

        if (matchedOrder) {
          handleLoad(matchedOrder);
          showNotification(`Opened order ${matchedOrder.orderInfo.poNumber}`, 'success');
        } else {
          setViewMode('list');
          showNotification(`Scanned: ${normalizedText}`, 'success');
          window.setTimeout(() => focusSearchInput(), 120);
        }

        qrScannerClosingRef.current = false;
      };

      const scannerConfig = {
        fps: 10,
        qrbox: { width: 220, height: 220 },
        aspectRatio: 1,
        rememberLastUsedCamera: true,
      };

      const startWithCamera = (cameraConfig) =>
        scanner.start(cameraConfig, scannerConfig, handleScanSuccess, () => { });

      try {
        await startWithCamera({ facingMode: { exact: 'environment' } });
      } catch (environmentError) {
        try {
          await startWithCamera({ facingMode: 'environment' });
        } catch (fallbackError) {
          try {
            const cameras = await window.Html5Qrcode.getCameras();
            if (!cameras?.length) throw fallbackError;

            const preferredCamera =
              cameras.find((camera) => /back|rear|environment/i.test(camera.label))
              || cameras[0];

            await startWithCamera(preferredCamera.id);
          } catch (cameraError) {
            console.error('QR scanner failed to start:', cameraError || fallbackError || environmentError);
            showNotification('Unable to open camera. Please allow camera access and try again.', 'error');
            setShowScanner(false);
          }
        }
      }
    };

    const timerId = window.setTimeout(() => {
      void startScanner();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      void stopScanner();
    };
  }, [showScanner, savedOrders]);

  // --- Scanner Logic ---
  useEffect(() => {
    let html5QrcodeScanner;
    if (globalThis.__tapavUseLegacyScanner === true && showScanner) {
      setTimeout(() => {
        html5QrcodeScanner = new window.Html5QrcodeScanner(
          "reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false
        );
        html5QrcodeScanner.render((decodedText) => {
          setSearchTerm(decodedText);
          setShowScanner(false);
          showNotification(`បានស្កេន: ${decodedText}`, "success");
          html5QrcodeScanner.clear();
        }, () => { });
      }, 100);
    }
    return () => {
      if (html5QrcodeScanner) html5QrcodeScanner.clear().catch(error => console.error("Failed to clear html5QrcodeScanner. ", error));
    };
  }, [showScanner]);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const previousOverflow = document.body.style.overflow;
    const closeDrawerOnEscape = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    const closeDrawerOnDesktop = () => {
      if (window.innerWidth >= 768) setMobileNavOpen(false);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeDrawerOnEscape);
    window.addEventListener('resize', closeDrawerOnDesktop);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeDrawerOnEscape);
      window.removeEventListener('resize', closeDrawerOnDesktop);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [viewMode, listFilter]);

  // --- Handlers ---
  const handleLogin = (roleId, password) => {
    const newRole = Object.values(ROLES).find(r => r.id === roleId);
    if (!newRole) return false;

    const rolePasswords = getRolePasswords();
    const enabledRoles = getRoleEnabled();
    if (newRole.id !== 'admin' && enabledRoles[newRole.id] === false) {
      return false;
    }

    const expectedPassword = String(rolePasswords[newRole.id] ?? '');
    if (String(password ?? '') !== expectedPassword) {
      return false;
    }

    setCurrentRole(newRole);
    setIsLoggedIn(true);
    setListFilter(getDefaultListFilterForRole(newRole.id));
    persistRoleSession(newRole.id);
    setViewMode('list');
    showNotification(`សូមស្វាគមន៍, ${newRole.label}`, 'success');
    return true;
  };

  const handleLogout = () => {
    setShowScanner(false);
    setMobileNavOpen(false);
    setSearchTerm('');
    setIsLoggedIn(false);
    setCurrentRole(ROLES.ADMIN);
    persistRoleSession('');
    setListFilter('all');
    setViewMode('list');
  };

  const updateRolePassword = (roleId, password) => {
    if (!isAdmin) return;
    const nextPasswords = { ...rolePasswords, [roleId]: password };
    setRolePasswords(nextPasswords);
    persistRolePasswords(nextPasswords);
    void setDoc(roleLoginConfigDocRef, {
      passwords: nextPasswords,
      updatedAt: new Date().toISOString(),
      updatedBy: currentRole.id,
    }, { merge: true }).catch((error) => {
      console.warn('Role password sync failed:', error);
    });
  };

  const updateRoleEnabled = (roleId, enabled) => {
    if (!isAdmin || roleId === 'admin') return;
    const nextEnabled = { ...roleEnabled, [roleId]: enabled, admin: true };
    setRoleEnabled(nextEnabled);
    persistRoleEnabled(nextEnabled);
    void setDoc(roleLoginConfigDocRef, {
      enabled: nextEnabled,
      updatedAt: new Date().toISOString(),
      updatedBy: currentRole.id,
    }, { merge: true }).catch((error) => {
      console.warn('Role availability sync failed:', error);
    });
  };

  const resetRoleLogins = () => {
    if (!isAdmin) return;
    setRolePasswords(DEFAULT_ROLE_PASSWORDS);
    setRoleEnabled(DEFAULT_ROLE_ENABLED);
    persistRolePasswords(DEFAULT_ROLE_PASSWORDS);
    persistRoleEnabled(DEFAULT_ROLE_ENABLED);
    void setDoc(roleLoginConfigDocRef, {
      passwords: DEFAULT_ROLE_PASSWORDS,
      enabled: DEFAULT_ROLE_ENABLED,
      updatedAt: new Date().toISOString(),
      updatedBy: currentRole.id,
    }, { merge: true }).catch((error) => {
      console.warn('Role login reset sync failed:', error);
    });
    showNotification('Role login settings reset.', 'success');
  };

  const handleDownloadPDF = async () => {
    if (!window.html2pdf) {
      showNotification("PDF generator is still loading. Please try again.", "warning");
      return;
    }

    setIsGeneratingPDF(true);
    try {
      // Ensure Khmer web font is loaded before html2canvas captures content.
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );

      const element = contentRef.current;
      const filename = `${orderInfo.poNumber}_${orderInfo.customer}.pdf`;
      const opt = {
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        pagebreak: { mode: ['css'] },
      };

      const pdf = await window.html2pdf().set({
        ...opt,
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
      }).from(element).toPdf().get('pdf');
      while (pdf.internal.getNumberOfPages() > 1) {
        pdf.deletePage(pdf.internal.getNumberOfPages());
      }
      pdf.save(filename);
      showNotification("Downloaded PDF successfully.", "success");
    } catch (err) {
      console.error(err);
      showNotification("Failed to generate PDF.", "error");
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handleDownloadJPG = async () => {
    if (!window.html2pdf) {
      showNotification("JPG generator is still loading. Please try again.", "warning");
      return;
    }

    setIsGeneratingPDF(true);
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const canvas = await window.html2pdf()
        .set({ html2canvas: { scale: 3, useCORS: true, backgroundColor: '#ffffff' } })
        .from(contentRef.current)
        .toCanvas()
        .get('canvas');
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/jpeg', 0.98);
      link.download = `${orderInfo.poNumber}_${orderInfo.customer || 'production-ticket'}-high.jpg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotification("Downloaded High JPG successfully.", "success");
    } catch (error) {
      console.error('JPG generation failed:', error);
      showNotification("Failed to generate JPG.", "error");
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const showNotification = (msg, type = 'success') => {
    if (notificationTimeoutRef.current) {
      window.clearTimeout(notificationTimeoutRef.current);
    }
    setNotification({ msg, type });
    notificationTimeoutRef.current = window.setTimeout(() => {
      setNotification(null);
      notificationTimeoutRef.current = null;
    }, 3000);
  };

  const sendTelegramNotification = async (text, { chatId, photo = null, forceSend = false } = {}) => {
    if (!telegramConfig.enabled && !forceSend) return;
    if (!text) return;

    const botToken = telegramConfig.botToken?.trim();
    const defaultChatId = chatId || telegramConfig.defaultChatId?.trim();
    const useProxy = telegramConfig.useProxy;
    const proxyUrl = telegramConfig.proxyUrl || TELEGRAM_PROXY_URL;

    if (useProxy && proxyUrl) {
      await warmTelegramProxy();
      const payload = { text };
      if (defaultChatId) payload.chat_id = String(defaultChatId);
      if (photo) payload.photo = photo;

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          const response = await fetch(proxyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            keepalive: true,
            mode: 'cors',
          });
          const result = await response.json().catch(() => null);

          if (response.ok && (!result || result.ok !== false)) {
            return;
          }

          console.error('Telegram proxy notification failed:', result?.error || response.statusText);
        } catch (error) {
          console.error('Telegram proxy notification failed:', error);
        }

        if (attempt < 3) {
          await wait(3000);
        }
      }
    } else if (botToken && defaultChatId) {
      if (photo) {
        const apiUrl = `https://api.telegram.org/bot${botToken}/sendPhoto`;
        try {
          let contentType = 'image/jpeg';
          const match = photo.match(/^data:(image\/[a-zA-Z+-.]+);base64,/);
          if (match) {
            contentType = match[1];
          }
          const photoBlob = base64ToBlob(photo, contentType);
          const formData = new FormData();
          formData.append('chat_id', String(defaultChatId));
          formData.append('photo', photoBlob, 'product.jpg');
          const truncatedCaption = text.length > 1024 ? text.substring(0, 1021) + '...' : text;
          formData.append('caption', truncatedCaption);
          formData.append('parse_mode', 'HTML');

          const response = await fetch(apiUrl, {
            method: 'POST',
            body: formData,
            keepalive: true,
            mode: 'cors',
          });
          const result = await response.json().catch(() => null);

          if (response.ok && result?.ok) {
            if (text.length > 1024) {
              const textApiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
              await fetch(textApiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chat_id: String(defaultChatId),
                  text: text,
                  parse_mode: 'HTML',
                }),
                keepalive: true,
                mode: 'cors',
              });
            }
            return;
          }
          console.error('Telegram direct photo notification failed:', result?.description || response.statusText);
        } catch (error) {
          console.error('Telegram direct photo notification failed:', error);
        }
      } else {
        const apiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
        const payload = {
          chat_id: String(defaultChatId),
          text: text,
          parse_mode: 'HTML',
        };

        for (let attempt = 1; attempt <= 3; attempt += 1) {
          try {
            const response = await fetch(apiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              keepalive: true,
              mode: 'cors',
            });
            const result = await response.json().catch(() => null);

            if (response.ok && result?.ok) {
              return;
            }

            console.error('Telegram direct text notification failed:', result?.description || response.statusText);
          } catch (error) {
            console.error('Telegram direct text notification failed:', error);
          }

          if (attempt < 3) {
            await wait(3000);
          }
        }
      }
    }
  };

  const sendTelegramToRoles = async (roleIds, text, photo = null) => {
    // ផ្ញើសារទៅកាន់ Telegram Chat ID លំនាំដើមតែមួយប៉ុណ្ណោះ
    await sendTelegramNotification(text, { photo });
  };

  const TELEGRAM_EVENT_META = {
    'Order Saved': { emoji: '📥', title: 'បានរក្សាទុកអូដឺរ' },
    'Order Approved to Production': { emoji: '🚀', title: 'បញ្ជូនការងារទៅផលិតកម្ម' },
    'Step Received': { emoji: '📬', title: 'បានទទួលការងារ' },
    'Step Completed': { emoji: '✅', title: 'បានបញ្ចប់ការងារ' },
  };

  const buildOrderTelegramMessage = ({
    event,
    poNumber,
    customer,
    quantity,
    role,
    stepLabel,
    note,
  }) => {
    const eventMeta = TELEGRAM_EVENT_META[event] || { emoji: '📣', title: event || 'សេចក្តីជូនដំណឹង' };
    const roleLabel =
      Object.values(ROLES).find((r) => r.id === role)?.label?.split(' (')[0] || role || '-';
    const timeText = new Date().toLocaleString('km-KH', { hour12: false });

    const lines = [
      `${eventMeta.emoji} ${eventMeta.title}`,
      '━━━━━━━━━━━━━━━━━━',
      `📌 លេខ PO៖ ${poNumber || '-'}`,
      `👤 អតិថិជន៖ ${customer || '-'}`,
      `🔢 ចំនួន៖ ${quantity ?? '-'} pcs`,
      `👷 តួនាទី៖ ${roleLabel}`,
      stepLabel ? `🧭 ជំហាន៖ ${stepLabel}` : '',
      note ? `📝 ចំណាំ៖ ${note}` : '',
      `🕒 ពេលវេលា៖ ${timeText}`,
    ].filter(Boolean);
    return lines.join('\n');
  };
  const hasPermission = (stepIndex) => {
    if (currentRole.id === 'admin' || currentRole.id === 'operation') return false;
    return currentRole.permissions.includes(stepIndex);
  };

  // --- OPERATION: Approve Order Logic ---
  const openApproveModal = (order) => {
    setApproveModal({ show: true, order, startStep: 0 });
  };

  const confirmApproveOrder = async () => {
    const { order, startStep } = approveModal;
    if (!user || !order) return;

    try {
      const updatedOrderInfo = {
        ...order.orderInfo,
        status: 'production',
        startStep: parseInt(startStep)
      };

      await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), {
        ...order,
        orderInfo: updatedOrderInfo
      }, { merge: true });

      if (orderInfo.poNumber === order.orderInfo.poNumber) {
        setOrderInfo(updatedOrderInfo);
      }

      setApproveModal({ show: false, order: null, startStep: 0 });
      const startRoleId = STEPS[parseInt(startStep)]?.role;
      void sendTelegramToRoles(
        [currentRole.id, startRoleId],
        buildOrderTelegramMessage({
          event: 'Order Approved to Production',
          poNumber: updatedOrderInfo.poNumber,
          customer: updatedOrderInfo.customer,
          quantity: updatedOrderInfo.quantity,
          role: currentRole.id,
          note: `ចាប់ផ្តើមពីជំហាន ${parseInt(startStep) + 1}`,
        }),
        order.uploadedImages?.[0] || null
      );
      showNotification("Order បានអនុម័ត និងបញ្ជូនទៅផ្នែកផលិត!", 'success');
    } catch (error) {
      console.error(error);
      showNotification("បរាជ័យក្នុងការអនុម័ត", 'error');
    }
  };

  // --- WORKFLOW LOGIC ---
  const isStepReady = (stepIndex, sData, startStep = 0) => {
    if (stepIndex < startStep) return false;
    if (stepIndex === startStep) return true;
    return Object.values(sData).some((step) => (
      step?.status === 'completed' &&
      Number.isInteger(step?.nextStepIndex) &&
      step.nextStepIndex === stepIndex
    ));
  };

  const getPendingReceiveUndo = (order) => {
    const sData = order?.stepsData || {};
    const entry = Object.entries(sData).find(([, step]) => step?.receiveUndoRequest?.status === 'pending');
    return entry ? { stepIndex: Number(entry[0]), request: entry[1].receiveUndoRequest } : null;
  };

  const filteredOrders = savedOrders.filter(order => {
    const matchesSearch = order.orderInfo.customer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.orderInfo.poNumber.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (dateFilter && order.orderInfo.deadline !== dateFilter) return false;

    const deliveryStepIndex = STEPS.length - 1;
    const isCompletedOrder = order?.orderInfo?.status === 'completed' || order?.stepsData?.[deliveryStepIndex]?.status === 'completed';
    if (listFilter !== 'history' && isCompletedOrder) return false;

    const status = order.orderInfo.status || 'pending_operation';
    const sData = order.stepsData || {};
    const startStep = order.orderInfo.startStep || 0;

    if (isAdmin || isOperation || isFollowUp) {
      if (listFilter === 'my_tasks' && isOperation) return status === 'pending_operation';
      if (listFilter === 'history' && isOperation) return status === 'production';
      return true;
    }

    if (status !== 'production') return false;

    if (listFilter === 'my_tasks') {
      return STEPS.some((step, index) => {
        const isMyRole = currentRole.permissions.includes(index);
        const isPending = !sData[index] || sData[index].status === 'pending';
        const ready = isStepReady(index, sData, startStep);
        const isInProgress = sData[index] && sData[index].status === 'in_progress';
        return isMyRole && ((isPending && ready) || isInProgress);
      });
    }

    if (listFilter === 'history') {
      return STEPS.some((step, index) => {
        const isMyRole = currentRole.permissions.includes(index);
        const isCompleted = sData[index]?.status === 'completed';
        return isMyRole && isCompleted;
      });
    }

    return true;
  });

  const reportOrders = savedOrders;

  const getOrderSizeSummary = (order) => {
    const sizes = order?.orderInfo?.sizes || {};
    return Object.entries(sizes)
      .flatMap(([category, sizeMap]) =>
        Object.entries(sizeMap || {})
          .filter(([, value]) => (parseInt(value) || 0) > 0)
          .map(([size, value]) => `${category} ${size}: ${value}`)
      )
      .join('; ');
  };

  const getReportStatusLabel = (order) => {
    const orderStatus = order?.orderInfo?.status || 'pending_operation';
    if (orderStatus === 'pending_operation') return 'រង់ចាំ Operation';

    const sData = order?.stepsData || {};
    let latestStepIndex = -1;

    Object.keys(sData).forEach((key) => {
      const parsedIndex = parseInt(key, 10);
      if (Number.isFinite(parsedIndex) && parsedIndex > latestStepIndex) {
        latestStepIndex = parsedIndex;
      }
    });

    if (latestStepIndex === -1) return 'កំពុងផលិត';

    const latestStep = sData[latestStepIndex] || {};
    const stepLabel = STEPS[latestStepIndex]?.label || `Step ${latestStepIndex + 1}`;

    if (latestStep.status === 'completed') return `បានបញ្ចប់: ${stepLabel}`;
    if (latestStep.status === 'in_progress') return `កំពុងធ្វើ: ${stepLabel}`;
    return `ដល់: ${stepLabel}`;
  };

  const buildRemainingWorkTelegramMessage = (orders = []) => {
    const activeOrders = orders.filter((order) => !isOrderCompleted(order));
    const overdueOrders = activeOrders.filter((order) => getDeadlineMeta(order).tone === 'overdue');
    const dueSoonOrders = activeOrders.filter((order) => ['today', 'soon'].includes(getDeadlineMeta(order).tone));
    const totalQuantity = activeOrders.reduce((total, order) => total + (parseInt(order?.orderInfo?.quantity) || 0), 0);
    const timeText = new Date().toLocaleString('km-KH', { hour12: false });
    const previewOrders = activeOrders.slice(0, 20);

    const lines = [
      '📣 ការងារដែលនៅសល់',
      '━━━━━━━━━━━━━━━━━━━━',
      `🧾 Order នៅសល់: ${activeOrders.length}`,
      `👕 Qty សរុប: ${totalQuantity} pcs`,
      `🚨 ហួស deadline: ${overdueOrders.length}`,
      `⚠️ ជិតដល់ deadline: ${dueSoonOrders.length}`,
      `🕒 ពេលផ្ញើ: ${timeText}`,
      '',
      'បញ្ជីការងារ:',
    ];

    if (!previewOrders.length) {
      lines.push('✅ មិនមានការងារនៅសល់ទេ');
      return lines.join('\n');
    }

    previewOrders.forEach((order, index) => {
      const deadlineMeta = getDeadlineMeta(order);
      lines.push(
        `${index + 1}. ${order?.orderInfo?.poNumber || '-'} | ${order?.orderInfo?.customer || '-'} | ${order?.orderInfo?.quantity || 0} pcs`,
        `   Deadline: ${order?.orderInfo?.deadline || '-'} (${deadlineMeta.label})`,
        `   Status: ${getReportStatusLabel(order)}`
      );
    });

    if (activeOrders.length > previewOrders.length) {
      lines.push('', `+${activeOrders.length - previewOrders.length} orders ផ្សេងទៀត...`);
    }

    return lines.join('\n');
  };

  const handleSendRemainingWorkAlert = async () => {
    if (!telegramConfig.enabled) {
      showNotification('Telegram alert is not enabled in Settings.', 'warning');
      return;
    }

    try {
      await sendTelegramNotification(buildRemainingWorkTelegramMessage(savedOrders));
      showNotification('Remaining work alert sent to Telegram group.', 'success');
    } catch (error) {
      console.error('Remaining work alert failed:', error);
      showNotification('Failed to send Telegram alert.', 'error');
    }
  };

  // Scheduled Telegram Alert Logic
  useEffect(() => {
    if (!telegramConfig.enabled || !telegramConfig.scheduleEnabled || !telegramConfig.scheduleTime) {
      return;
    }

    const checkSchedule = async () => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();

      const [scheduleHour, scheduleMinute] = telegramConfig.scheduleTime.split(':').map(Number);

      const todayDateString = now.toLocaleDateString('en-CA'); // Gets YYYY-MM-DD locally

      if (currentHour > scheduleHour || (currentHour === scheduleHour && currentMinute >= scheduleMinute)) {
        if (telegramConfig.lastScheduledDate !== todayDateString) {
          console.log('Time reached. Sending scheduled Telegram alert...');

          try {
            // Optimistic update to prevent duplicate sends
            setTelegramConfig(prev => ({ ...prev, lastScheduledDate: todayDateString }));
            await setDoc(telegramConfigDocRef, {
              lastScheduledDate: todayDateString,
              updatedAt: new Date().toISOString()
            }, { merge: true });

            await sendTelegramNotification(buildRemainingWorkTelegramMessage(savedOrders));
            console.log('Scheduled Telegram alert sent successfully.');
          } catch (error) {
            console.error('Failed to send scheduled alert:', error);
            // Revert on failure to retry next minute
            setTelegramConfig(prev => ({ ...prev, lastScheduledDate: '' }));
            setDoc(telegramConfigDocRef, { lastScheduledDate: '' }, { merge: true }).catch(console.error);
          }
        }
      }
    };

    const intervalId = setInterval(checkSchedule, 60000); // Check every minute
    checkSchedule(); // Check immediately on mount/dependency change

    return () => clearInterval(intervalId);
  }, [telegramConfig.enabled, telegramConfig.scheduleEnabled, telegramConfig.scheduleTime, telegramConfig.lastScheduledDate, savedOrders]);

  const escapeCsvCell = (value) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const handleExportReport = () => {
    const headers = ['PO Number', 'Customer', 'Phone', 'Order Date', 'Deadline', 'Quantity', 'Status', 'Sizes', 'Saved At'];
    const rows = reportOrders.map((order) => [
      order?.orderInfo?.poNumber || '',
      order?.orderInfo?.customer || '',
      order?.orderInfo?.phone || '',
      order?.orderInfo?.date || '',
      order?.orderInfo?.deadline || '',
      order?.orderInfo?.quantity || 0,
      getReportStatusLabel(order),
      getOrderSizeSummary(order),
      order?.savedAt || '',
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orders-report-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification('Report exported successfully.', 'success');
  };

  const getLocalDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getDateDiffInDays = (dateString) => {
    if (!dateString) return null;
    const target = new Date(`${dateString}T00:00:00`);
    if (Number.isNaN(target.getTime())) return null;
    const today = new Date(`${getLocalDateString()}T00:00:00`);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  };

  const isOrderCompleted = (order) => {
    const deliveryStepIndex = STEPS.length - 1;
    return order?.orderInfo?.status === 'completed' || order?.stepsData?.[deliveryStepIndex]?.status === 'completed';
  };

  const getDeadlineMeta = (order) => {
    if (isOrderCompleted(order)) {
      return {
        tone: 'done',
        label: 'Completed',
        className: 'bg-green-50 text-green-700 border-green-100',
      };
    }

    const diffDays = getDateDiffInDays(order?.orderInfo?.deadline);
    if (diffDays === null) {
      return {
        tone: 'none',
        label: 'No deadline',
        className: 'bg-slate-50 text-slate-500 border-slate-100',
      };
    }

    if (diffDays < 0) {
      return {
        tone: 'overdue',
        label: `Overdue ${Math.abs(diffDays)}d`,
        className: 'bg-red-50 text-red-700 border-red-200',
      };
    }

    if (diffDays === 0) {
      return {
        tone: 'today',
        label: 'Due today',
        className: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    }

    if (diffDays <= 2) {
      return {
        tone: 'soon',
        label: `${diffDays}d left`,
        className: 'bg-yellow-50 text-yellow-700 border-yellow-200',
      };
    }

    return {
      tone: 'ok',
      label: `${diffDays}d left`,
      className: 'bg-blue-50 text-blue-700 border-blue-100',
    };
  };

  const todayDateString = getLocalDateString();
  const dashboardStats = useMemo(() => {
    const activeOrders = savedOrders.filter((order) => !isOrderCompleted(order));
    const overdueOrders = activeOrders.filter((order) => getDeadlineMeta(order).tone === 'overdue');
    const dueSoonOrders = activeOrders.filter((order) => ['today', 'soon'].includes(getDeadlineMeta(order).tone));

    return {
      todayOrders: savedOrders.filter((order) => order?.orderInfo?.date === todayDateString),
      activeOrders,
      overdueOrders,
      dueSoonOrders,
      completedOrders: savedOrders.filter((order) => isOrderCompleted(order)),
    };
  }, [savedOrders, todayDateString]);

  const archivedOrders = useMemo(
    () => savedOrders.filter((order) => isOrderCompleted(order)),
    [savedOrders]
  );

  const selectedCustomerOrders = useMemo(() => {
    const normalizedCustomer = selectedCustomer.trim().toLowerCase();
    if (!normalizedCustomer) return [];
    return savedOrders.filter((order) => String(order?.orderInfo?.customer || '').trim().toLowerCase() === normalizedCustomer);
  }, [savedOrders, selectedCustomer]);

  const openCustomerHistory = (customer, event) => {
    event?.stopPropagation?.();
    const normalizedCustomer = String(customer || '').trim();
    if (!normalizedCustomer) {
      showNotification('No customer name for this order.', 'warning');
      return;
    }
    setSelectedCustomer(normalizedCustomer);
  };

  const pendingTasksCount = useMemo(() => {
    if (isAdmin) return 0;
    if (isOperation) {
      return savedOrders.filter(o => !o.orderInfo.status || o.orderInfo.status === 'pending_operation').length;
    }
    return savedOrders.filter(order => {
      if (order.orderInfo.status !== 'production') return false;
      const sData = order.stepsData || {};
      const startStep = order.orderInfo.startStep || 0;
      return STEPS.some((step, index) => {
        const isMyRole = currentRole.permissions.includes(index);
        const isPending = !sData[index] || sData[index].status === 'pending';
        const ready = isStepReady(index, sData, startStep);
        return isMyRole && isPending && ready;
      });
    }).length;
  }, [savedOrders, currentRole, isAdmin, isOperation]);

  const pendingApprovalCount = useMemo(
    () => savedOrders.filter((order) => !order.orderInfo.status || order.orderInfo.status === 'pending_operation').length,
    [savedOrders]
  );

  const inProductionCount = useMemo(
    () => savedOrders.filter((order) => order.orderInfo.status === 'production').length,
    [savedOrders]
  );

  const readyInboxTasks = useMemo(() => {
    if (!isLoggedIn || isAdmin) return [];

    if (isOperation) {
      return savedOrders
        .filter((order) => !order.orderInfo.status || order.orderInfo.status === 'pending_operation')
        .map((order) => ({
          key: `approve:${order.id}`,
          poNumber: String(order.orderInfo.poNumber || order.id || ''),
          label: 'Awaiting approval',
        }));
    }

    return savedOrders.flatMap((order) => {
      if (order.orderInfo.status !== 'production') return [];

      const sData = order.stepsData || {};
      const startStep = order.orderInfo.startStep || 0;

      return STEPS.flatMap((step, index) => {
        const isMyRole = currentRole.permissions.includes(index);
        const isPending = !sData[index] || sData[index].status === 'pending';
        const ready = isStepReady(index, sData, startStep);

        if (!isMyRole || !isPending || !ready) return [];

        return [{
          key: `${order.id}:${index}`,
          poNumber: String(order.orderInfo.poNumber || order.id || ''),
          label: step.label,
        }];
      });
    });
  }, [savedOrders, currentRole, isAdmin, isLoggedIn, isOperation]);

  const currentRoleLabel = currentRole.label.split(' (')[0];
  const listTitle =
    listFilter === 'my_tasks'
      ? 'ការងាររង់ចាំខ្ញុំ (My Inbox)'
      : listFilter === 'history'
        ? 'ប្រវត្តិការងារ (History)'
        : 'បញ្ជីការកុម្ម៉ង់ (All Orders)';
  const listDescription =
    listFilter === 'my_tasks'
      ? `មាន ${filteredOrders.length} ការងារដែលត្រូវធ្វើ`
      : 'គ្រប់គ្រងការផលិតទាំងអស់';
  const _mobileViewTitle =
    viewMode === 'form'
      ? (orderInfo.poNumber ? `Order ${orderInfo.poNumber}` : 'បង្កើតការកុម្ម៉ង់')
      : viewMode === 'dashboard'
        ? 'Dashboard'
        : viewMode === 'report'
          ? 'Report'
          : viewMode === 'archive'
            ? 'Archive'
            : viewMode === 'users'
              ? 'User Login'
              : listFilter === 'my_tasks'
                ? 'ការងារខ្ញុំ'
                : listFilter === 'history'
                  ? 'ប្រវត្តិ'
                  : 'ការកុម្ម៉ង់ទាំងអស់';

  const mobileFocusCount = isAdmin || isOperation ? pendingApprovalCount : pendingTasksCount;
  const mobileFocusLabel = isAdmin || isOperation ? 'Awaiting Review' : 'My Tasks';

  useEffect(() => {
    if (!isLoggedIn) {
      previousReadyTaskKeysRef.current = new Set();
      hasInitializedReadyTasksRef.current = false;
      return;
    }

    const currentKeys = new Set(readyInboxTasks.map((task) => task.key));

    if (!hasInitializedReadyTasksRef.current) {
      previousReadyTaskKeysRef.current = currentKeys;
      hasInitializedReadyTasksRef.current = true;
      return;
    }

    const newTasks = readyInboxTasks.filter((task) => !previousReadyTaskKeysRef.current.has(task.key));
    previousReadyTaskKeysRef.current = currentKeys;

    if (!newTasks.length) return;

    if (newTasks.length === 1) {
      const [task] = newTasks;
      showNotification(`ការងារថ្មីមកដល់: ${task.poNumber} - ${task.label}`, 'info');
      return;
    }

    const preview = newTasks
      .slice(0, 2)
      .map((task) => task.poNumber)
      .filter(Boolean)
      .join(', ');
    const extraCount = newTasks.length > 2 ? ` +${newTasks.length - 2}` : '';

    showNotification(`មានការងារថ្មី ${newTasks.length} មកដល់${preview ? `: ${preview}${extraCount}` : ''}`, 'info');
  }, [readyInboxTasks, isLoggedIn]);

  const getOrderStatusMeta = (order) => {
    const status = order.orderInfo.status || 'pending_operation';
    if (status === 'pending_operation') {
      return {
        label: 'រង់ចាំ Operation',
        className: 'bg-purple-50 text-purple-700',
      };
    }

    const sData = order.stepsData || {};
    let lastStepIndex = -1;

    Object.keys(sData).forEach((key) => {
      const index = parseInt(key, 10);
      if (Number.isFinite(index)) {
        lastStepIndex = Math.max(lastStepIndex, index);
      }
    });

    if (lastStepIndex === -1) {
      return {
        label: 'កំពុងផលិត',
        className: 'bg-blue-50 text-blue-700',
      };
    }

    const lastStep = sData[lastStepIndex];
    const nextStepIndex = Number.isInteger(lastStep?.nextStepIndex) ? lastStep.nextStepIndex : null;
    const nextStep = nextStepIndex !== null ? STEPS[nextStepIndex] : null;
    const nextStepData = nextStepIndex !== null ? sData[nextStepIndex] : null;
    const sourceStepIndex = Number.isInteger(lastStep?.fromStepIndex)
      ? lastStep.fromStepIndex
      : Object.keys(sData).map((key) => parseInt(key, 10)).find((sourceIndex) => sData[sourceIndex]?.nextStepIndex === lastStepIndex);
    const sourceStep = Number.isInteger(sourceStepIndex) ? STEPS[sourceStepIndex] : null;
    const completedLabel = lastStep?.status === 'completed'
      ? `បានបញ្ចប់: ${STEPS[lastStepIndex]?.label || 'ផ្នែក'}${nextStep ? ` · បញ្ជូនទៅ: ${nextStep.label} · ${nextStepData?.receivedAt ? 'បានទទួល' : 'មិនទាន់ទទួល'}` : ''}`
      : `${STEPS[lastStepIndex]?.label || 'កំពុងដំណើរការ'}${sourceStep ? ` · បញ្ជូនពី: ${sourceStep.label} · ${lastStep?.receivedAt ? 'បានទទួល' : 'មិនទាន់ទទួល'}` : ''}`;

    return {
      label: completedLabel,
      className: sData[lastStepIndex]?.status === 'completed'
        ? 'bg-green-50 text-green-700'
        : 'bg-yellow-50 text-yellow-700',
    };
  };

  const getOrderListUiMeta = (order) => {
    const sData = order.stepsData || {};
    const orderStatus = order.orderInfo.status || 'pending_operation';
    const startStep = order.orderInfo.startStep || 0;
    let displayStatus = null;
    let action = null;

    const createAction = (label, IconComponent, tone, onPress) => ({
      label,
      IconComponent,
      tone,
      onPress: (event) => {
        event?.stopPropagation?.();
        onPress();
      },
    });

    const pendingReceiveUndo = getPendingReceiveUndo(order);
    if (isOperation && pendingReceiveUndo) {
      displayStatus = (
        <span className="text-red-700 font-bold bg-red-50 px-2 py-1 rounded text-xs">
          ស្នើដក Receive: {STEPS[pendingReceiveUndo.stepIndex]?.label}
        </span>
      );
      action = createAction('អនុញ្ញាតដក Receive', RefreshCw, 'purple', () => approveReceiveUndo(order, pendingReceiveUndo.stepIndex));
      return { displayStatus, action };
    }

    if (orderStatus === 'pending_operation') {
      if (isOperation) {
        displayStatus = (
          <span className="text-purple-600 font-bold bg-purple-50 px-2 py-1 rounded text-xs">
            រង់ចាំការអនុម័ត
          </span>
        );
        action = createAction('Approve', Send, 'purple', () => openApproveModal(order));
      } else {
        displayStatus = (
          <span className="text-gray-400 font-bold bg-gray-50 px-2 py-1 rounded text-xs flex items-center gap-1">
            <Lock size={12} /> រង់ចាំ Operation
          </span>
        );
      }

      return { displayStatus, action };
    }

    if (listFilter === 'my_tasks' && !isAdmin && !isOperation) {
      const activeStepIndex = STEPS.findIndex((step, idx) => {
        const isMyRole = currentRole.permissions.includes(idx);
        const stepStatus = sData[idx]?.status || 'pending';
        const ready = isStepReady(idx, sData, startStep);
        return isMyRole && ((stepStatus === 'pending' && ready) || stepStatus === 'in_progress');
      });

      if (activeStepIndex !== -1) {
        const currentStatus = sData[activeStepIndex]?.status || 'pending';

        if (currentStatus === 'pending') {
          displayStatus = (
            <span className="text-blue-600 font-bold bg-blue-50 px-2 py-1 rounded text-xs flex items-center gap-1">
              <Play size={12} /> រង់ចាំអ្នកទទួល
            </span>
          );
          action = createAction('Receive', Play, 'blue', () => openReceiveModal(order, activeStepIndex));
        } else if (currentStatus === 'in_progress') {
          if (sData[activeStepIndex]?.receiveUndoRequest?.status === 'pending') {
            displayStatus = (
              <span className="text-red-700 font-bold bg-red-50 px-2 py-1 rounded text-xs">
                រង់ចាំ Operation អនុញ្ញាតដក Receive
              </span>
            );
            return { displayStatus, action: null };
          }
          displayStatus = (
            <span className="text-orange-600 font-bold bg-orange-50 px-2 py-1 rounded text-xs flex items-center gap-1">
              <RefreshCw size={12} className="animate-spin" /> កំពុងធ្វើ...
            </span>
          );
          action = createAction('Finish', CheckCircle, 'green', () => openConfirmComplete(order, activeStepIndex));
          action.secondaryAction = createAction('ស្នើដក Receive', RefreshCw, 'purple', () => requestReceiveUndo(order, activeStepIndex));
        }
      }
    }

    if (!displayStatus) {
      let lastStepIndex = -1;
      Object.keys(sData).forEach((key) => {
        const parsedIndex = parseInt(key, 10);
        if (Number.isFinite(parsedIndex) && parsedIndex > lastStepIndex) {
          lastStepIndex = parsedIndex;
        }
      });

      if (lastStepIndex > -1) {
        displayStatus = (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${sData[lastStepIndex].status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
            {STEPS[lastStepIndex]?.label}
          </span>
        );
      } else {
        displayStatus = <span className="text-blue-600 bg-blue-50 px-2 py-1 rounded text-xs">កំពុងផលិត</span>;
      }
    }

    return { displayStatus, action };
  };

  const getActionButtonClassName = (tone, variant = 'desktop') => {
    const baseClasses = variant === 'mobile'
      ? 'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-md transition active:scale-[0.98]'
      : 'inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-bold text-white shadow-sm transition';

    const toneClasses = tone === 'purple'
      ? 'bg-purple-600 hover:bg-purple-700'
      : tone === 'green'
        ? 'bg-green-600 hover:bg-green-700'
        : 'bg-blue-600 hover:bg-blue-700';

    return `${baseClasses} ${toneClasses}`;
  };

  const openReceiveModal = (order, stepIndex) => {
    const sData = order.stepsData || {};
    const sourceStepIndex = Number.isFinite(sData[stepIndex]?.fromStepIndex)
      ? sData[stepIndex].fromStepIndex
      : Object.keys(sData)
        .map((key) => parseInt(key, 10))
        .find((index) => Number.isFinite(index) && sData[index]?.nextStepIndex === stepIndex);
    let defaultSizes = {
      male: { ...order.orderInfo.sizes.male },
      female: { ...order.orderInfo.sizes.female },
      kids_male: { ...order.orderInfo.sizes.kids_male },
      kids_female: { ...order.orderInfo.sizes.kids_female },
    };
    let defaultQty = order.orderInfo.quantity;

    if (Number.isFinite(sourceStepIndex) && sData[sourceStepIndex]?.receivedSizes) {
      defaultSizes = sData[sourceStepIndex].receivedSizes;
      defaultQty = sData[sourceStepIndex].quantity;
    } else if (stepIndex > 0 && sData[stepIndex - 1]?.receivedSizes) {
      defaultSizes = sData[stepIndex - 1].receivedSizes;
      defaultQty = sData[stepIndex - 1].quantity;
    }

    setReceiveModal({ show: true, order: order, stepIndex: stepIndex, quantity: defaultQty, sizes: defaultSizes });
  };

  const updateReceiveModalSize = (category, size, value) => {
    const newSizes = {
      ...receiveModal.sizes,
      [category]: { ...receiveModal.sizes[category], [size]: parseInt(value) || 0 }
    };

    let newTotal = 0;
    if (newSizes.male) newTotal += Object.values(newSizes.male).reduce((a, b) => a + b, 0);
    if (newSizes.female) newTotal += Object.values(newSizes.female).reduce((a, b) => a + b, 0);
    if (newSizes.kids_male) newTotal += Object.values(newSizes.kids_male).reduce((a, b) => a + b, 0);
    if (newSizes.kids_female) newTotal += Object.values(newSizes.kids_female).reduce((a, b) => a + b, 0);

    setReceiveModal(prev => ({ ...prev, sizes: newSizes, quantity: newTotal }));
  };

  const confirmReceive = async () => {
    const { order, stepIndex, quantity, sizes } = receiveModal;
    if (!user || !order) return;

    const updatedStepsData = {
      ...(order.stepsData || {}),
      [stepIndex]: {
        status: 'in_progress',
        quantity: parseInt(quantity),
        receivedSizes: sizes,
        receivedAt: new Date().toISOString(),
        receivedBy: currentRole.label.split(' (')[0]
      }
    };

    if (viewMode === 'form' && orderInfo.poNumber === order.orderInfo.poNumber) {
      setStepsData(updatedStepsData);
    }

    setReceiveModal({ show: false, order: null, stepIndex: null, quantity: 0, sizes: {} });

    try {
      await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), {
        ...order,
        orderInfo: {
          ...order.orderInfo,
          status: stepIndex === STEPS.length - 1 ? 'completed' : order.orderInfo?.status,
        },
        stepsData: updatedStepsData
      }, { merge: true });
      void sendTelegramToRoles(
        [currentRole.id],
        buildOrderTelegramMessage({
          event: 'Step Received',
          poNumber: order.orderInfo?.poNumber,
          customer: order.orderInfo?.customer,
          quantity,
          role: currentRole.id,
          stepLabel: STEPS[stepIndex]?.label,
        }),
        order.uploadedImages?.[0] || null
      );
      showNotification(`បានទទួលការងារ (${quantity} pcs)`, 'success');
    } catch (error) { showNotification("បរាជ័យក្នុងការ Update (Error Saving)", 'error'); }
  };

  const requestReceiveUndo = async (order, stepIndex) => {
    if (!user || !order || !hasPermission(stepIndex)) return;
    const stepData = order.stepsData?.[stepIndex];
    if (stepData?.status !== 'in_progress' || stepData?.receiveUndoRequest?.status === 'pending') return;

    const updatedStepsData = {
      ...(order.stepsData || {}),
      [stepIndex]: {
        ...stepData,
        receiveUndoRequest: {
          status: 'pending',
          requestedAt: new Date().toISOString(),
          requestedBy: currentRole.label.split(' (')[0],
          requestedByRole: currentRole.id,
        },
      },
    };

    try {
      await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), {
        ...order,
        stepsData: updatedStepsData,
      }, { merge: true });
      if (viewMode === 'form' && orderInfo.poNumber === order.orderInfo.poNumber) setStepsData(updatedStepsData);
      showNotification('បានស្នើសុំដក Receive រួចរាល់។ រង់ចាំ Operation អនុញ្ញាត។', 'success');
    } catch (error) {
      console.error('Receive undo request failed:', error);
      showNotification('បរាជ័យក្នុងការស្នើដក Receive', 'error');
    }
  };

  const approveReceiveUndo = async (order, stepIndex) => {
    if (!user || !order || !isOperation) return;
    const stepData = order.stepsData?.[stepIndex];
    if (stepData?.receiveUndoRequest?.status !== 'pending') return;

    const updatedStepsData = {
      ...(order.stepsData || {}),
      [stepIndex]: {
        ...stepData,
        status: 'pending',
        receivedAt: null,
        receivedBy: null,
        receiveUndoRequest: {
          ...stepData.receiveUndoRequest,
          status: 'approved',
          approvedAt: new Date().toISOString(),
          approvedBy: currentRole.label.split(' (')[0],
        },
      },
    };

    try {
      await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), {
        ...order,
        orderInfo: {
          ...order.orderInfo,
          status: stepIndex === STEPS.length - 1 ? 'production' : order.orderInfo?.status,
        },
        stepsData: updatedStepsData,
      }, { merge: true });
      if (viewMode === 'form' && orderInfo.poNumber === order.orderInfo.poNumber) setStepsData(updatedStepsData);
      showNotification('បានអនុញ្ញាតដក Receive។ ផ្នែកអាច Receive ម្តងទៀត។', 'success');
    } catch (error) {
      console.error('Receive undo approval failed:', error);
      showNotification('បរាជ័យក្នុងការអនុញ្ញាតដក Receive', 'error');
    }
  };

  const openConfirmComplete = (order, stepIndex) => {
    const sData = order.stepsData || {};
    const nextRoleOptions = STEPS
      .map((step, index) => ({ ...step, index }))
      .filter((step) => step.index !== stepIndex && sData[step.index]?.status !== 'completed');

    setConfirmDialog({
      show: true,
      title: 'Finish this step?',
      message: 'Confirm completion, choose the next role, and add a handoff note if needed.',
      onConfirm: (selectedNextStepIndex, handoffNote) => performComplete(order, stepIndex, selectedNextStepIndex, handoffNote),
      isDangerous: false,
      nextRoleOptions,
      selectedNextRole: nextRoleOptions[0]?.index?.toString() || '',
      handoffNote: '',
      showHandoffNote: true,
    });
  };

  const performComplete = async (order, stepIndex, selectedNextStepIndex = '', handoffNote = '') => {
    if (!user || !order) return;
    const sData = order.stepsData || {};
    const normalizedHandoffNote = handoffNote.trim();
    const parsedNextStepIndex = parseInt(selectedNextStepIndex, 10);
    const effectiveNextStepIndex =
      Number.isFinite(parsedNextStepIndex) &&
        parsedNextStepIndex !== stepIndex &&
        sData[parsedNextStepIndex]?.status !== 'completed'
        ? parsedNextStepIndex
        : -1;
    const nextRoleId = effectiveNextStepIndex >= 0 ? STEPS[effectiveNextStepIndex]?.role : '';
    const completedAt = new Date().toISOString();
    const updatedStepsData = {
      ...sData,
      [stepIndex]: {
        ...sData[stepIndex],
        status: 'completed',
        completedAt,
        nextRoleId: nextRoleId || null,
        nextStepIndex: effectiveNextStepIndex >= 0 ? effectiveNextStepIndex : null,
        handoffNote: normalizedHandoffNote || null,
      }
    };

    if (effectiveNextStepIndex >= 0) {
      const sourceStep = sData[stepIndex] || {};
      updatedStepsData[effectiveNextStepIndex] = {
        ...(updatedStepsData[effectiveNextStepIndex] || {}),
        status: updatedStepsData[effectiveNextStepIndex]?.status || 'pending',
        fromStepIndex: stepIndex,
        forwardedAt: completedAt,
        forwardedBy: currentRole.label.split(' (')[0],
        quantity: sourceStep.quantity ?? order.orderInfo?.quantity ?? 0,
        receivedSizes: sourceStep.receivedSizes || order.orderInfo?.sizes || {},
      };
    }

    if (viewMode === 'form' && orderInfo.poNumber === order.orderInfo.poNumber) {
      setStepsData(updatedStepsData);
    }

    try {
      await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), {
        ...order, stepsData: updatedStepsData
      }, { merge: true });
      void sendTelegramToRoles(
        [currentRole.id, nextRoleId],
        buildOrderTelegramMessage({
          event: 'Step Completed',
          poNumber: order.orderInfo?.poNumber,
          customer: order.orderInfo?.customer,
          quantity: sData[stepIndex]?.quantity ?? order.orderInfo?.quantity,
          role: currentRole.id,
          stepLabel: STEPS[stepIndex]?.label,
          note: normalizedHandoffNote,
        }),
        order.uploadedImages?.[0] || null
      );
      showNotification('Step completed successfully!', 'success');
    } catch (error) {
      showNotification('Failed to update step.', 'error');
    }
    closeConfirmDialog();
  };

  const handleSave = async () => {
    if (!user) { showNotification("Please wait for login, then try Save again.", "warning"); return; }
    setSaving(true);
    try {
      const finalOrderInfo = { ...orderInfo };
      if (!finalOrderInfo.poNumber) finalOrderInfo.poNumber = getNextPONumber(savedOrders);
      if (!finalOrderInfo.status) finalOrderInfo.status = 'pending_operation';
      if (finalOrderInfo.startStep === undefined) finalOrderInfo.startStep = 0;

      const buildOrderData = (images) => sanitizeForFirestore({
        orderInfo: finalOrderInfo,
        specs,
        mockupMode,
        stepsData,
        uploadedImages: images,
        imageCount,
        savedAt: new Date().toISOString()
      });

      let imagesToSave = uploadedImages;
      let orderData = buildOrderData(imagesToSave);
      let jsonSize = getByteSize(JSON.stringify(orderData));
      const previousOrder = savedOrders.find((order) => order.orderInfo?.poNumber === finalOrderInfo.poNumber);

      if (jsonSize > FIRESTORE_DOC_SAFE_LIMIT_BYTES && imagesToSave.some(Boolean)) {
        const recompressedImages = await Promise.all(
          imagesToSave.map(async (image) => {
            if (!image) return image;
            return compressImageSourceForFirestore(image, SAVE_RECOVERY_IMAGE_DATA_URL_TARGET_BYTES);
          })
        );
        const recompressedOrderData = buildOrderData(recompressedImages);
        const recompressedJsonSize = getByteSize(JSON.stringify(recompressedOrderData));
        if (recompressedJsonSize < jsonSize) {
          imagesToSave = recompressedImages;
          orderData = recompressedOrderData;
          jsonSize = recompressedJsonSize;
          setUploadedImages(recompressedImages);
        }
      }

      const auditChanges = previousOrder ? getAuditChanges(previousOrder, orderData) : [];
      const auditEntries = previousOrder
        ? auditChanges.map((change) => ({
          action: 'EDIT_FIELD',
          path: change.path,
          from: String(change.from),
          to: String(change.to),
          role: currentRole.id,
          timestamp: new Date().toISOString(),
        }))
        : [{
          action: 'CREATE_ORDER',
          path: '',
          from: '',
          to: `${finalOrderInfo.customer || '-'} (${finalOrderInfo.quantity || 0} pcs)`,
          role: currentRole.id,
          timestamp: new Date().toISOString(),
        }];
      orderData = sanitizeForFirestore({
        ...orderData,
        auditTrail: [...(previousOrder?.auditTrail || []), ...auditEntries],
      });
      jsonSize = getByteSize(JSON.stringify(orderData));

      if (jsonSize > FIRESTORE_DOC_SAFE_LIMIT_BYTES) {
        showNotification("Cannot Save: data/images too large (>950KB).", 'error');
        return;
      }

      const savePath = `${sharedOrdersCollectionPath}/${finalOrderInfo.poNumber}`;
      await setDoc(getSharedOrderDocRef(finalOrderInfo.poNumber), orderData);
      console.log("Saved to:", savePath);
      void sendTelegramToRoles(
        [currentRole.id],
        buildOrderTelegramMessage({
          event: 'Order Saved',
          poNumber: finalOrderInfo.poNumber,
          customer: finalOrderInfo.customer,
          quantity: finalOrderInfo.quantity,
          role: currentRole.id,
        }),
        imagesToSave?.[0] || null
      );
      showNotification("Saved successfully");
      if (previousOrder) {
        void recordAuditChanges(finalOrderInfo.poNumber, auditChanges);
      } else {
        void recordAuditLog('CREATE_ORDER', finalOrderInfo.poNumber, `${finalOrderInfo.customer || '-'} (${finalOrderInfo.quantity || 0} pcs)`);
      }
      setViewMode('list');
    } catch (error) {
      console.error("Save failed:", error);
      if (error?.code === 'permission-denied') {
        showNotification(`Save blocked by Firestore rules (permission-denied). path=${sharedOrdersCollectionPath}`, 'error');
      } else {
        showNotification(`Save failed: ${error?.message || 'Unknown error'}`, 'error');
      }
    } finally { setSaving(false); }
  };

  const handleExportBackup = () => {
    const backup = {
      format: 'tapav-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      orders: savedOrders.map(({ id, ...order }) => order),
    };
    downloadJsonFile(`tapav-backup-${new Date().toISOString().slice(0, 10)}.json`, backup);
    void recordAuditLog('EXPORT_BACKUP', '', `${savedOrders.length} orders`);
    showNotification(`Backup បានទាញយក (${savedOrders.length} orders)`, 'success');
  };

  const handleImportBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupImporting(true);
    try {
      const backup = JSON.parse(await file.text());
      if (backup?.format !== 'tapav-backup' || !Array.isArray(backup.orders)) {
        throw new Error('Invalid Tapav backup file');
      }

      const orders = backup.orders.filter((order) => order?.orderInfo?.poNumber);
      if (!orders.length) throw new Error('Backup has no valid orders');

      for (const order of orders) {
        await setDoc(getSharedOrderDocRef(order.orderInfo.poNumber), sanitizeForFirestore(order), { merge: true });
      }

      await recordAuditLog('IMPORT_BACKUP', '', `${orders.length} orders`);
      showNotification(`Backup បានស្តារឡើងវិញ (${orders.length} orders)`, 'success');
    } catch (error) {
      console.error('Backup import failed:', error);
      showNotification(`Import backup មិនបានសម្រេច: ${error.message}`, 'error');
    } finally {
      setBackupImporting(false);
    }
  };

  const handleLoad = (order) => {
    let loadedOrderInfo = { ...order.orderInfo };
    if (!loadedOrderInfo.sizes.male) {
      loadedOrderInfo.sizes = {
        male: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
        female: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
        kids_male: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 },
        kids_female: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 }
      };
    }
    loadedOrderInfo.sleeveTypes = { ...DEFAULT_SLEEVE_TYPES, ...(loadedOrderInfo.sleeveTypes || {}) };
    if (!loadedOrderInfo.customItems) loadedOrderInfo.customItems = [{ name: '', quantity: 0 }];
    setOrderInfo(loadedOrderInfo);
    const mergedSpecs = { ...DEFAULT_SPECS, ...(order.specs || {}) };
    if (!mergedSpecs.colorName) {
      const matchedColor = PRESET_COLORS.find((c) => c.value === mergedSpecs.colorValue);
      mergedSpecs.colorName = matchedColor?.name || '';
    }
    setSpecs(mergedSpecs);
    if (order.uploadedImages && Array.isArray(order.uploadedImages)) {
      setUploadedImages(order.uploadedImages); setImageCount(order.imageCount || order.uploadedImages.length);
    } else {
      setUploadedImages([null]); setImageCount(1);
    }
    setStepsData(order.stepsData || {});
    setMobileNavOpen(false);
    setViewMode('form');
  };

  const handleDelete = (poNumber, e) => {
    e.stopPropagation();
    if (currentRole.id !== 'admin') { showNotification("Admin Only", 'warning'); return; }
    setConfirmDialog({
      show: true, title: 'លុប Order?', message: 'តើអ្នកពិតជាចង់លុប Order នេះមែនទេ?',
      onConfirm: async () => {
        try {
          await deleteDoc(getSharedOrderDocRef(poNumber));
          void recordAuditLog('DELETE_ORDER', poNumber, 'Order deleted');
          showNotification("លុបបានជោគជ័យ");
          closeConfirmDialog();
        } catch (error) { showNotification("បរាជ័យ", 'error'); }
      },
      isDangerous: true
    });
  };

  const handleNewOrder = () => {
    if (!isAdmin) { showNotification("Admin Only", 'warning'); return; }
    setMobileNavOpen(false);
    setOrderInfo({
      customer: '', phone: '', date: new Date().toISOString().split('T')[0],
      deadline: '', poNumber: getNextPONumber(savedOrders), quantity: 0,
      status: 'pending_operation', startStep: 0,
      sleeveTypes: { ...DEFAULT_SLEEVE_TYPES },
      sizes: {
        male: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
        female: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 },
        kids_male: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 },
        kids_female: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 }
      },
      customItems: [{ name: '', quantity: 0 }]
    });
    setSpecs({ ...DEFAULT_SPECS });
    setStepsData({}); setImageCount(1); setUploadedImages([null]); setViewMode('form');
  };

  const handleImageCountChange = (count) => {
    const newCount = parseInt(count); setImageCount(newCount);
    setUploadedImages(prev => {
      const newArr = Array(newCount).fill(null);
      for (let i = 0; i < Math.min(prev.length, newCount); i++) newArr[i] = prev[i];
      return newArr;
    });
  };

  const handleImageUpload = async (e, index) => {
    const inputElement = e.target;
    const file = inputElement.files?.[0];
    if (!file) return;

    if (file.size >= MAX_UPLOAD_IMAGE_SIZE_BYTES) {
      showNotification("Upload < 5MB", 'warning');
      inputElement.value = '';
      return;
    }

    try {
      const originalImageDataURL = await readFileAsDataURL(file);
      const compressedImageDataURL = await compressImageSourceForFirestore(
        originalImageDataURL,
        DEFAULT_IMAGE_DATA_URL_TARGET_BYTES
      );

      setUploadedImages((prev) => {
        const newImages = [...prev];
        newImages[index] = compressedImageDataURL;
        return newImages;
      });
    } catch (error) {
      console.error('Image processing failed:', error);
      showNotification("Image processing failed.", 'error');
    } finally {
      inputElement.value = '';
    }
  };

  const removeImage = (index) => {
    const newImages = [...uploadedImages]; newImages[index] = null; setUploadedImages(newImages);
  }

  const displayedAuditLogs = [...auditLogs, ...savedOrders.flatMap((order) => (order.auditTrail || []).map((entry, index) => ({
    id: `${order.id}-audit-${index}`,
    action: entry.action,
    poNumber: order.orderInfo?.poNumber || '',
    role: entry.role,
    timestamp: entry.timestamp,
    details: entry.path ? `${entry.path}: ${entry.from} → ${entry.to}` : entry.to,
  })))]
    .reduce((logs, log) => {
      const key = `${log.action}|${log.poNumber}|${log.timestamp}|${log.details}`;
      if (!logs.some((item) => item.key === key)) logs.push({ key, log });
      return logs;
    }, [])
    .sort((a, b) => new Date(b.log.timestamp || 0) - new Date(a.log.timestamp || 0))
    .slice(0, 200)
    .map(({ log }) => log);

  // --- RENDER LOGIN SCREEN ---
  if (!isLoggedIn) {
    return <LoginScreen onLogin={handleLogin} authError={authError} />;
  }

  // --- RENDER MAIN APP ---
  return (
    <div className="min-h-screen bg-transparent font-sans text-gray-800 print:bg-white print:h-auto">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 h-72 bg-[radial-gradient(circle_at_top_left,_rgba(37,99,235,0.2),_transparent_32rem),radial-gradient(circle_at_top_right,_rgba(8,145,178,0.18),_transparent_24rem)] print:hidden" />

      {/* --- NOTIFICATION --- */}
      {notification && (
        <div className={`fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center gap-2 rounded-lg px-4 py-3 text-sm font-bold text-white shadow-lg animate-bounce ${notification.type === 'error'
            ? 'bg-red-500'
            : notification.type === 'warning'
              ? 'bg-amber-500'
              : notification.type === 'info'
                ? 'bg-blue-600'
                : 'bg-green-600'
          } print:hidden`}>
          {notification.type === 'error'
            ? <AlertCircle size={20} />
            : notification.type === 'warning'
              ? <AlertTriangle size={20} />
              : notification.type === 'info'
                ? <Inbox size={20} />
                : <CheckCircle size={20} />} {notification.msg}
        </div>
      )}

      {/* --- CONFIRM DIALOG --- */}
      {confirmDialog.show && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 animate-in fade-in zoom-in duration-200">
            <div className="flex flex-col items-center text-center">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${confirmDialog.isDangerous ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'}`}>
                {confirmDialog.isDangerous ? <AlertTriangle size={24} /> : <CheckCircle size={24} />}
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">{confirmDialog.title}</h3>
              <p className="text-gray-500 mb-6">{confirmDialog.message}</p>
              {Array.isArray(confirmDialog.nextRoleOptions) && confirmDialog.nextRoleOptions.length > 0 && (
                <div className="w-full text-left mb-4">
                  <label className="block text-xs font-bold text-gray-600 mb-1">Send next task to role</label>
                  <select
                    value={confirmDialog.selectedNextRole}
                    onChange={(e) => setConfirmDialog((prev) => ({ ...prev, selectedNextRole: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {confirmDialog.nextRoleOptions.map((option) => (
                      <option key={`${option.index}-${option.role}`} value={option.index.toString()}>{option.label}</option>
                    ))}
                  </select>
                </div>
              )}
              {confirmDialog.showHandoffNote && (
                <div className="w-full text-left mb-4">
                  <label className="block text-xs font-bold text-gray-600 mb-1">Handoff note</label>
                  <textarea
                    value={confirmDialog.handoffNote}
                    onChange={(e) => setConfirmDialog((prev) => ({ ...prev, handoffNote: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 p-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    rows="3"
                    placeholder="ឧ. ខ្វះ 2 pcs size L, សូមពិនិត្យ logo..."
                  />
                </div>
              )}
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                <button onClick={closeConfirmDialog} className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium">ទេ (No)</button>
                <button onClick={() => confirmDialog.onConfirm?.(confirmDialog.selectedNextRole, confirmDialog.handoffNote)} className={`flex-1 px-4 py-2 text-white rounded-lg font-medium shadow-md ${confirmDialog.isDangerous ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>បាទ/ចាស (Yes)</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- APPROVE MODAL (OPERATION) --- */}
      {approveModal.show && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-purple-700">
              <Send size={20} /> អនុម័ត & ផ្ញើទៅផលិត
            </h3>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2 text-gray-700">បញ្ជូនទៅផ្នែកណា? (Select Starting Step)</label>
              <select
                className="w-full p-2 border rounded-lg outline-none focus:ring-2 focus:ring-purple-500"
                value={approveModal.startStep}
                onChange={(e) => setApproveModal({ ...approveModal, startStep: parseInt(e.target.value) })}
              >
                {STEPS.map((step, idx) => (
                  <option key={step.id} value={idx}>{step.label}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-2 bg-gray-50 p-2 rounded">
                * ជំហានមុនផ្នែកដែលបានជ្រើសរើស នឹងត្រូវបានរំលង (Skipped)។
              </p>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button onClick={() => setApproveModal({ show: false, order: null, startStep: 0 })} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded">បោះបង់</button>
              <button onClick={confirmApproveOrder} className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 font-bold">បញ្ជូន (Send)</button>
            </div>
          </div>
        </div>
      )}

      {/* --- RECEIVE MODAL --- */}
      {receiveModal.show && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-6 animate-in fade-in zoom-in duration-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 shrink-0">
              <h3 className="text-lg font-bold flex items-center gap-2 text-blue-700">
                <Play size={20} /> ទទួលការងារ: {STEPS[receiveModal.stepIndex].label}
              </h3>
              <button onClick={() => setReceiveModal({ show: false, order: null, stepIndex: null, quantity: 0, sizes: {} })} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>

            <div className="overflow-y-auto flex-1 mb-4 pr-2">
              <div className="bg-blue-50 p-3 rounded-lg mb-4 border border-blue-100">
                <p className="text-sm text-blue-800">សូមផ្ទៀងផ្ទាត់ចំនួនដែលបានទទួលជាក់ស្តែង (Verify Actual Quantity)</p>
              </div>
              {['male', 'female', 'kids_male', 'kids_female'].map(category => (
                <div key={category} className="mb-4">
                  <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">
                    {category === 'male' ? 'ប្រុស (Male)' : category === 'female' ? 'ស្រី (Female)' : category === 'kids_male' ? 'ក្មេងប្រុស (Kids Male)' : 'ក្មេងស្រី (Kids Female)'}
                  </h4>
                  <div className={`grid grid-cols-3 gap-2 ${category.includes('kids') ? 'sm:grid-cols-6' : 'sm:grid-cols-7'}`}>
                    {receiveModal.sizes[category] && getOrderedSizeKeys(receiveModal.sizes[category], category).map(size => (
                      <div key={size} className="flex flex-col">
                        <label className="text-[10px] text-center font-bold mb-1 text-gray-600">{size}</label>
                        <input type="number" value={receiveModal.sizes[category][size]} onChange={(e) => updateReceiveModalSize(category, size, e.target.value)} className={`p-1 border rounded text-center text-sm focus:ring-2 focus:ring-blue-500 outline-none ${receiveModal.sizes[category][size] > 0 ? 'bg-white font-bold text-black border-blue-300 shadow-sm' : 'bg-gray-50 text-gray-400'}`} min="0" onFocus={(e) => e.target.select()} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex shrink-0 flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div><span className="text-gray-500 text-xs font-bold block">សរុប (Total Received):</span><span className="text-3xl font-bold text-blue-700">{receiveModal.quantity}</span></div>
              <button onClick={confirmReceive} className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-lg font-bold flex items-center gap-2"><CheckCircle size={20} /> យល់ព្រម (Confirm)</button>
            </div>
          </div>
        </div>
      )}

      {/* --- QR SCANNER --- */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-slate-950 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-cyan-500/15 p-2 text-cyan-300">
                  <Camera size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold">Scan QR Code</h3>
                  <p className="text-xs text-slate-300">Camera opens automatically when this panel appears.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(false)}
                className="rounded-full border border-white/10 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                aria-label="Close scanner"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 px-4 py-4">
              <div id="reader" className="min-h-[320px] overflow-hidden rounded-[22px] bg-black" />
              <p className="text-center text-xs text-slate-400">Point the camera at the QR code and the order will open automatically.</p>
            </div>
          </div>
        </div>
      )}

      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm print:hidden">
          <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">Customer History</p>
                <h3 className="mt-1 truncate text-xl font-black text-slate-900">{selectedCustomer}</h3>
                <p className="mt-1 text-sm text-slate-500">{selectedCustomerOrders.length} orders found</p>
              </div>
              <button type="button" onClick={() => setSelectedCustomer('')} className="rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-200" aria-label="Close customer history">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              {selectedCustomerOrders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm italic text-slate-400">No orders for this customer.</p>
              ) : (
                <div className="space-y-3">
                  {selectedCustomerOrders.map((order) => {
                    const deadlineMeta = getDeadlineMeta(order);
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => { setSelectedCustomer(''); handleLoad(order); }}
                        className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-mono text-sm font-black text-blue-700">{order.orderInfo.poNumber || '-'}</p>
                            <p className="mt-1 text-sm font-semibold text-slate-700">{getReportStatusLabel(order)}</p>
                          </div>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${deadlineMeta.className}`}>{deadlineMeta.label}</span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500 md:grid-cols-4">
                          <div><span className="font-bold text-slate-700">Date:</span> {order.orderInfo.date || '-'}</div>
                          <div><span className="font-bold text-slate-700">Deadline:</span> {order.orderInfo.deadline || '-'}</div>
                          <div><span className="font-bold text-slate-700">Qty:</span> {order.orderInfo.quantity || 0}</div>
                          <div><span className="font-bold text-slate-700">Phone:</span> {order.orderInfo.phone || '-'}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10 flex min-h-screen md:h-screen">
        {mobileNavOpen && !isGeneratingPDF && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/50 transition-all duration-300 md:hidden print:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* --- SIDEBAR --- */}
        <aside className={`${isGeneratingPDF ? 'hidden' : 'print:hidden'} hidden md:flex md:w-64 md:flex-col md:border-r md:border-slate-200 md:bg-white`}>
          <div className="flex items-center gap-3 border-b border-slate-100 p-4 md:p-6">
            <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 p-2.5 text-white shadow-lg"><Shirt size={24} /></div>
            <div className="min-w-0 flex-1"><h1 className="truncate font-bold text-lg text-blue-900 leading-tight">ប្រព័ន្ធផលិត</h1><p className="text-xs text-gray-500">T-Shirt Manager</p></div>
          </div>
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            <button onClick={() => setViewMode('dashboard')} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'dashboard' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><Calculator size={20} /> <span>Dashboard</span></div>{dashboardStats.overdueOrders.length > 0 && <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">{dashboardStats.overdueOrders.length}</span>}</button>
            <button onClick={() => { setViewMode('list'); setListFilter('all'); }} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'list' && listFilter === 'all' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><Home size={20} /> <span>ទាំងអស់</span></div></button>
            {!isAdmin && <button onClick={() => { setViewMode('list'); setListFilter('my_tasks'); }} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'list' && listFilter === 'my_tasks' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><Inbox size={20} /> <span>ការងារខ្ញុំ</span></div>{pendingTasksCount > 0 && <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">{pendingTasksCount}</span>}</button>}
            <button onClick={() => { setViewMode('list'); setListFilter('history'); }} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'list' && listFilter === 'history' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><History size={20} /> <span>ប្រវត្តិ {isAdmin && "(ចប់រួចរាល់)"}</span></div></button>
            <button onClick={() => setViewMode('report')} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'report' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><FileText size={20} /> <span>Report</span></div></button>
            <button onClick={() => setViewMode('archive')} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'archive' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><Archive size={20} /> <span>Archive</span></div>{archivedOrders.length > 0 && <span className="bg-slate-200 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">{archivedOrders.length}</span>}</button>
            {isAdmin && <button onClick={() => setViewMode('backup')} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${viewMode === 'backup' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><Archive size={20} /> <span>Backup & Audit</span></button>}
            {isAdmin && <button onClick={() => setViewMode('users')} className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-colors ${viewMode === 'users' ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><div className="flex items-center gap-3"><Settings size={20} /> <span>User Login</span></div></button>}
            {isAdmin && <button onClick={handleNewOrder} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${viewMode === 'form' && !orderInfo.id ? 'bg-blue-50 text-blue-700 font-medium shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}><PlusCircle size={20} /><span>បង្កើតថ្មី</span></button>}
          </nav>
          <div className="border-t border-gray-100 bg-gray-50 p-4">
            <div className="mb-3 flex items-center gap-3"><div className="bg-blue-100 p-2 rounded-full text-blue-600"><User size={20} /></div><div><p className="text-sm font-bold text-gray-800">{currentRoleLabel}</p><p className="text-[10px] text-green-600 flex items-center gap-1">● Online</p></div></div>
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"><LogOut size={16} /> ចាកចេញ (Logout)</button>
          </div>
        </aside>

        {mobileNavOpen && !isGeneratingPDF && (
          <div className="fixed inset-x-4 top-[calc(4.8rem+env(safe-area-inset-top))] z-40 rounded-[28px] border border-white bg-white p-4 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.65)] md:hidden print:hidden">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-blue-100 p-2.5 text-blue-600">
                  <User size={20} />
                </div>
                <div>
                  <p className="text-sm font-black text-slate-900">{currentRoleLabel}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-400">Quick account actions</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-2xl border border-red-200 bg-red-50 p-2 text-red-500 transition hover:bg-red-100"
                  aria-label="Logout"
                >
                  <LogOut size={18} />
                </button>
                <button type="button" onClick={() => setMobileNavOpen(false)} className="rounded-2xl bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-200">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className={`mt-4 grid gap-2 ${isAdmin ? 'grid-cols-2' : 'grid-cols-3'}`}>
              <button
                onClick={() => { setViewMode('dashboard'); setMobileNavOpen(false); }}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'dashboard' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
              >
                Dashboard
              </button>
              <button
                onClick={() => { setViewMode('list'); setListFilter('all'); setMobileNavOpen(false); }}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'list' && listFilter === 'all' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
              >
                All Orders
              </button>
              {!isAdmin && (
                <button
                  onClick={() => { setViewMode('list'); setListFilter('my_tasks'); setMobileNavOpen(false); }}
                  className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'list' && listFilter === 'my_tasks' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
                >
                  My Tasks
                </button>
              )}
              <button
                onClick={() => { setViewMode('list'); setListFilter('history'); setMobileNavOpen(false); }}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'list' && listFilter === 'history' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
              >
                History
              </button>
              <button
                onClick={() => { setViewMode('report'); setMobileNavOpen(false); }}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'report' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
              >
                Report
              </button>
              <button
                onClick={() => { setViewMode('archive'); setMobileNavOpen(false); }}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'archive' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
              >
                Archive
              </button>
              {isAdmin && (
                <button
                  onClick={() => { setViewMode('backup'); setMobileNavOpen(false); }}
                  className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'backup' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
                >
                  Backup & Audit
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => { setViewMode('users'); setMobileNavOpen(false); }}
                  className={`rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${viewMode === 'users' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-50 text-slate-700'}`}
                >
                  User Login
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => { handleNewOrder(); setMobileNavOpen(false); }}
                  className="rounded-2xl bg-slate-50 px-4 py-3 text-left text-sm font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  New Order
                </button>
              )}
            </div>

            <button type="button" onClick={handleLogout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 py-3 text-sm font-bold text-red-600 transition hover:bg-red-100">
              <LogOut size={16} />
              Logout
            </button>
          </div>
        )}

        <div className="flex min-h-screen flex-1 flex-col md:h-screen">
          {!isGeneratingPDF && (
            <header className="sticky top-0 z-20 bg-[linear-gradient(135deg,#0f172a_0%,#172554_52%,#0f8aa6_100%)] text-white shadow-lg md:hidden print:hidden overflow-hidden rounded-b-3xl">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(125,211,252,0.15),transparent_40%),radial-gradient(circle_at_bottom_left,rgba(45,212,191,0.1),transparent_40%)]" />
              <div className="relative flex items-center justify-between gap-3 px-5 pb-5 pt-[calc(1.2rem+env(safe-area-inset-top))]">
                <button onClick={() => setMobileNavOpen(true)} className="flex items-center gap-3 text-left w-full max-w-[70%] transition hover:opacity-80">
                  <div className="shrink-0 rounded-full bg-white/10 p-2.5 text-sky-50 shadow-sm backdrop-blur-md border border-white/10">
                    <User size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-sky-200/90">{currentRoleLabel}</p>
                    <p className="truncate text-base font-black leading-tight text-white mt-0.5">{todayDateString}</p>
                  </div>
                </button>

                <div className="shrink-0 rounded-full border border-white/10 bg-white/10 px-4 py-2 flex items-center gap-2 shadow-inner backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse"></span>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white">Review: {mobileFocusCount}</p>
                </div>
              </div>
            </header>
          )}

          {/* --- MAIN CONTENT --- */}
          <main className={`flex-1 overflow-y-auto overflow-x-hidden ${isGeneratingPDF ? 'bg-white p-0' : 'bg-transparent px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-4 sm:px-5 md:bg-slate-50 md:p-6 md:pb-6 print:bg-white print:p-0'}`}>
            {viewMode === 'dashboard' && (
              <div className="mx-auto max-w-6xl space-y-5 print:hidden">
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-in fade-in slide-in-from-top-4 duration-500">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100">
                      <Grid size={28} className="text-blue-600" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-black text-slate-800 tracking-tight">Dashboard (ផ្ទាំងសង្ខេប)</h2>
                      <p className="text-sm font-medium text-slate-500 mt-0.5">មើលស្ថានភាព order និងការជូនដំណឹង (Alerts) ជាក់ស្តែង</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-col items-start sm:items-end bg-white px-4 py-2.5 rounded-2xl border border-slate-200 shadow-sm">
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">កាលបរិច្ឆេទថ្ងៃនេះ</span>
                      <span className="text-sm font-bold text-slate-700">{todayDateString}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSendRemainingWorkAlert}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:scale-105 active:scale-95"
                    >
                      <Send size={18} />
                      បញ្ជូនរបាយការណ៍ចូល Telegram
                    </button>
                  </div>
                </div>

                {/* Statistics Grid */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-5 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-100 fill-mode-both">
                  <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-500 to-blue-600 p-5 shadow-lg shadow-blue-500/20 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-blue-500/30">
                    <div className="absolute -right-6 -top-6 opacity-20 transition-transform group-hover:rotate-12 group-hover:scale-110">
                      <Box size={100} />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-blue-100">ចូលថ្ងៃនេះ (Today)</p>
                    <div className="mt-4 flex items-end justify-between relative z-10">
                      <p className="text-4xl font-black text-white">{dashboardStats.todayOrders.length}</p>
                      <div className="rounded-xl bg-white/20 p-2 backdrop-blur-sm"><Box size={20} className="text-white" /></div>
                    </div>
                  </div>

                  <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-500 to-cyan-500 p-5 shadow-lg shadow-cyan-500/20 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-cyan-500/30">
                    <div className="absolute -right-6 -top-6 opacity-20 transition-transform group-hover:rotate-12 group-hover:scale-110">
                      <Package size={100} />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-cyan-50">កំពុងដំណើរការ (Active)</p>
                    <div className="mt-4 flex items-end justify-between relative z-10">
                      <p className="text-4xl font-black text-white">{dashboardStats.activeOrders.length}</p>
                      <div className="rounded-xl bg-white/20 p-2 backdrop-blur-sm"><Package size={20} className="text-white" /></div>
                    </div>
                  </div>

                  <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-500 to-red-600 p-5 shadow-lg shadow-red-500/20 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-red-500/30">
                    <div className="absolute -right-6 -top-6 opacity-20 transition-transform group-hover:rotate-12 group-hover:scale-110">
                      <AlertCircle size={100} />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-red-100">ហួសថ្ងៃ (Overdue)</p>
                    <div className="mt-4 flex items-end justify-between relative z-10">
                      <p className="text-4xl font-black text-white">{dashboardStats.overdueOrders.length}</p>
                      <div className="rounded-xl bg-white/20 p-2 backdrop-blur-sm"><AlertCircle size={20} className="text-white" /></div>
                    </div>
                  </div>

                  <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 p-5 shadow-lg shadow-orange-500/20 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-orange-500/30">
                    <div className="absolute -right-6 -top-6 opacity-20 transition-transform group-hover:-rotate-12 group-hover:scale-110">
                      <Clock size={100} />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-orange-50">ជិតដល់ថ្ងៃ (Due Soon)</p>
                    <div className="mt-4 flex items-end justify-between relative z-10">
                      <p className="text-4xl font-black text-white">{dashboardStats.dueSoonOrders.length}</p>
                      <div className="rounded-xl bg-white/20 p-2 backdrop-blur-sm"><Clock size={20} className="text-white" /></div>
                    </div>
                  </div>

                  <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-500 p-5 shadow-lg shadow-emerald-500/20 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-emerald-500/30">
                    <div className="absolute -right-6 -top-6 opacity-20 transition-transform group-hover:rotate-12 group-hover:scale-110">
                      <CheckCircle size={100} />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-emerald-50">រួចរាល់ (Completed)</p>
                    <div className="mt-4 flex items-end justify-between relative z-10">
                      <p className="text-4xl font-black text-white">{dashboardStats.completedOrders.length}</p>
                      <div className="rounded-xl bg-white/20 p-2 backdrop-blur-sm"><CheckCircle size={20} className="text-white" /></div>
                    </div>
                  </div>
                </div>

                {(dashboardStats.overdueOrders.length > 0 || dashboardStats.dueSoonOrders.length > 0) && (
                  <div className="rounded-2xl bg-gradient-to-r from-red-500 to-orange-500 p-1 shadow-lg shadow-red-500/20 animate-in fade-in zoom-in duration-500">
                    <div className="rounded-xl bg-white/95 backdrop-blur-sm px-6 py-5 flex flex-col sm:flex-row items-center gap-5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                        <AlertTriangle size={28} className="animate-pulse" />
                      </div>
                      <div>
                        <h4 className="text-lg font-black text-slate-800">សូមប្រុងប្រយ័ត្ន (Attention Needed)</h4>
                        <p className="mt-1 text-sm font-medium text-slate-600">
                          បច្ចុប្បន្នមាន <span className="font-black text-red-600">{dashboardStats.overdueOrders.length} order</span> ដែលហួសកាលកំណត់ និង <span className="font-black text-orange-600">{dashboardStats.dueSoonOrders.length} order</span> ទៀតដែលជិតដល់ថ្ងៃប្រគល់។
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-6 lg:grid-cols-2 animate-in fade-in slide-in-from-bottom-8 duration-700 delay-200 fill-mode-both">
                  <section className="flex flex-col overflow-hidden rounded-3xl border-2 border-red-100 bg-white shadow-xl shadow-red-500/5">
                    <div className="flex items-center justify-between border-b-2 border-red-50 bg-gradient-to-r from-red-50 to-white px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-red-100 p-2"><AlertCircle size={20} className="text-red-600" /></div>
                        <h3 className="text-lg font-black text-red-700">Overdue Orders</h3>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-sm font-black text-white shadow-sm">{dashboardStats.overdueOrders.length}</span>
                    </div>
                    <div className="flex-1 p-3 bg-slate-50/50">
                      {dashboardStats.overdueOrders.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                          <div className="rounded-full bg-slate-100 p-4 mb-3"><CheckCircle size={32} className="text-slate-300" /></div>
                          <p className="text-sm font-bold text-slate-400">មិនមាន order ហួស deadline ទេ</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dashboardStats.overdueOrders.slice(0, 8).map((order) => {
                            const deadlineMeta = getDeadlineMeta(order);
                            return (
                              <button key={order.id} type="button" onClick={() => handleLoad(order)} className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-transparent bg-white p-4 text-left shadow-sm transition-all hover:border-red-100 hover:bg-red-50/50 hover:shadow-md">
                                <div className="min-w-0">
                                  <p className="truncate font-mono text-sm font-black text-red-700 group-hover:text-red-600">{order.orderInfo.poNumber}</p>
                                  <p className="mt-1 truncate text-sm font-bold text-slate-800">{order.orderInfo.customer || 'គ្មានឈ្មោះ'}</p>
                                  <p className="mt-1 text-xs font-semibold text-slate-500">{getReportStatusLabel(order)}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-sm font-black text-slate-700">{order.orderInfo.deadline || '-'}</p>
                                  <span className={`mt-1.5 inline-flex rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wider shadow-sm ${deadlineMeta.className}`}>{deadlineMeta.label}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="flex flex-col overflow-hidden rounded-3xl border-2 border-orange-100 bg-white shadow-xl shadow-orange-500/5">
                    <div className="flex items-center justify-between border-b-2 border-orange-50 bg-gradient-to-r from-orange-50 to-white px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-orange-100 p-2"><Clock size={20} className="text-orange-600" /></div>
                        <h3 className="text-lg font-black text-orange-700">Due Soon (ជិតដល់ថ្ងៃ)</h3>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 text-sm font-black text-white shadow-sm">{dashboardStats.dueSoonOrders.length}</span>
                    </div>
                    <div className="flex-1 p-3 bg-slate-50/50">
                      {dashboardStats.dueSoonOrders.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                          <div className="rounded-full bg-slate-100 p-4 mb-3"><CheckCircle size={32} className="text-slate-300" /></div>
                          <p className="text-sm font-bold text-slate-400">មិនមាន order ជិត deadline ទេ</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dashboardStats.dueSoonOrders.slice(0, 8).map((order) => {
                            const deadlineMeta = getDeadlineMeta(order);
                            return (
                              <button key={order.id} type="button" onClick={() => handleLoad(order)} className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-transparent bg-white p-4 text-left shadow-sm transition-all hover:border-orange-100 hover:bg-orange-50/50 hover:shadow-md">
                                <div className="min-w-0">
                                  <p className="truncate font-mono text-sm font-black text-orange-700 group-hover:text-orange-600">{order.orderInfo.poNumber}</p>
                                  <p className="mt-1 truncate text-sm font-bold text-slate-800">{order.orderInfo.customer || 'គ្មានឈ្មោះ'}</p>
                                  <p className="mt-1 text-xs font-semibold text-slate-500">{getReportStatusLabel(order)}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-sm font-black text-slate-700">{order.orderInfo.deadline || '-'}</p>
                                  <span className={`mt-1.5 inline-flex rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wider shadow-sm ${deadlineMeta.className}`}>{deadlineMeta.label}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* LIST VIEW */}
            {viewMode === 'list' && (
              <div className="max-w-6xl mx-auto space-y-6 print:hidden">
                <div className="hidden flex-col gap-4 md:flex md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800 md:text-2xl">{listTitle}</h2>
                    <p className="mt-1 text-sm text-gray-500">{listDescription}</p>
                  </div>
                  <div className="hidden w-full items-center gap-2 md:flex md:w-auto">
                    <div className="relative w-72">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                      <input ref={desktopSearchInputRef} type="text" placeholder="ស្វែងរក / Scan QR..." className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-10 text-sm font-medium text-slate-700 outline-none shadow-sm transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                      <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 cursor-pointer hover:text-blue-500 transition" onClick={() => setShowScanner(true)}><ScanLine size={16} /></div>
                    </div>
                    <div className="relative">
                      <input
                        type="date"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        className="h-11 rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-slate-600 outline-none shadow-sm transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100"
                        aria-label="Filter by deadline"
                      />
                      {dateFilter && (
                        <button
                          type="button"
                          onClick={() => setDateFilter('')}
                          className="absolute -right-2 -top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-white shadow-sm transition hover:bg-slate-900"
                          aria-label="Clear deadline filter"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-4 md:hidden">
                  <section className="relative overflow-hidden rounded-[28px] border border-white bg-gradient-to-br from-white via-slate-50 to-blue-50 p-5 shadow-[0_8px_30px_rgb(15,23,42,0.08)]">
                    <div className="relative flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-[24px] font-black leading-[1.1] tracking-tight text-slate-800">{listTitle}</h2>
                        <p className="mt-1.5 max-w-[17rem] text-[13px] leading-5 text-slate-500">{listDescription}</p>
                      </div>
                      {isAdmin && (
                        <button onClick={handleNewOrder} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2.5 text-[13px] font-black text-white shadow-md shadow-blue-500/30 transition hover:bg-blue-700 active:scale-95">
                          <PlusCircle size={16} strokeWidth={2.5} />
                          New Order
                        </button>
                      )}
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-3">
                      <div className="rounded-[20px] bg-white p-3.5 shadow-sm border border-slate-100">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">All</p>
                        <p className="mt-1 text-3xl font-black text-slate-800">{savedOrders.length}</p>
                      </div>
                      <div className="rounded-[20px] bg-white p-3.5 shadow-sm border border-slate-100">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Live</p>
                        <p className="mt-1 text-3xl font-black text-blue-600">{inProductionCount}</p>
                      </div>
                      <div className="rounded-[20px] bg-gradient-to-br from-indigo-50 to-purple-50 p-3.5 shadow-sm border border-indigo-100">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-500 line-clamp-1">{mobileFocusLabel}</p>
                        <p className="mt-1 text-3xl font-black text-indigo-700">{mobileFocusCount}</p>
                      </div>
                    </div>
                  </section>

                  <section className="sticky top-[76px] z-10 rounded-[26px] border border-white/80 bg-white/95 p-3.5 shadow-[0_20px_48px_-30px_rgba(15,23,42,0.4)] backdrop-blur-xl">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input
                          ref={mobileSearchInputRef}
                          type="text"
                          placeholder="ស្វែងរកលេខ PO ឬអតិថិជន"
                          inputMode="search"
                          enterKeyHint="search"
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-10 pr-4 text-[15px] font-medium text-slate-700 outline-none shadow-inner shadow-slate-100/80 transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100 placeholder:text-slate-400"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                        />
                      </div>
                      <button type="button" onClick={() => setShowScanner(true)} className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600" aria-label="Scan QR">
                        <ScanLine size={18} />
                      </button>
                    </div>
                    <div className="relative mt-2.5">
                      <input
                        type="date"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 px-3 text-sm font-bold text-slate-600 outline-none shadow-inner shadow-slate-100/80 transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100"
                        aria-label="Filter by deadline"
                      />
                      {dateFilter && (
                        <button
                          type="button"
                          onClick={() => setDateFilter('')}
                          className="absolute right-3 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-slate-700 text-white shadow-sm transition hover:bg-slate-900"
                          aria-label="Clear deadline filter"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <p className="mt-2.5 px-1 text-[11px] font-medium text-slate-400">Quick search, scan, and open orders with one tap.</p>
                  </section>
                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm italic text-gray-400">
                      មិនទាន់មាន Order
                    </div>
                  ) : filteredOrders.map((order) => {
                    const statusMeta = getOrderStatusMeta(order);
                    const deadlineMeta = getDeadlineMeta(order);
                    const { action } = getOrderListUiMeta(order);
                    return (
                      <div key={order.id} className="group overflow-hidden rounded-[24px] border border-slate-200/60 bg-gradient-to-b from-white to-slate-50/50 shadow-[0_8px_30px_rgb(15,23,42,0.08)] transition-all active:scale-[0.98]">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleLoad(order)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleLoad(order);
                            }
                          }}
                          className="cursor-pointer p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">PO Number</p>
                              <p className="mt-1 truncate font-mono text-[19px] font-black text-blue-700">{order.orderInfo.poNumber}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-black shadow-sm ${statusMeta.className}`}>{statusMeta.label}</span>
                          </div>
                          <div className="mt-4 rounded-[20px] border border-slate-100 bg-white p-3 shadow-sm">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Customer</p>
                                <button type="button" onClick={(event) => openCustomerHistory(order.orderInfo.customer, event)} className="mt-1 max-w-full truncate text-left text-sm font-black text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-700">
                                  {order.orderInfo.customer || '-'}
                                </button>
                              </div>
                              <div className="rounded-2xl bg-slate-50 px-3 py-2 text-right shadow-inner">
                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Qty</p>
                                <p className="mt-1 text-[15px] font-black text-slate-900">{order.orderInfo.quantity} pcs</p>
                              </div>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-3 rounded-[16px] bg-slate-50 px-4 py-3 shadow-inner border border-slate-100/60">
                              <div className="flex items-center gap-2 text-slate-400">
                                <Clock size={14} />
                                <p className="text-[10px] font-bold uppercase tracking-[0.18em]">Deadline</p>
                              </div>
                              <div className="text-right">
                                <p className="text-[13px] font-black text-slate-900">{order.orderInfo.deadline || '-'}</p>
                                <span className={`mt-1 inline-flex rounded-md border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${deadlineMeta.className}`}>{deadlineMeta.label}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="border-t border-slate-100/80 bg-slate-50/50 px-4 py-3.5">
                          <div className={`grid gap-3 ${(action || isAdmin) ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            <button type="button" onClick={() => handleLoad(order)} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 ${isAdmin ? 'order-2' : ''}`}>
                              <Eye size={18} />
                              Open
                            </button>
                            {isAdmin ? (
                              <button type="button" onClick={(e) => handleDelete(order.id, e)} className="order-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-600 shadow-sm transition hover:bg-red-100">
                                <Trash2 size={18} />
                                លុប Order
                              </button>
                            ) : action ? (
                              <div className="flex flex-col gap-2">
                                <button type="button" onClick={action.onPress} className={getActionButtonClassName(action.tone, 'mobile')}>
                                  <action.IconComponent size={16} />
                                  {action.label}
                                </button>
                                {action.secondaryAction && (
                                  <button type="button" onClick={action.secondaryAction.onPress} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-bold text-purple-700 shadow-sm transition hover:bg-purple-100">
                                    <action.secondaryAction.IconComponent size={14} />
                                    {action.secondaryAction.label}
                                  </button>
                                )}
                              </div>
                            ) : null}
                          </div>
                        </div>
                        {globalThis.__tapavShowDuplicateDelete === true && isAdmin && (
                          <div className="border-t border-slate-100 px-3.5 py-3 pt-0">
                            <button onClick={(e) => handleDelete(order.id, e)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100">
                              <Trash2 size={16} />
                              លុប Order
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold border-b border-gray-200">
                        <tr><th className="p-4">PO Number</th><th className="p-4">អតិថិជន</th><th className="p-4">ចំនួន</th><th className="p-4">ថ្ងៃកំណត់</th><th className="p-4">ស្ថានភាព</th><th className="p-4 text-right">សកម្មភាព</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm">
                        {filteredOrders.length === 0 ? <tr><td colSpan="6" className="p-8 text-center text-gray-400 italic">គ្មានទិន្នន័យ</td></tr> : filteredOrders.map(order => {
                          let displayStatus = null;
                          let actionButton = null;
                          const deadlineMeta = getDeadlineMeta(order);
                          const sData = order.stepsData || {};
                          const orderStatus = order.orderInfo.status || 'pending_operation';
                          const startStep = order.orderInfo.startStep || 0;

                          if (orderStatus === 'pending_operation') {
                            if (isOperation) {
                              displayStatus = <span className="text-purple-600 font-bold bg-purple-50 px-2 py-1 rounded text-xs">រង់ចាំការអនុម័ត</span>;
                              actionButton = <button onClick={(e) => { e.stopPropagation(); openApproveModal(order) }} className="bg-purple-600 text-white px-3 py-1.5 rounded-md hover:bg-purple-700 text-xs font-bold shadow-sm flex items-center gap-1"><Send size={12} /> ផ្ញើទៅផលិត</button>;
                            } else { displayStatus = <span className="text-gray-400 font-bold bg-gray-50 px-2 py-1 rounded text-xs flex items-center gap-1"><Lock size={12} /> រង់ចាំ Operation</span>; }
                          } else {
                            const pendingReceiveUndo = getPendingReceiveUndo(order);
                            if (isOperation && pendingReceiveUndo) {
                              displayStatus = <span className="text-red-700 font-bold bg-red-50 px-2 py-1 rounded text-xs">ស្នើដក Receive: {STEPS[pendingReceiveUndo.stepIndex]?.label}</span>;
                              actionButton = <button onClick={(e) => { e.stopPropagation(); approveReceiveUndo(order, pendingReceiveUndo.stepIndex); }} className="bg-purple-600 text-white px-3 py-1.5 rounded-md hover:bg-purple-700 text-xs font-bold shadow-sm flex items-center gap-1"><RefreshCw size={12} /> អនុញ្ញាតដក Receive</button>;
                            }
                            if (!displayStatus) {
                            if (listFilter === 'my_tasks' && !isAdmin && !isOperation) {
                              const activeStepIndex = STEPS.findIndex((step, idx) => {
                                const isMyRole = currentRole.permissions.includes(idx);
                                const stepStatus = sData[idx]?.status || 'pending';
                                const ready = isStepReady(idx, sData, startStep);
                                return isMyRole && ((stepStatus === 'pending' && ready) || stepStatus === 'in_progress');
                              });
                              if (activeStepIndex !== -1) {
                                const currentStatus = sData[activeStepIndex]?.status || 'pending';
                                if (currentStatus === 'pending') {
                                  displayStatus = <span className="text-blue-600 font-bold bg-blue-50 px-2 py-1 rounded text-xs flex items-center gap-1"><Play size={12} /> រង់ចាំអ្នកទទួល</span>;
                                  actionButton = <button onClick={(e) => { e.stopPropagation(); openReceiveModal(order, activeStepIndex) }} className="bg-blue-600 text-white px-3 py-1.5 rounded-md hover:bg-blue-700 text-xs font-bold shadow-sm">ទទួល (Receive)</button>;
                                } else if (currentStatus === 'in_progress') {
                                  if (sData[activeStepIndex]?.receiveUndoRequest?.status === 'pending') {
                                    displayStatus = <span className="text-red-700 font-bold bg-red-50 px-2 py-1 rounded text-xs">រង់ចាំ Operation អនុញ្ញាតដក Receive</span>;
                                  } else {
                                    displayStatus = <span className="text-orange-600 font-bold bg-orange-50 px-2 py-1 rounded text-xs flex items-center gap-1"><RefreshCw size={12} className="animate-spin" /> កំពុងធ្វើ...</span>;
                                    actionButton = (
                                      <div className="flex flex-col items-end gap-1">
                                        <button onClick={(e) => { e.stopPropagation(); openConfirmComplete(order, activeStepIndex) }} className="bg-green-600 text-white px-3 py-1.5 rounded-md hover:bg-green-700 text-xs font-bold shadow-sm">បញ្ចប់ (Finish)</button>
                                        <button onClick={(e) => { e.stopPropagation(); requestReceiveUndo(order, activeStepIndex); }} className="text-purple-700 hover:text-purple-900 text-[10px] font-bold">ស្នើដក Receive</button>
                                      </div>
                                    );
                                  }
                                }
                              }
                            }
                            if (!displayStatus) {
                              let lastStepIndex = -1;
                              Object.keys(sData).forEach(k => { if (parseInt(k) > lastStepIndex) lastStepIndex = parseInt(k); });
                              if (lastStepIndex > -1) {
                                const lastStep = sData[lastStepIndex];
                                const nextStepIndex = Number.isInteger(lastStep?.nextStepIndex) ? lastStep.nextStepIndex : null;
                                const nextStep = nextStepIndex !== null ? STEPS[nextStepIndex] : null;
                                const nextStepData = nextStepIndex !== null ? sData[nextStepIndex] : null;
                                displayStatus = (
                                  <div className="flex flex-col items-start gap-1">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${lastStep.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                      {lastStep.status === 'completed' ? 'បានបញ្ចប់: ' : ''}{STEPS[lastStepIndex]?.label}
                                    </span>
                                    {lastStep.status === 'completed' && nextStep && (
                                      <span className={`text-[10px] font-bold ${nextStepData?.receivedAt ? 'text-green-700' : 'text-amber-700'}`}>
                                        បញ្ជូនទៅ: {nextStep.label} · {nextStepData?.receivedAt ? 'បានទទួល' : 'មិនទាន់ទទួល'} {(nextStepData?.quantity ?? lastStep.quantity) ? `· ${nextStepData?.quantity ?? lastStep.quantity} pcs` : ''}
                                      </span>
                                    )}
                                  </div>
                                );
                              } else { displayStatus = <span className="text-blue-600 bg-blue-50 px-2 py-1 rounded text-xs">កំពុងផលិត</span>; }
                            }
                          }
                          }
                          return (
                            <tr key={order.id} className="hover:bg-blue-50 transition cursor-pointer group" onClick={() => handleLoad(order)}>
                              <td className="p-4 font-mono font-bold text-blue-600">{order.orderInfo.poNumber}</td>
                              <td className="p-4 font-medium text-gray-900">
                                <button type="button" onClick={(event) => openCustomerHistory(order.orderInfo.customer, event)} className="text-left font-medium underline decoration-slate-300 underline-offset-4 hover:text-blue-700">
                                  {order.orderInfo.customer}
                                </button>
                              </td>
                              <td className="p-4"><span className="bg-gray-100 text-gray-600 px-2 py-1 rounded font-bold">{order.orderInfo.quantity}</span></td>
                              <td className="p-4">
                                <div className="font-medium text-gray-700">{order.orderInfo.deadline || '-'}</div>
                                <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${deadlineMeta.className}`}>{deadlineMeta.label}</span>
                              </td>
                              <td className="p-4">{displayStatus}</td>
                              <td className="p-4 text-right">
                                {actionButton ? (
                                  <>{actionButton}</> // ធានាថាវាជា React Element ត្រឹមត្រូវ
                                ) : (
                                  isAdmin && (<button onClick={(e) => handleDelete(order.id, e)} className="text-red-400 hover:text-red-600 p-2 rounded-full hover:bg-red-50 transition opacity-0 group-hover:opacity-100"><Trash2 size={16} /></button>)
                                )}
                              </td>
                            </tr>
                          )
                        })
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* FORM VIEW */}
            {viewMode === 'report' && (
              <div className="mx-auto max-w-6xl space-y-5 print:hidden">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800 md:text-2xl">Report</h2>
                    <p className="mt-1 text-sm text-gray-500">ទិន្នន័យភ្ញៀវ និង order ទាំងអស់</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportReport}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700"
                  >
                    <FileDown size={18} />
                    Export CSV
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase text-slate-400">Orders</p>
                    <p className="mt-2 text-2xl font-black text-slate-900">{reportOrders.length}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase text-slate-400">Customers</p>
                    <p className="mt-2 text-2xl font-black text-slate-900">{new Set(reportOrders.map((order) => order?.orderInfo?.customer).filter(Boolean)).size}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase text-slate-400">Quantity</p>
                    <p className="mt-2 text-2xl font-black text-slate-900">{reportOrders.reduce((total, order) => total + (parseInt(order?.orderInfo?.quantity) || 0), 0)}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold uppercase text-slate-400">Production</p>
                    <p className="mt-2 text-2xl font-black text-slate-900">{reportOrders.filter((order) => order?.orderInfo?.status === 'production').length}</p>
                  </div>
                </div>

                <div className="space-y-3 md:hidden">
                  {reportOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm italic text-gray-400">គ្មានទិន្នន័យ</div>
                  ) : reportOrders.map((order) => (
                    <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-sm font-black text-blue-600">{order?.orderInfo?.poNumber || '-'}</p>
                          <button type="button" onClick={(event) => openCustomerHistory(order?.orderInfo?.customer, event)} className="mt-1 max-w-full truncate text-left text-base font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-700">{order?.orderInfo?.customer || '-'}</button>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{order?.orderInfo?.quantity || 0}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                        <div><span className="font-bold text-slate-700">Phone:</span> {order?.orderInfo?.phone || '-'}</div>
                        <div><span className="font-bold text-slate-700">Deadline:</span> {order?.orderInfo?.deadline || '-'}</div>
                        <div><span className="font-bold text-slate-700">Date:</span> {order?.orderInfo?.date || '-'}</div>
                        <div><span className="font-bold text-slate-700">Status:</span> {getReportStatusLabel(order)}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                        <tr>
                          <th className="p-4">PO Number</th>
                          <th className="p-4">Customer</th>
                          <th className="p-4">Phone</th>
                          <th className="p-4">Order Date</th>
                          <th className="p-4">Deadline</th>
                          <th className="p-4">Qty</th>
                          <th className="p-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm">
                        {reportOrders.length === 0 ? (
                          <tr><td colSpan="7" className="p-8 text-center italic text-gray-400">គ្មានទិន្នន័យ</td></tr>
                        ) : reportOrders.map((order) => (
                          <tr key={order.id} className="transition hover:bg-blue-50">
                            <td className="p-4 font-mono font-bold text-blue-600">{order?.orderInfo?.poNumber || '-'}</td>
                            <td className="p-4 font-medium text-gray-900">
                              <button type="button" onClick={(event) => openCustomerHistory(order?.orderInfo?.customer, event)} className="text-left font-medium underline decoration-slate-300 underline-offset-4 hover:text-blue-700">
                                {order?.orderInfo?.customer || '-'}
                              </button>
                            </td>
                            <td className="p-4 text-gray-500">
                              <div className="flex items-center gap-2">
                                <span>{order?.orderInfo?.phone || '-'}</span>
                                <TelegramCustomerIcon phone={order?.orderInfo?.phone} size={16} showLabel={false} />
                              </div>
                            </td>
                            <td className="p-4 text-gray-500">{order?.orderInfo?.date || '-'}</td>
                            <td className="p-4 font-medium text-gray-700">{order?.orderInfo?.deadline || '-'}</td>
                            <td className="p-4"><span className="rounded bg-gray-100 px-2 py-1 font-bold text-gray-600">{order?.orderInfo?.quantity || 0}</span></td>
                            <td className="p-4 text-gray-500">{getReportStatusLabel(order)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'archive' && (
              <div className="mx-auto max-w-6xl space-y-5 print:hidden">
                <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800 md:text-2xl">Completed Archive</h2>
                    <p className="mt-1 text-sm text-gray-500">Order ដែលបានបញ្ចប់ ត្រូវបានរក្សាទុកទីនេះ ដើម្បីឱ្យ list ស្អាត។</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700">{archivedOrders.length} archived</span>
                </div>

                <div className="space-y-3 md:hidden">
                  {archivedOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm italic text-gray-400">មិនទាន់មាន completed orders</div>
                  ) : archivedOrders.map((order) => (
                    <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-sm font-black text-blue-600">{order.orderInfo.poNumber || '-'}</p>
                          <button type="button" onClick={(event) => openCustomerHistory(order.orderInfo.customer, event)} className="mt-1 max-w-full truncate text-left text-base font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-700">{order.orderInfo.customer || '-'}</button>
                        </div>
                        <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">Completed</span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                        <div><span className="font-bold text-slate-700">Date:</span> {order.orderInfo.date || '-'}</div>
                        <div><span className="font-bold text-slate-700">Deadline:</span> {order.orderInfo.deadline || '-'}</div>
                        <div><span className="font-bold text-slate-700">Qty:</span> {order.orderInfo.quantity || 0}</div>
                        <div><span className="font-bold text-slate-700">Status:</span> {getReportStatusLabel(order)}</div>
                      </div>
                      <button type="button" onClick={() => handleLoad(order)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">
                        <Eye size={16} />
                        Open
                      </button>
                    </div>
                  ))}
                </div>

                <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                        <tr>
                          <th className="p-4">PO Number</th>
                          <th className="p-4">Customer</th>
                          <th className="p-4">Order Date</th>
                          <th className="p-4">Deadline</th>
                          <th className="p-4">Qty</th>
                          <th className="p-4">Status</th>
                          <th className="p-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm">
                        {archivedOrders.length === 0 ? (
                          <tr><td colSpan="7" className="p-8 text-center italic text-gray-400">មិនទាន់មាន completed orders</td></tr>
                        ) : archivedOrders.map((order) => (
                          <tr key={order.id} className="transition hover:bg-green-50">
                            <td className="p-4 font-mono font-bold text-blue-600">{order.orderInfo.poNumber || '-'}</td>
                            <td className="p-4 font-medium text-gray-900">
                              <button type="button" onClick={(event) => openCustomerHistory(order.orderInfo.customer, event)} className="text-left font-medium underline decoration-slate-300 underline-offset-4 hover:text-blue-700">
                                {order.orderInfo.customer || '-'}
                              </button>
                            </td>
                            <td className="p-4 text-gray-500">{order.orderInfo.date || '-'}</td>
                            <td className="p-4 text-gray-500">{order.orderInfo.deadline || '-'}</td>
                            <td className="p-4"><span className="rounded bg-gray-100 px-2 py-1 font-bold text-gray-600">{order.orderInfo.quantity || 0}</span></td>
                            <td className="p-4 text-gray-500">{getReportStatusLabel(order)}</td>
                            <td className="p-4 text-right">
                              <button type="button" onClick={() => handleLoad(order)} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200">
                                <Eye size={14} />
                                Open
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'backup' && isAdmin && (
              <div className="mx-auto max-w-6xl space-y-5 print:hidden">
                <div>
                  <h2 className="text-xl font-bold text-gray-800 md:text-2xl">Backup & Audit Log</h2>
                  <p className="mt-1 text-sm text-gray-500">ទាញយក backup ឬពិនិត្យប្រវត្តិការកែប្រែទិន្នន័យ។</p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="rounded-xl bg-blue-50 p-2 text-blue-600"><FileDown size={22} /></div>
                      <div>
                        <h3 className="font-bold text-slate-900">Export Backup</h3>
                        <p className="text-xs text-slate-500">រក្សាទុក {savedOrders.length} orders ជា JSON file</p>
                      </div>
                    </div>
                    <button type="button" onClick={handleExportBackup} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700">
                      <FileDown size={18} /> ទាញយក Backup
                    </button>
                  </div>

                  <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="rounded-xl bg-amber-50 p-2 text-amber-600"><Upload size={22} /></div>
                      <div>
                        <h3 className="font-bold text-slate-900">Import Backup</h3>
                        <p className="text-xs text-slate-500">ស្តារ orders ពី JSON backup file</p>
                      </div>
                    </div>
                    <input ref={backupFileInputRef} type="file" accept="application/json,.json" onChange={handleImportBackup} className="hidden" />
                    <button type="button" disabled={backupImporting} onClick={() => backupFileInputRef.current?.click()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-700 transition hover:bg-amber-100 disabled:opacity-60">
                      <Upload size={18} /> {backupImporting ? 'កំពុងស្តារ...' : 'ជ្រើសរើស Backup'}
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <h3 className="font-bold text-slate-900">Audit Log</h3>
                    <p className="mt-1 text-xs text-slate-500">បង្ហាញប្រវត្តិចុងក្រោយរហូតដល់ 200 សកម្មភាព</p>
                  </div>
                  {displayedAuditLogs.length === 0 ? (
                    <p className="p-8 text-center text-sm italic text-slate-400">មិនទាន់មានប្រវត្តិ</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                          <tr><th className="px-5 py-3">Time</th><th className="px-5 py-3">Action</th><th className="px-5 py-3">PO</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Details</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {displayedAuditLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50">
                              <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">{log.timestamp ? new Date(log.timestamp).toLocaleString() : '-'}</td>
                              <td className="px-5 py-3 font-bold text-blue-700">{log.action || '-'}</td>
                              <td className="px-5 py-3 font-mono text-xs text-slate-700">{log.poNumber || '-'}</td>
                              <td className="px-5 py-3 text-xs font-semibold text-slate-500">{log.role || '-'}</td>
                              <td className="px-5 py-3 text-slate-600">{log.details || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'users' && isAdmin && (
              <div className="mx-auto max-w-5xl space-y-5 print:hidden">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-800 md:text-2xl">User Login</h2>
                    <p className="mt-1 text-sm text-gray-500">Admin អាចប្តូរ password និងបិទ/បើក login សម្រាប់ role នីមួយៗ។</p>
                  </div>
                  <button
                    type="button"
                    onClick={resetRoleLogins}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                  >
                    <RefreshCw size={16} />
                    Reset Default
                  </button>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">
                  Admin login មិនអាចបិទបានទេ។ Passwords ត្រូវបានរក្សាទុកក្នុង browser local storage របស់ device នេះ។
                </div>

                <div className="grid gap-3">
                  {Object.values(ROLES).map((role) => {
                    const isRoleAdmin = role.id === 'admin';
                    const enabled = roleEnabled[role.id] !== false || isRoleAdmin;
                    return (
                      <div key={role.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-black text-slate-900">{role.label}</p>
                            <p className="mt-1 text-xs font-medium text-slate-400">{role.id}</p>
                          </div>
                          <div className="flex flex-col gap-2 md:w-[24rem] md:flex-row md:items-center">
                            <input
                              type="text"
                              value={rolePasswords[role.id] ?? ''}
                              onChange={(e) => updateRolePassword(role.id, e.target.value)}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-100"
                              placeholder="Password"
                            />
                            <label className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-bold ${enabled ? 'border-green-200 bg-green-50 text-green-700' : 'border-slate-200 bg-slate-50 text-slate-400'} ${isRoleAdmin ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                              <input
                                type="checkbox"
                                checked={enabled}
                                disabled={isRoleAdmin}
                                onChange={(e) => updateRoleEnabled(role.id, e.target.checked)}
                                className="h-4 w-4"
                              />
                              {enabled ? 'Enabled' : 'Disabled'}
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Telegram Alert Settings */}
                <div className="rounded-3xl bg-white border border-slate-200 shadow-xl overflow-hidden mt-8 transition-all hover:shadow-2xl">
                  {/* Header */}
                  <div className="bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-white">
                      <h3 className="text-2xl font-extrabold flex items-center gap-3">
                        <div className="p-2 bg-white/20 rounded-xl backdrop-blur-sm border border-white/20">
                          <Send size={24} className="text-white" />
                        </div>
                        ការកំណត់ Telegram Alert
                      </h3>
                      <p className="text-sm text-blue-50 mt-2 font-medium opacity-90 max-w-xl">
                        គ្រប់គ្រងការជូនដំណឹងទៅកាន់ Telegram (Bot Token, Chat ID) និងកំណត់កាលវិភាគបញ្ជូនរបាយការណ៍សរុប។
                      </p>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={telegramConfig.enabled}
                        onChange={(e) => setTelegramConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                      />
                      <div className="w-16 h-8 bg-black/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-7 after:w-7 after:transition-all peer-checked:bg-green-400"></div>
                      <span className="ml-3 text-sm font-bold text-white uppercase tracking-wider">
                        {telegramConfig.enabled ? 'បើក (On)' : 'បិទ (Off)'}
                      </span>
                    </label>
                  </div>

                  {telegramConfig.enabled && (
                    <div className="p-6 md:p-8 space-y-8 animate-in fade-in slide-in-from-top-4 duration-500">

                      {/* Connection Section */}
                      <div className="space-y-5">
                        <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 border-b-2 border-slate-100 pb-3">
                          <Shield size={18} className="text-blue-500" /> ការតភ្ជាប់ (Connection Setup)
                        </h4>

                        <div className="grid gap-6 md:grid-cols-2">
                          <div className="flex flex-col gap-2 md:col-span-2">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">របៀបផ្ញើ (Delivery Mode)</label>
                            <div className="flex bg-slate-100 p-1.5 rounded-2xl shadow-inner">
                              <button
                                type="button"
                                onClick={() => setTelegramConfig(prev => ({ ...prev, useProxy: false }))}
                                className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm transition-all ${!telegramConfig.useProxy ? 'bg-white text-blue-600 shadow-md transform scale-[1.01]' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                              >
                                ⚡ ផ្ញើផ្ទាល់ (Direct Send)
                              </button>
                              <button
                                type="button"
                                onClick={() => setTelegramConfig(prev => ({ ...prev, useProxy: true }))}
                                className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm transition-all ${telegramConfig.useProxy ? 'bg-white text-blue-600 shadow-md transform scale-[1.01]' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                              >
                                🌐 តាម Proxy Server
                              </button>
                            </div>
                          </div>

                          {!telegramConfig.useProxy ? (
                            <div className="flex flex-col gap-2 md:col-span-2 group">
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Bot Token</label>
                              <div className="relative">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-slate-400 group-focus-within:text-blue-500 transition-colors">
                                  <Lock size={18} />
                                </div>
                                <input
                                  type="text"
                                  value={telegramConfig.botToken || ''}
                                  onChange={(e) => setTelegramConfig(prev => ({ ...prev, botToken: e.target.value }))}
                                  className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 pl-12 pr-4 py-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                                  placeholder="ឧទាហរណ៍៖ 8758472072:AAFu4RY..."
                                />
                              </div>
                              <p className="text-[11px] font-medium text-slate-400 pl-1">បង្កើត bot តាមរយៈ <span className="text-blue-500">@BotFather</span> នៅក្នុង Telegram ដើម្បីទទួលបាន Token នេះ។</p>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-2 md:col-span-2 group">
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Proxy URL</label>
                              <div className="relative">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-slate-400 group-focus-within:text-blue-500 transition-colors">
                                  <Lock size={18} />
                                </div>
                                <input
                                  type="text"
                                  value={telegramConfig.proxyUrl || ''}
                                  onChange={(e) => setTelegramConfig(prev => ({ ...prev, proxyUrl: e.target.value }))}
                                  className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 pl-12 pr-4 py-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                                  placeholder="ឧទាហរណ៍៖ http://localhost:8787/telegram/send"
                                />
                              </div>
                            </div>
                          )}

                          <div className="flex flex-col gap-2 md:col-span-2 group">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Default Chat ID (គ្រុបគោលដៅ)</label>
                            <div className="relative">
                              <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-slate-400 group-focus-within:text-blue-500 transition-colors">
                                <User size={18} />
                              </div>
                              <input
                                type="text"
                                value={telegramConfig.defaultChatId || ''}
                                onChange={(e) => setTelegramConfig(prev => ({ ...prev, defaultChatId: e.target.value }))}
                                className="w-full rounded-2xl border-2 border-slate-100 bg-slate-50 pl-12 pr-4 py-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 shadow-sm"
                                placeholder="-1001234567890 ឬ 886119797"
                              />
                            </div>
                            <p className="text-[11px] font-medium text-slate-400 pl-1">ស្វែងរក Chat ID តាមរយៈ <span className="text-blue-500">@userinfobot</span> ឬ <span className="text-blue-500">@GetMyChatID_Bot</span>។</p>
                          </div>
                        </div>
                      </div>

                      {/* Schedule Section */}
                      <div className="bg-slate-50 rounded-3xl p-6 md:p-8 border-2 border-slate-100 shadow-inner">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div>
                            <h4 className="text-base font-black text-slate-800 flex items-center gap-2">
                              <Clock size={20} className="text-blue-600" /> កំណត់ម៉ោងផ្ញើរបាយការណ៍ (Scheduled Alert)
                            </h4>
                            <p className="text-sm font-medium text-slate-500 mt-2 max-w-lg leading-relaxed">
                              ផ្ញើសារសរុបការងារនៅសល់ជារៀងរាល់ថ្ងៃនៅម៉ោងដែលបានកំណត់។ <br className="hidden md:block" />ប្រព័ន្ធនឹងផ្ញើដោយស្វ័យប្រវត្តិ ប្រសិនបើមានផ្ទាំងកម្មវិធីបើកចោលយ៉ាងហោចណាស់មួយ។
                            </p>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-2 sm:mt-0">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={telegramConfig.scheduleEnabled}
                              onChange={(e) => setTelegramConfig(prev => ({ ...prev, scheduleEnabled: e.target.checked }))}
                            />
                            <div className="w-14 h-7 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-blue-600 shadow-inner"></div>
                          </label>
                        </div>

                        {telegramConfig.scheduleEnabled && (
                          <div className="mt-6 pt-6 border-t-2 border-slate-200/60 flex items-center gap-5 animate-in slide-in-from-top-2 duration-300">
                            <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
                              <label className="text-sm font-black text-slate-700 uppercase tracking-wider pl-2">ម៉ោង (Time):</label>
                              <input
                                type="time"
                                value={telegramConfig.scheduleTime || '17:00'}
                                onChange={(e) => setTelegramConfig(prev => ({ ...prev, scheduleTime: e.target.value }))}
                                className="rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 text-base font-black text-blue-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 focus:bg-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col-reverse sm:flex-row gap-4 justify-end pt-6 border-t-2 border-slate-100">
                        <button
                          type="button"
                          disabled={testingTelegramConnection}
                          onClick={handleTestTelegramConnection}
                          className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 active:scale-95"
                        >
                          {testingTelegramConnection ? (
                            <>
                              <RefreshCw size={18} className="animate-spin text-slate-400" />កំពុងសាកល្បង...
                            </>
                          ) : (
                            <>
                              <Send size={18} className="text-slate-400" />តេស្តសាកល្បង (Test)
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={savingTelegramSettings}
                          onClick={handleSaveTelegramSettings}
                          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 px-8 py-3.5 text-sm font-black text-white transition-all hover:from-blue-700 hover:to-cyan-700 active:scale-95 disabled:opacity-50 shadow-xl shadow-blue-500/30"
                        >
                          {savingTelegramSettings ? (
                            <>
                              <RefreshCw size={18} className="animate-spin" />កំពុងរក្សាទុក...
                            </>
                          ) : (
                            <>
                              <Save size={18} />រក្សាទុក (Save)
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'form' && (
              <div className="max-w-7xl mx-auto animate-in fade-in duration-300">
                {!isGeneratingPDF && (
                  <section className="mb-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-700 p-5 text-white shadow-[0_25px_60px_-30px_rgba(15,23,42,0.9)] md:hidden print:hidden">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-100/70">Current Order</p>
                        <h2 className="mt-3 truncate text-2xl font-black leading-tight">{orderInfo.poNumber || 'New Order'}</h2>
                        <p className="mt-2 text-sm text-blue-100/80">{orderInfo.customer || 'Add customer details and production notes.'}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ${orderInfo.status === 'production' ? 'bg-emerald-400/15 text-emerald-100 ring-1 ring-emerald-200/20' : 'bg-white/15 text-white ring-1 ring-white/20'}`}>
                        {orderInfo.status === 'production' ? 'Live' : 'Draft'}
                      </span>
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-2">
                      <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/70">Qty</p>
                        <p className="mt-2 text-2xl font-black">{orderInfo.quantity || 0}</p>
                      </div>
                      <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/70">Deadline</p>
                        <p className="mt-2 truncate text-sm font-bold">{orderInfo.deadline || '-'}</p>
                      </div>
                      <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-cyan-100/70">Role</p>
                        <p className="mt-2 truncate text-sm font-bold">{currentRoleLabel}</p>
                      </div>
                    </div>
                  </section>
                )}
                {/* Action Bar */}
                <div className={`mb-6 flex flex-col gap-3 rounded-[24px] border border-white/70 bg-white/90 p-3 shadow-[0_18px_50px_-28px_rgba(15,23,42,0.45)] backdrop-blur ${isGeneratingPDF ? 'hidden' : 'print:hidden'} sm:flex-row sm:items-start sm:justify-between sm:p-4`}>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <button onClick={() => setViewMode('list')} className="rounded-2xl bg-slate-100 p-2.5 text-slate-700 transition hover:bg-slate-200"><ArrowLeft size={20} /></button>
                    <h2 className="text-lg font-bold text-gray-800 sm:text-2xl">{orderInfo.poNumber ? `Order: ${orderInfo.poNumber}` : 'ការកុម្ម៉ង់ថ្មី'}</h2>
                    {orderInfo.status === 'pending_operation' && <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded text-xs sm:text-sm font-bold flex items-center gap-1"><Lock size={12} /> Pending Operation</span>}
                    {orderInfo.status === 'production' && <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs sm:text-sm font-bold flex items-center gap-1"><RefreshCw size={12} /> In Production</span>}
                  </div>
                  <div className="hidden w-full flex-col gap-2 sm:flex sm:w-auto sm:flex-row">
                    {isOperation && orderInfo.status === 'pending_operation' && (<button onClick={() => openApproveModal({ orderInfo, stepsData })} className="flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-white shadow-sm transition hover:bg-purple-700 sm:w-auto"><Send size={18} /> Approve & Send</button>)}
                    {isAdmin && <button onClick={handleSave} disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white shadow-sm transition hover:bg-green-700 sm:w-auto"><Save size={18} /> Save</button>}
                    <button onClick={handleDownloadJPG} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"><ImageIcon size={18} /> High JPG</button>
                    <button onClick={handleDownloadPDF} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"><FileDown size={18} /> PDF</button>
                  </div>
                </div>

                {/* Loading Overlay */}
                {isGeneratingPDF && (
                  <div className="fixed inset-0 bg-white/95 z-50 flex flex-col items-center justify-center"><FileDown size={48} className="text-blue-600 animate-bounce mb-4" /><p className="text-xl font-bold text-gray-700">កំពុងបង្កើត PDF...</p></div>
                )}

                {/* PRINTABLE CONTENT */}
                <div ref={contentRef} id="printable-area" className={`${isGeneratingPDF ? 'p-8 bg-white' : ''}`}>
                  <div className={`${isGeneratingPDF ? 'flex' : 'hidden print:flex'} justify-between items-start mb-8 border-b-2 border-gray-700 pb-5`}>
                    <div>
                      <h1 className="text-[34px] leading-tight font-extrabold text-gray-800 mb-4 tracking-tight">PRODUCTION TICKET</h1>
                      <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-[15px]">
                        <div className="col-span-2"><span className="text-gray-500 font-semibold">ឈ្មោះភ្ញៀវ:</span> <span className="ml-2 font-semibold">{orderInfo.customer || '-'}</span></div>
                        <div><span className="text-gray-500 font-semibold">លេខទូរស័ព្ទ:</span> <span className="ml-2 font-semibold">{orderInfo.phone || '-'}</span></div>
                        <div className="col-span-2 mt-2"><span className="text-red-500 font-bold">ថ្ងៃកំណត់:</span> <span className="ml-2 font-bold text-red-600 border border-red-200 bg-red-50 px-2 rounded">{orderInfo.deadline || '-'}</span></div>
                      </div>
                    </div>
                    <div className="flex flex-col items-center justify-center bg-white p-2 border border-gray-300 rounded-lg">
                      <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(orderInfo.poNumber)}`} alt="PO QR Code" className="w-24 h-24 mb-1" crossOrigin="anonymous" />
                      <span className="text-[10px] font-mono text-gray-400">{orderInfo.poNumber}</span>
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 ${isGeneratingPDF ? 'grid-cols-3 gap-6' : 'print:grid-cols-3 print:gap-6'}`}>
                    <div className={`lg:col-span-1 space-y-6 ${isGeneratingPDF ? 'col-span-1' : 'print:col-span-1'}`}>
                      {!isGeneratingPDF && (
                        <section className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm print:hidden sm:p-5">
                          <h2 className="font-semibold text-gray-700 mb-4 flex items-center gap-2 pb-2 border-b"><User size={18} /> ព័ត៌មានអតិថិជន</h2>
                          <div className="space-y-3">
                            <input disabled={!isAdmin} type="text" value={orderInfo.customer} onChange={(e) => setOrderInfo({ ...orderInfo, customer: e.target.value })} className={`w-full p-2.5 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none ${!isAdmin ? 'bg-gray-100 text-gray-500 border-gray-200' : 'border-gray-300'}`} placeholder="ឈ្មោះ..." />
                            {orderInfo.customer && (
                              <button type="button" onClick={(event) => openCustomerHistory(orderInfo.customer, event)} className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700 transition hover:bg-blue-100">
                                <History size={16} />
                                Customer History
                              </button>
                            )}
                            <div className="flex items-center gap-2">
                              <input disabled={!isAdmin} type="text" value={orderInfo.phone} onChange={(e) => setOrderInfo({ ...orderInfo, phone: e.target.value })} className={`w-full p-2.5 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none ${!isAdmin ? 'bg-gray-100 text-gray-500 border-gray-200' : 'border-gray-300'}`} placeholder="លេខទូរស័ព្ទ..." />
                              {orderInfo.phone && <TelegramCustomerIcon phone={orderInfo.phone} showLabel={true} size={18} />}
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input disabled={!isAdmin} type="date" value={orderInfo.date} onChange={(e) => setOrderInfo({ ...orderInfo, date: e.target.value })} className={`w-full p-2.5 border rounded-lg outline-none ${!isAdmin ? 'bg-gray-100 text-gray-500 border-gray-200' : 'border-gray-300'}`} />
                              <input disabled={!isAdmin} type="date" value={orderInfo.deadline} onChange={(e) => setOrderInfo({ ...orderInfo, deadline: e.target.value })} className={`w-full p-2.5 border rounded-lg outline-none font-medium ${!isAdmin ? 'bg-gray-100 text-gray-500 border-gray-200' : 'border-red-200 bg-red-50 text-red-600'}`} />
                            </div>
                          </div>
                        </section>
                      )}
                      <section className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm sm:p-5 ${isGeneratingPDF ? 'break-inside-avoid p-0 border-0 shadow-none' : 'print:break-inside-avoid print:p-0 print:border-0 print:shadow-none'}`}>
                        <h2 className="font-semibold text-gray-700 mb-4 flex items-center gap-2 pb-2 border-b"><Shirt size={18} /> លក្ខណៈបច្ចេកទេស</h2>
                        <div className="space-y-4 text-sm">
                          <div className="pt-2">
                            <span className="block text-xs text-gray-400 mb-1">ការពិពណ៌នាបន្ថែម៖</span>
                            {isGeneratingPDF ? (
                              <div className="p-2 border rounded text-sm min-h-[60px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-medium" style={{ lineHeight: '2.2', fontFamily: '"Noto Sans Khmer", sans-serif', unicodeBidi: 'plaintext' }}>{renderMixedText(specs.description)}</div>
                            ) : (
                              <div className="relative">
                                <textarea ref={descriptionTextareaRef} disabled={!isAdmin} className={`w-full p-2 pr-12 border rounded-lg text-sm leading-7 focus:ring-2 focus:ring-blue-500 outline-none ${!isAdmin ? 'bg-gray-100' : ''}`} rows="5" placeholder="សរសេរលម្អិតពីអាវ (ម៉ូត, ពណ៌, របៀបដេរ...)" value={specs.description} onChange={(e) => setSpecs({ ...specs, description: e.target.value })} />
                                {isAdmin && (
                                  <button type="button" onClick={toggleDescriptionVoiceInput} className={`absolute bottom-3 right-3 rounded-full p-2 transition ${isListeningDescription ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`} aria-label={isListeningDescription ? 'Stop voice typing' : 'Start voice typing'} title={isListeningDescription ? 'កំពុងស្តាប់... ចុចដើម្បីបញ្ឈប់' : 'សរសេរដោយសម្លេង'}>
                                    <Mic size={18} />
                                  </button>
                                )}
                              </div>
                            )}
                            {!isGeneratingPDF && <div className="hidden print:block p-2 border rounded text-sm min-h-[60px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-medium" style={{ lineHeight: '2.2', fontFamily: '"Noto Sans Khmer", sans-serif', unicodeBidi: 'plaintext' }}>{renderMixedText(specs.description)}</div>}
                          </div>
                          <div>
                            <span className="block text-xs text-gray-400 mb-1">កំណត់ចំណាំបន្ថែម</span>
                            {isGeneratingPDF ? (
                              <div className="p-2 border rounded text-sm min-h-[60px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-medium" style={{ lineHeight: '2.2', fontFamily: '"Noto Sans Khmer", sans-serif', unicodeBidi: 'plaintext' }}>{renderMixedText(specs.technicalNotes)}</div>
                            ) : (
                              <textarea disabled={!isAdmin} className={`w-full p-2 border rounded-lg text-sm leading-7 focus:ring-2 focus:ring-blue-500 outline-none ${!isAdmin ? 'bg-gray-100' : ''}`} rows="4" placeholder="សរសេរព័ត៌មានបន្ថែមសម្រាប់ផ្នែកផលិត..." value={specs.technicalNotes} onChange={(e) => setSpecs({ ...specs, technicalNotes: e.target.value })} />
                            )}
                            {!isGeneratingPDF && <div className="hidden print:block p-2 border rounded text-sm min-h-[60px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-medium" style={{ lineHeight: '2.2', fontFamily: '"Noto Sans Khmer", sans-serif', unicodeBidi: 'plaintext' }}>{renderMixedText(specs.technicalNotes)}</div>}
                          </div>
                        </div>
                      </section>
                      <section className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm sm:p-5 ${isGeneratingPDF ? 'p-0 border-0 shadow-none mt-4' : 'print:p-0 print:border-0 print:shadow-none print:mt-4'}`}>
                        <h2 className="font-semibold text-gray-700 mb-4 flex items-center gap-2 pb-2 border-b"><LayoutList size={18} /> ចំនួន & ទំហំ</h2>
                        {['male', 'female', 'kids_male', 'kids_female'].map(category => (
                          <div key={category} className="mb-3">
                            <div className="mb-2">
                              <h4 className="text-xs font-bold text-gray-500 uppercase">{category.replace('_', ' ')}</h4>
                            </div>
                            <div className={`grid grid-cols-3 gap-2 ${category.includes('kids') ? 'sm:grid-cols-6' : 'sm:grid-cols-7'}`}>
                              {getOrderedSizeKeys(orderInfo.sizes[category], category).map(size => (
                                <div key={size} className="flex flex-col">
                                  <label className="text-[10px] text-center font-bold mb-1 text-gray-400">{size}</label>
                                  {isGeneratingPDF ? (
                                    <div className={`p-1 text-center text-sm font-bold ${orderInfo.sizes[category][size] > 0 ? 'text-blue-700' : 'text-gray-400'}`}>
                                      {orderInfo.sizes[category][size] ?? 0}
                                    </div>
                                  ) : (
                                    <input disabled={!isAdmin} type="number" value={orderInfo.sizes[category][size]} onChange={(e) => setOrderInfo(prev => ({ ...prev, sizes: { ...prev.sizes, [category]: { ...prev.sizes[category], [size]: parseInt(e.target.value) || 0 } } }))} className={`p-1 border rounded text-center text-sm outline-none ${orderInfo.sizes[category][size] > 0 ? 'bg-blue-50 font-bold text-blue-700 border-blue-200' : 'bg-gray-50 text-gray-400'} ${!isAdmin ? 'bg-gray-50' : ''}`} min="0" />
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                        {/* Custom Items Section */}
                        <div className="mb-3">
                          <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">ផ្សេងៗ (Other)</h4>
                          {(orderInfo.customItems || [{ name: '', quantity: 0 }]).map((item, index) => (
                            <div key={index} className="flex gap-2 mb-2 items-center">
                              <input
                                disabled={!isAdmin}
                                type="text"
                                placeholder="ឈ្មោះអាវផ្សេងៗ..."
                                value={item.name}
                                onChange={(e) => {
                                  const newCustomItems = [...(orderInfo.customItems || [{ name: '', quantity: 0 }])];
                                  newCustomItems[index].name = e.target.value;
                                  setOrderInfo(prev => ({ ...prev, customItems: newCustomItems }));
                                }}
                                className={`flex-1 p-2 border rounded text-sm outline-none ${isGeneratingPDF ? 'border-0 font-bold bg-transparent' : ''} ${!isAdmin ? 'bg-gray-50' : ''}`}
                              />
                              <input
                                disabled={!isAdmin}
                                type="number"
                                placeholder="ចំនួន"
                                value={item.quantity || ''}
                                onChange={(e) => {
                                  const newCustomItems = [...(orderInfo.customItems || [{ name: '', quantity: 0 }])];
                                  newCustomItems[index].quantity = parseInt(e.target.value) || 0;
                                  setOrderInfo(prev => ({ ...prev, customItems: newCustomItems }));
                                }}
                                className={`w-24 p-2 border rounded text-center text-sm outline-none ${isGeneratingPDF ? 'border-0 font-bold' : ''} ${item.quantity > 0 ? 'bg-blue-50 font-bold text-blue-700 border-blue-200' : 'bg-gray-50 text-gray-400'} ${!isAdmin ? 'bg-gray-50' : ''}`}
                                min="0"
                              />
                              {isAdmin && !isGeneratingPDF && index === (orderInfo.customItems?.length || 1) - 1 && (
                                <button
                                  onClick={() => setOrderInfo(prev => ({ ...prev, customItems: [...(prev.customItems || [{ name: '', quantity: 0 }]), { name: '', quantity: 0 }] }))}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                >
                                  <PlusCircle size={18} />
                                </button>
                              )}
                              {isAdmin && !isGeneratingPDF && (orderInfo.customItems?.length || 1) > 1 && (
                                <button
                                  onClick={() => {
                                    const newCustomItems = [...orderInfo.customItems];
                                    newCustomItems.splice(index, 1);
                                    setOrderInfo(prev => ({ ...prev, customItems: newCustomItems }));
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                                >
                                  <X size={18} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className={`flex justify-between items-center p-3 rounded-lg bg-gray-50 mt-4 ${isGeneratingPDF ? 'bg-white border-t-2 border-black rounded-none p-2' : 'print:bg-white print:border-t-2 print:border-black print:p-2'}`}><span className="font-bold text-gray-700">សរុប៖</span><span className="text-xl font-bold text-blue-700 print:text-black">{orderInfo.quantity} pcs</span></div>
                      </section>
                    </div>

                    {/* RIGHT COLUMN */}
                    <div className={`lg:col-span-2 space-y-6 ${isGeneratingPDF ? 'col-span-2' : 'print:col-span-2'}`}>
                      <section className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm sm:p-6 ${isGeneratingPDF ? 'shadow-none border-0 p-0' : 'print:shadow-none print:border-0 print:p-0'}`}>
                        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <h2 className="font-semibold text-gray-700 flex items-center gap-2"><ImageIcon size={18} /> គំរូអាវ</h2>
                          <div className="flex items-center justify-between gap-2 print:hidden sm:justify-start">
                            <span className="text-sm font-medium text-gray-600">ចំនួនរូបភាព:</span>
                            <select className="border rounded p-1 text-sm outline-none" value={imageCount} onChange={(e) => handleImageCountChange(e.target.value)} disabled={!isAdmin}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select>
                          </div>
                        </div>
                        <div className={`grid gap-4 ${imageCount > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} ${isGeneratingPDF ? '' : 'print:grid'}`}>
                          {uploadedImages.map((img, idx) => (
                            <div key={idx} className={`relative flex h-56 flex-col items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-gray-50 sm:h-64 ${isGeneratingPDF ? 'border-0 bg-transparent' : 'print:border-0 print:bg-transparent'}`}>
                              {img ? (
                                <>
                                  <div className="relative w-full h-full flex items-center justify-center"><img src={img} className="max-h-full max-w-full object-contain p-2" crossOrigin="anonymous" />{!isGeneratingPDF && isAdmin && (<button onClick={() => removeImage(idx)} className="absolute top-2 right-2 p-1 bg-white rounded-full shadow text-red-500 hover:text-red-700 print:hidden"><X size={16} /></button>)}</div>
                                </>
                              ) : (
                                <>
                                  <TShirtMockup uploadedImage={null} color={specs.colorValue} />
                                  {!isGeneratingPDF && isAdmin && (
                                    <label className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-black/5 text-gray-500 opacity-100 transition hover:text-blue-500 md:opacity-0 md:hover:opacity-100"><Upload size={32} className="mb-2" /><span className="text-xs font-medium">Upload Image {idx + 1}</span><input type="file" className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, idx)} /></label>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                        {/* Detail Inputs below image */}
                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-gray-500 mb-1">អាវម៉ូត (ត្បាញកអាវ/ចុងដៃ)</label>
                            <select
                              disabled={!isAdmin}
                              value={specs.styleOption}
                              onChange={(e) => setSpecs({ ...specs, styleOption: e.target.value })}
                              className={`w-full p-2 border rounded-lg text-sm font-medium outline-none ${!isAdmin ? 'bg-gray-100 text-gray-500' : 'bg-white'}`}
                            >
                              {STYLE_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">Front Logo Size</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              className={`w-full p-2 border rounded-lg text-sm outline-none ${!isAdmin ? 'bg-gray-100' : ''}`}
                              value={specs.logoFrontSize}
                              onChange={(e) => setSpecs({ ...specs, logoFrontSize: e.target.value })}
                              placeholder={isGeneratingPDF ? '' : 'Ex: 10cm'}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">Back Logo Size</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              className={`w-full p-2 border rounded-lg text-sm outline-none ${!isAdmin ? 'bg-gray-100' : ''}`}
                              value={specs.logoBackSize}
                              onChange={(e) => setSpecs({ ...specs, logoBackSize: e.target.value })}
                              placeholder={isGeneratingPDF ? '' : 'Ex: A4'}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-gray-500 mb-1">Logo Color</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              className={`w-full p-2 border rounded-lg text-sm outline-none ${!isAdmin ? 'bg-gray-100' : ''}`}
                              value={specs.logoColor}
                              onChange={(e) => setSpecs({ ...specs, logoColor: e.target.value })}
                              placeholder={isGeneratingPDF ? '' : 'Ex: White / Red'}
                            />
                          </div>
                        </div>
                      </section>

                      {!isGeneratingPDF && (
                        <section className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm print:border-black print:mt-6 sm:p-6">
                          <h2 className="font-semibold text-gray-700 mb-4 flex items-center gap-2 pb-2 border-b"><Clock size={18} /> តាមដានស្ថានភាព (Status)</h2>
                          <div className={`space-y-3 ${orderInfo.status === 'pending_operation' ? 'opacity-50 pointer-events-none' : ''}`}>
                            {STEPS.map((step, index) => {
                              const stepInfo = stepsData[index] || { status: 'pending', quantity: 0 };
                              const status = stepInfo.status;
                              const canClick = hasPermission(index);
                              const roleName = ROLES[Object.keys(ROLES).find(k => ROLES[k].id === step.role)]?.label;
                              const _isPrevCompleted = index === 0 || (stepsData[index - 1] && stepsData[index - 1].status === 'completed');
                              // Bypass sequential check if startStep is set and index matches or follows
                              const ready = isStepReady(index, stepsData, orderInfo.startStep || 0);

                              return (
                                <div key={step.id} className={`flex flex-col items-start gap-3 rounded-lg border p-3 transition-all sm:flex-row sm:items-center sm:gap-4 ${status === 'in_progress' ? 'bg-blue-50 border-blue-200 shadow-sm' : status === 'completed' ? 'bg-green-50 border-green-200' : 'bg-white border-gray-100'} print:border-gray-300 print:p-1`}>
                                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm ${status === 'completed' ? 'bg-green-500' : status === 'in_progress' ? 'bg-blue-500 animate-pulse' : 'bg-gray-300'}`}>
                                    {status === 'completed' ? <CheckSquare size={16} /> : <span className="font-bold text-xs">{index + 1}</span>}
                                  </div>
                                  <div className="flex-1 self-stretch">
                                    <div className="mb-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                      <span className={`font-bold text-sm ${status === 'completed' ? 'text-green-800' : 'text-gray-700'}`}>{step.label}</span>
                                      <span className="self-start rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-400 print:hidden">{roleName}</span>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                      <div className="flex items-center gap-2">
                                        {status === 'pending' && (
                                          canClick && ready ?
                                            <button onClick={() => openReceiveModal({ orderInfo, stepsData }, index)} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-md hover:bg-blue-700 flex items-center gap-1 shadow-sm transition"><Play size={10} /> ទទួលការងារ</button> :
                                            <span className="text-xs text-gray-400 flex items-center gap-1">
                                              {!canClick && !status && !isAdmin && !isOperation && <Lock size={12} />}
                                              {isAdmin || isOperation ? 'រង់ចាំ' : (canClick ? 'រង់ចាំជំហានមុន' : 'គ្មានសិទ្ធិ')}
                                            </span>
                                        )}
                                        {status === 'in_progress' && (
                                          <div className="flex w-full flex-wrap items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-blue-700">កំពុងធ្វើ... ({stepInfo.quantity} pcs)</span>
                                            {canClick && (stepInfo.receiveUndoRequest?.status === 'pending' ? (
                                              <span className="text-xs font-bold text-red-700">រង់ចាំ Operation អនុញ្ញាតដក Receive</span>
                                            ) : (
                                              <div className="flex items-center gap-2">
                                                <button onClick={() => openConfirmComplete({ orderInfo, stepsData }, index)} className="text-xs bg-green-600 text-white px-3 py-1.5 rounded-md hover:bg-green-700 flex items-center gap-1 shadow-sm transition"><CheckCircle size={10} /> បញ្ចប់</button>
                                                <button onClick={() => requestReceiveUndo({ orderInfo, stepsData }, index)} className="text-xs border border-purple-200 bg-purple-50 text-purple-700 px-3 py-1.5 rounded-md hover:bg-purple-100 flex items-center gap-1 shadow-sm transition"><RefreshCw size={10} /> ស្នើដក Receive</button>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                        {status === 'completed' && <span className="text-xs font-bold text-green-700 flex items-center gap-1"><CheckCircle size={12} /> រួចរាល់ ({stepInfo.quantity} pcs)</span>}
                                        {status === 'completed' && Number.isInteger(stepInfo.nextStepIndex) && (
                                          <span className={`text-[10px] font-bold ${stepsData[stepInfo.nextStepIndex]?.receivedAt ? 'text-green-700' : 'text-amber-700'}`}>
                                            បញ្ជូនទៅ: {STEPS[stepInfo.nextStepIndex]?.label} · {stepsData[stepInfo.nextStepIndex]?.receivedAt ? 'បានទទួល' : 'មិនទាន់ទទួល'}
                                          </span>
                                        )}
                                        {status === 'pending' && Number.isInteger(stepInfo.fromStepIndex) && (
                                          <span className="text-[10px] font-bold text-amber-700">
                                            បានបញ្ជូនពី: {STEPS[stepInfo.fromStepIndex]?.label} · {stepInfo.quantity || stepsData[stepInfo.fromStepIndex]?.quantity || 0} pcs · មិនទាន់ទទួល
                                          </span>
                                        )}
                                      </div>
                                      {(stepInfo.receivedAt || stepInfo.completedAt || stepInfo.handoffNote) && (<div className="text-[10px] text-gray-500 mt-1 pl-1 border-l-2 border-gray-200">{stepInfo.receivedAt && <div>• ទទួល: {formatDate(stepInfo.receivedAt)} {stepInfo.receivedBy ? `ដោយ ${stepInfo.receivedBy}` : ''}</div>}{stepInfo.completedAt && <div>• បញ្ចប់: {formatDate(stepInfo.completedAt)}</div>}{stepInfo.handoffNote && <div>• Note: {stepInfo.handoffNote}</div>}</div>)}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}
                      <div className={`${isGeneratingPDF ? 'flex' : 'hidden print:flex'} justify-between mt-12 pt-8 border-t-2 border-gray-300 break-inside-avoid`}><div className="text-center w-1/3"><p className="mb-12 font-bold text-gray-800">អ្នករៀបចំ</p><div className="border-t border-black w-2/3 mx-auto"></div></div><div className="text-center w-1/3"><p className="mb-12 font-bold text-gray-800">QC / អ្នកត្រួតពិនិត្យ</p><div className="border-t border-black w-2/3 mx-auto"></div></div><div className="text-center w-1/3"><p className="mb-12 font-bold text-gray-800">អតិថិជន</p><div className="border-t border-black w-2/3 mx-auto"></div></div></div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!isGeneratingPDF && viewMode === 'form' && (
              <div className="fixed inset-x-4 bottom-[calc(1.2rem+env(safe-area-inset-bottom))] z-30 rounded-3xl border border-white/40 bg-white/85 p-2 shadow-[0_8px_40px_rgb(15,23,42,0.12)] backdrop-blur-xl md:hidden print:hidden">
                <div className="mx-auto flex max-w-sm items-center gap-2">
                  <button onClick={() => setViewMode('list')} className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition hover:bg-slate-200">
                    <ArrowLeft size={20} />
                  </button>
                  {isOperation && orderInfo.status === 'pending_operation' && (
                    <button onClick={() => openApproveModal({ orderInfo, stepsData })} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-purple-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-purple-500/25">
                      <Send size={18} />
                      Approve
                    </button>
                  )}
                  {isAdmin && (
                    <button onClick={handleSave} disabled={saving} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-green-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-green-500/25 disabled:cursor-not-allowed disabled:opacity-70">
                      <Save size={18} />
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                  )}
                  <button onClick={handleDownloadJPG} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-500/25">
                    <ImageIcon size={18} />
                    JPG
                  </button>
                  <button onClick={handleDownloadPDF} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/25">
                    <FileDown size={18} />
                    PDF
                  </button>
                </div>
              </div>
            )}
          </main>

          {!isGeneratingPDF && viewMode === 'list' && (
            <>
              {isAdmin && (
                <button
                  onClick={handleNewOrder}
                  className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-[0_8px_30px_rgb(37,99,235,0.4)] transition-transform hover:scale-105 active:scale-95 md:hidden print:hidden"
                  aria-label="New Order"
                >
                  <PlusCircle size={24} />
                </button>
              )}
              <nav className="fixed inset-x-5 bottom-[calc(1.2rem+env(safe-area-inset-bottom))] z-40 rounded-3xl border border-slate-100 bg-white p-2 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.15)] md:hidden print:hidden">
                <div className={`mx-auto grid max-w-sm gap-2 ${isAdmin ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  <button onClick={() => { setViewMode('list'); setListFilter('all'); }} className={`flex flex-col items-center justify-center rounded-[20px] py-2.5 text-[11px] font-black transition ${viewMode === 'list' && listFilter === 'all' ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'}`}>
                    <Home size={22} strokeWidth={viewMode === 'list' && listFilter === 'all' ? 2.5 : 2} />
                    <span className="mt-1">ការកុម្ម៉ង់</span>
                  </button>
                  {!isAdmin && (
                    <button onClick={() => { setViewMode('list'); setListFilter('my_tasks'); }} className={`relative flex flex-col items-center justify-center rounded-[20px] py-2.5 text-[11px] font-black transition ${viewMode === 'list' && listFilter === 'my_tasks' ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'}`}>
                      <Inbox size={22} strokeWidth={viewMode === 'list' && listFilter === 'my_tasks' ? 2.5 : 2} />
                      <span className="mt-1">ការងារ</span>
                      {pendingTasksCount > 0 && <span className={`absolute right-4 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black shadow-sm ${viewMode === 'list' && listFilter === 'my_tasks' ? 'bg-blue-600 text-white' : 'bg-red-500 text-white'}`}>{pendingTasksCount}</span>}
                    </button>
                  )}
                  <button onClick={() => { setViewMode('list'); setListFilter('history'); }} className={`flex flex-col items-center justify-center rounded-[20px] py-2.5 text-[11px] font-black transition ${viewMode === 'list' && listFilter === 'history' ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'}`}>
                    <Clock size={22} strokeWidth={viewMode === 'list' && listFilter === 'history' ? 2.5 : 2} />
                    <span className="mt-1">ប្រវត្តិ</span>
                  </button>
                </div>
              </nav>
            </>
          )}
        </div>
      </div>
    </div>
  );
}








