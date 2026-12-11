// API Service Layer
// Connects Electron renderer to the existing Next.js backend at localhost:3000
// DO NOT add any backend logic here — only HTTP calls.

const BASE_URL = CONFIG.API_BASE_URL;

async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message = data.message || data.error || `Request failed (${res.status})`;
      if (res.status === 401 && (data.code === 'DEVICE_REVOKED' || data.code === 'APP_UPDATE_REQUIRED' || data.code === 'ACCOUNT_DELETED')) {
        // Device limit: this computer was signed out (account moved to another
        // computer, or an admin unlinked it).
        ckDeviceSignedOut(message);
      } else if (res.status === 403 && data.code === 'PARENT_CONSENT_REQUIRED') {
        // The parent must be verified first (deadline passed): open the verification screen.
        if (typeof ckShowConsent === 'function') ckShowConsent(null, { blocking: true });
      } else if (res.status === 401) {
        // Only force logout on auth-specific endpoints
        if (endpoint.startsWith('/api/auth') || endpoint === '/api/student' || endpoint === '/api/student/profile') {
          localStorage.removeItem('ck_token');
          localStorage.removeItem('ck_user');
          navigate('login');
        }
      }
      const err = new Error(message);
      err.status = res.status;
      err.code = data.code;
      err.data = data;
      throw err;
    }

    return data;
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') throw new Error('Request timed out. Check your connection.');
    throw err;
  }
}

// ── Device limit (1 phone + 1 computer per student) ──
var _ckDeviceInfo = null;
async function ckGetDeviceInfo() {
  if (_ckDeviceInfo) return _ckDeviceInfo;
  try {
    if (window.electron && window.electron.getDeviceInfo) _ckDeviceInfo = await window.electron.getDeviceInfo();
  } catch (e) {}
  return _ckDeviceInfo;
}

/** Ask "use this computer instead?" for a DEVICE_LIMIT error. */
function ckConfirmReplaceDevice(err) {
  var left = err && err.data && typeof err.data.switchesLeft === 'number'
    ? '\n\nYou can change your device ' + err.data.switchesLeft + ' more time' + (err.data.switchesLeft === 1 ? '' : 's') + ' this month.'
    : '';
  return window.confirm(((err && err.message) || 'This account is already used on another device. Use this computer instead?') + left);
}

var _ckSignedOutShown = false;
/** The server signed this computer out: clear the sign-in and go to the login page. */
function ckDeviceSignedOut(message) {
  if (_ckSignedOutShown) return;
  _ckSignedOutShown = true;
  try { if (typeof _attendanceRecordLogout === 'function') _attendanceRecordLogout(); } catch (e) {}
  localStorage.removeItem('ck_token'); localStorage.removeItem('ck_user');
  sessionStorage.removeItem('ck_token'); sessionStorage.removeItem('ck_user');
  try { window.alert(message || 'You were signed out because this account is now used on another computer.'); } catch (e) {}
  window.location.href = 'login.html';
}

/**
 * App start with a saved sign-in: confirms this computer is still the student's
 * computer. Older sign-ins get tied to this computer (a new token comes back).
 */
async function ckCheckDevice() {
  try {
    var token = localStorage.getItem('ck_token') || sessionStorage.getItem('ck_token');
    var device = await ckGetDeviceInfo();
    if (!token || !device) return;
    var data = await apiRequest('/api/auth/device', { method: 'POST', body: JSON.stringify({ device: device }) });
    if (data && data.token) {
      if (localStorage.getItem('ck_token')) localStorage.setItem('ck_token', data.token);
      else sessionStorage.setItem('ck_token', data.token);
    }
  } catch (e) { /* signed-out case is handled inside apiRequest */ }
}

// Auth APIs
const AuthAPI = {
  login: async (email, password, replaceDevice) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, device: await ckGetDeviceInfo(), replaceDevice: replaceDevice === true }),
    }),

  // `extra` = { dob, parentName, parentEmail, parentPhone } (date of birth is required by the app form)
  signup: async (name, email, password, extra) =>
    apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(Object.assign({ name, email, password }, extra || {}, { device: await ckGetDeviceInfo() })),
    }),
};

// Parent verification (students under 18)
const ConsentAPI = {
  get: () => apiRequest('/api/student/consent'),
  sendEmailCode: () => apiRequest('/api/student/consent/email/send', { method: 'POST', body: '{}' }),
  confirmEmailCode: (code) => apiRequest('/api/student/consent/email/confirm', { method: 'POST', body: JSON.stringify({ code }) }),
  sendPhoneCode: () => apiRequest('/api/student/parent-verify/send', { method: 'POST', body: '{}' }),
  confirmPhoneCode: (code) => apiRequest('/api/student/parent-verify/confirm', { method: 'POST', body: JSON.stringify({ code }) }),
};

// Student API
const StudentAPI = {
  getProfile: () => apiRequest('/api/student'),
  getDashboard: () => apiRequest('/api/student/dashboard?signed=true'),
  updateProfile: (data) => apiRequest('/api/student/profile', {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
};

// Courses API
// GET /api/courses — returns { success, courses: [...] }
// GET /api/courses/:id?signed=true — returns course with signed video URLs for private S3
const CoursesAPI = {
  getAll: (category, search) => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (search && search.trim()) params.append('search', search.trim());
    const query = params.toString();
    return apiRequest('/api/courses' + (query ? '?' + query : ''));
  },

  getById: (id) => apiRequest('/api/courses/' + id),
  getByIdSigned: (id) => apiRequest('/api/courses/' + id + '?signed=true'),
  // "Sign on play" — signed, ready-to-stream data for ONE lesson (fetched only
  // when the user opens that lesson, instead of signing every lesson upfront).
  // ?hlsOnly=1: no MP4 links when the HLS stream is ready (content protection).
  getLessonPlay: (lessonId) => apiRequest('/api/lessons/' + lessonId + '/play?hlsOnly=1'),

  // HLS auth — returns CloudFront signed cookies scoped to hls/<mediaId>/*
  // plus the stable master playlist URL. Mirrors the mobile getLessonHlsAuth.
  getLessonHlsAuth: (lessonId) => apiRequest('/api/lessons/' + lessonId + '/hls-auth'),

  enroll: (courseId) => apiRequest('/api/courses/' + courseId + '/enroll', {
    method: 'POST',
    body: JSON.stringify({}),
  }),
};

// Survey APIs
const SurveyAPI = {
  submitLead: (data) =>
    apiRequest('/api/survey/lead', { method: 'POST', body: JSON.stringify(data) }),

  submit: (data) =>
    apiRequest('/api/survey/submit', { method: 'POST', body: JSON.stringify(data) }),
};

// Parent Report API
const ParentReportAPI = {
  get: () => apiRequest('/api/parent-report'),
};
