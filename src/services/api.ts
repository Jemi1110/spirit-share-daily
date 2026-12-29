// API service for Django backend integration
import { clearSavedBooks } from './savedBooks';

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

// Token management
export const getToken = () => localStorage.getItem('access_token');
export const setToken = (token: string) => localStorage.setItem('access_token', token);
export const removeToken = () => localStorage.removeItem('access_token');

export class ApiError extends Error {
  constructor(public status: number, statusText: string) {
    super(`API Error: ${statusText || status}`);
  }
}

// Generic API call function
async function apiCall<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  // If we get 401 and it's a GET request, try again without token
  if (!response.ok && response.status === 401 && (!options.method || options.method === 'GET')) {
    removeToken(); // Clear invalid token
    
    // Retry without Authorization header
    const headersWithoutAuth: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };
    
    const retryResponse = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers: headersWithoutAuth,
    });
    
    if (!retryResponse.ok) {
      throw new ApiError(retryResponse.status, retryResponse.statusText);
    }
    
    // Handle DELETE requests which typically return no content (204)
    if (retryResponse.status === 204 || options.method === 'DELETE') {
      return {} as T;
    }
    
    return retryResponse.json();
  }

  if (!response.ok) {
    throw new ApiError(response.status, response.statusText);
  }

  // Handle DELETE requests which typically return no content (204)
  if (response.status === 204 || options.method === 'DELETE') {
    return {} as T;
  }

  return response.json();
}

/** Sends a form, for files. The browser sets its content type */
async function sendForm<T>(endpoint: string, body: FormData): Promise<T> {
  const token = getToken();
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body,
  });
  if (!response.ok) throw new ApiError(response.status, response.statusText);
  return response.json();
}

const AUDIO_EXTENSIONS: Record<string, string> = { 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };

const toAudioForm = (audio: Blob) => {
  const form = new FormData();
  form.append('audio', audio, `nota.${AUDIO_EXTENSIONS[audio.type.split(';')[0]] || 'webm'}`);
  return form;
};

// Auth endpoints
export const authAPI = {
  register: (data: { email: string; password: string; username: string }) =>
    apiCall('/accounts/register/', { method: 'POST', body: JSON.stringify(data) }),
  
  login: async (email: string, password: string) => {
    const response = await apiCall<{ access: string; refresh: string }>('/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(response.access);
    return response;
  },

  /** Emails a link to choose a new password, if there is an account with that email */
  requestPasswordReset: (email: string) =>
    apiCall('/auth/password-reset/', { method: 'POST', body: JSON.stringify({ email }) }),

  /** `uid` and `token` come in the link. 410 if it no longer works, 400 if the password is too weak */
  resetPassword: async (data: { uid: string; token: string; password: string }) => {
    await apiCall('/auth/password-reset/confirm/', { method: 'POST', body: JSON.stringify(data) });
    removeToken(); // The new password signed out every device
  },
  
  logout: () => {
    removeToken();
    clearSavedBooks();
    return Promise.resolve();
  },
};

// Bible endpoints
export const bibleAPI = {
  getVersions: () => apiCall('/bible/versions/', { method: 'GET' }),
  getVerses: (params?: { book?: string; chapter?: number; verse?: number }) => {
    const query = params ? new URLSearchParams(params as any).toString() : '';
    return apiCall(`/verses/${query ? '?' + query : ''}`, { method: 'GET' });
  },
  searchVerses: (query: string) => apiCall(`/verses/?search=${encodeURIComponent(query)}`, { method: 'GET' }),
};

// Highlights in the Bible
export const bibleHighlightAPI = {
  getAll: () => apiCall('/bible-highlights/', { method: 'GET' }),
  /** Those of a chapter the user can see: theirs and those shared with them */
  getChapter: (bibleId: string, chapterId: string) =>
    apiCall(`/bible-highlights/?bible_id=${encodeURIComponent(bibleId)}&chapter_id=${encodeURIComponent(chapterId)}`, { method: 'GET' }),
  create: (data: unknown) => apiCall('/bible-highlights/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: { color?: string; visibility?: string; group?: string | null }) =>
    apiCall(`/bible-highlights/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/bible-highlights/${id}/`, { method: 'DELETE' }),
  addComment: (id: string, text: string) =>
    apiCall(`/bible-highlights/${id}/add_comment/`, { method: 'POST', body: JSON.stringify({ text }) }),
  addVoiceNote: (id: string, audio: Blob) => sendForm(`/bible-highlights/${id}/add_comment/`, toAudioForm(audio)),
  updateComment: (commentId: string, text: string) =>
    apiCall(`/bible-highlight-comments/${commentId}/`, { method: 'PATCH', body: JSON.stringify({ text }) }),
  deleteComment: (commentId: string) => apiCall(`/bible-highlight-comments/${commentId}/`, { method: 'DELETE' }),
};

// Book Highlight endpoints (for collaborative reader)
export const bookHighlightAPI = {
  getAll: () => apiCall('/book-highlights/', { method: 'GET' }),
  getByDocument: (documentId: string) =>
    apiCall(`/book-highlights/?document_id=${encodeURIComponent(documentId)}`, { method: 'GET' }),
  getById: (id: string) => apiCall(`/book-highlights/${id}/`, { method: 'GET' }),
  create: (data: any) => apiCall('/book-highlights/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: { color?: string; visibility?: string; group?: string | null }) =>
    apiCall(`/book-highlights/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/book-highlights/${id}/`, { method: 'DELETE' }),
  addComment: (highlightId: string, data: { text: string }) =>
    apiCall(`/book-highlights/${highlightId}/add_comment/`, { method: 'POST', body: JSON.stringify(data) }),
  addVoiceNote: (highlightId: string, audio: Blob) => sendForm(`/book-highlights/${highlightId}/add_comment/`, toAudioForm(audio)),
  getComments: (highlightId: string) =>
    apiCall(`/book-highlights/${highlightId}/comments/`, { method: 'GET' }),
  updateComment: (commentId: string, data: { text: string }) =>
    apiCall(`/book-highlight-comments/${commentId}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteComment: (commentId: string) =>
    apiCall(`/book-highlight-comments/${commentId}/`, { method: 'DELETE' }),
};

// Reading groups endpoints
export const groupAPI = {
  getAll: () => apiCall('/groups/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/groups/${id}/`, { method: 'GET' }),
  getActivity: (id: string) => apiCall(`/groups/${id}/activity/`, { method: 'GET' }),
  create: (data: { name: string; description: string }) =>
    apiCall('/groups/', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/groups/${id}/`, { method: 'DELETE' }),
  getInvitation: (code: string) => apiCall(`/groups/invite/${encodeURIComponent(code)}/`, { method: 'GET' }),
  join: (code: string) => apiCall(`/groups/invite/${encodeURIComponent(code)}/`, { method: 'POST' }),
  resetInvite: (id: string) => apiCall(`/groups/${id}/reset_invite/`, { method: 'POST' }),
  leave: (id: string) => apiCall(`/groups/${id}/leave/`, { method: 'POST' }),
  removeMember: (id: string, user: number) =>
    apiCall(`/groups/${id}/remove_member/`, { method: 'POST', body: JSON.stringify({ user }) }),
  addBook: (id: string, document: string) =>
    apiCall(`/groups/${id}/add_book/`, { method: 'POST', body: JSON.stringify({ document }) }),
  removeBook: (id: string, document: string) =>
    apiCall(`/groups/${id}/remove_book/`, { method: 'POST', body: JSON.stringify({ document }) }),
};

export const meetingAPI = {
  /** Without a group, those of all the user's groups */
  getAll: (group?: string) => apiCall(`/meetings/${group ? `?group=${group}` : ''}`, { method: 'GET' }),
  create: (data: object) => apiCall('/meetings/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: object) => apiCall(`/meetings/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/meetings/${id}/`, { method: 'DELETE' }),
  answer: (id: string, data: { question: string; text: string; is_shared: boolean }) =>
    apiCall(`/meetings/${id}/answer/`, { method: 'PUT', body: JSON.stringify(data) }),
};

// Reading plans endpoints
export const planAPI = {
  getAll: () => apiCall('/plans/', { method: 'GET' }),
  create: (data: {
    document: string; group: string | null; start_date: string; end_date: string; start_percentage: number;
  }) => apiCall('/plans/', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: number) => apiCall(`/plans/${id}/`, { method: 'DELETE' }),
};

// The Bible reading plans of the user's groups
export const biblePlanAPI = {
  getAll: () => apiCall('/bible-plans/', { method: 'GET' }),
  create: (data: object) => apiCall('/bible-plans/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: object) => apiCall(`/bible-plans/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: number) => apiCall(`/bible-plans/${id}/`, { method: 'DELETE' }),
};

// The chapters of the Bible the user has read. Marking one counts in the plans of their groups
export const bibleChapterAPI = {
  getAll: () => apiCall('/bible-chapters/', { method: 'GET' }),
  markRead: (chapterId: string) => apiCall(`/bible-chapters/${chapterId}/`, { method: 'PUT' }),
  unmarkRead: (chapterId: string) => apiCall(`/bible-chapters/${chapterId}/`, { method: 'DELETE' }),
};

// Daily goal endpoints. `today` is the reader's date, which may not be the server's
export const readingTimeAPI = {
  getSummary: (today: string) => apiCall(`/reading-time/?today=${today}`, { method: 'GET' }),
  getStats: (today: string) => apiCall(`/reading-time/stats/?today=${today}`, { method: 'GET' }),
  // keepalive: it has to arrive even if the page is being closed
  log: (today: string, seconds: number) =>
    apiCall('/reading-time/', { method: 'POST', body: JSON.stringify({ today, seconds }), keepalive: true }),
  setGoal: (today: string, minutes: number) =>
    apiCall('/reading-time/goal/', { method: 'POST', body: JSON.stringify({ today, minutes }) }),
};

// Friends: a request, accepted by the other person
export const friendAPI = {
  getAll: () => apiCall('/friends/', { method: 'GET' }),
  search: (query: string) => apiCall(`/accounts/?search=${encodeURIComponent(query)}`, { method: 'GET' }),
  add: (username: string) => apiCall('/friends/', { method: 'POST', body: JSON.stringify({ username }) }),
  accept: (id: number) => apiCall(`/friends/${id}/accept/`, { method: 'POST' }),
  remove: (id: number) => apiCall(`/friends/${id}/`, { method: 'DELETE' }),
};

// "I did my devotional today", and reminders between friends
export const devotionalDayAPI = {
  get: (today: string) => apiCall(`/devotional-day/?today=${today}`, { method: 'GET' }),
  set: (today: string, done: boolean) =>
    apiCall('/devotional-day/', { method: 'POST', body: JSON.stringify({ today, done }) }),
  nudge: (today: string, user: number, kind: 'devotional' | 'reading') =>
    apiCall('/devotional-day/nudge/', { method: 'POST', body: JSON.stringify({ today, user, kind }) }),
};

// What others did for the user: friend requests, reminders, notes on their highlights
// Automatic translation, English into Spanish, kept by the server
export const translateAPI = {
  translate: (texts: string[]) =>
    apiCall('/translate/', { method: 'POST', body: JSON.stringify({ texts }) }) as Promise<{ translations: string[] }>,
};

export const notificationAPI = {
  getAll: () => apiCall('/notifications/', { method: 'GET' }),
};

// What friends and groups did lately
export const activityAPI = {
  /** With an id, only what that person did */
  getAll: (userId?: number) => apiCall(`/activity/${userId === undefined ? '' : `?user=${userId}`}`, { method: 'GET' }),
};

// Devotionals endpoints
export const devotionalAPI = {
  getAll: () => apiCall('/devotionals/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/devotionals/${id}/`, { method: 'GET' }),
  create: (data: any) => apiCall('/devotionals/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => apiCall(`/devotionals/${id}/`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/devotionals/${id}/`, { method: 'DELETE' }),
  setAmen: (id: string, isOn: boolean) => apiCall(`/devotionals/${id}/amen/`, { method: isOn ? 'POST' : 'DELETE' }),
  getComments: (id: string) => apiCall(`/devotionals/${id}/comments/`, { method: 'GET' }),
  addComment: (id: string, content: string) =>
    apiCall(`/devotionals/${id}/comments/`, { method: 'POST', body: JSON.stringify({ content }) }),
};

// Partners and their devotionals of several days
export const partnerAPI = {
  getAll: () => apiCall('/partners/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/partners/${id}/`, { method: 'GET' }),
};

export const seriesAPI = {
  getAll: () => apiCall('/series/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/series/${id}/`, { method: 'GET' }),
  setRead: (id: string, day: number, isRead: boolean) =>
    apiCall(`/series/${id}/days/${day}/read/`, { method: isRead ? 'POST' : 'DELETE' }),
};

// Prayer requests endpoints
export const prayerAPI = {
  getAll: () => apiCall('/prayers/', { method: 'GET' }),
  create: (data: any) => apiCall('/prayers/', { method: 'POST', body: JSON.stringify(data) }),
  markPrayed: (id: string) => apiCall(`/prayers/${id}/pray/`, { method: 'POST' }),
  setAudience: (id: string, data: { visibility: string; group: string | null }) =>
    apiCall(`/prayers/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  setAnswered: (id: string, isAnswered: boolean) =>
    apiCall(`/prayers/${id}/`, { method: 'PATCH', body: JSON.stringify({ is_answered: isAnswered }) }),
  delete: (id: string) => apiCall(`/prayers/${id}/`, { method: 'DELETE' }),
};

// Posts endpoints
export const postAPI = {
  getAll: () => apiCall('/posts/', { method: 'GET' }),
  create: (data: { content: string; visibility: string }) => apiCall('/posts/', { method: 'POST', body: JSON.stringify(data) }),
  like: (id: string) => apiCall(`/posts/${id}/like/`, { method: 'POST' }),
  delete: (id: string) => apiCall(`/posts/${id}/`, { method: 'DELETE' }),
};

// Comments endpoints
export const commentAPI = {
  getByPost: (postId: string) => apiCall(`/comments/?post=${postId}`, { method: 'GET' }),
  create: (data: any) => apiCall('/comments/', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/comments/${id}/`, { method: 'DELETE' }),
};

// Blog endpoints
export const blogAPI = {
  getAll: () => apiCall('/blogs/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/blogs/${id}/`, { method: 'GET' }),
  create: (data: any) => apiCall('/blogs/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => apiCall(`/blogs/${id}/`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/blogs/${id}/`, { method: 'DELETE' }),
  setAmen: (id: string, isOn: boolean) => apiCall(`/blogs/${id}/amen/`, { method: isOn ? 'POST' : 'DELETE' }),
  getComments: (id: string) => apiCall(`/blogs/${id}/comments/`, { method: 'GET' }),
  addComment: (id: string, content: string) =>
    apiCall(`/blogs/${id}/comments/`, { method: 'POST', body: JSON.stringify({ content }) }),
};

// User profile endpoints
/** The photo, or the wide picture behind it */
export type ProfilePicture = 'avatar' | 'banner';

export const userAPI = {
  getProfile: () => apiCall('/accounts/profile/', { method: 'GET' }),
  updateProfile: (data: any) => apiCall('/accounts/profile/', { method: 'PUT', body: JSON.stringify(data) }),
  setPicture: (kind: ProfilePicture, photo: File) => {
    const form = new FormData();
    form.append(kind, photo);
    return sendForm(`/accounts/${kind}/`, form);
  },
  removePicture: (kind: ProfilePicture) => apiCall(`/accounts/${kind}/`, { method: 'DELETE' }),
  /** Without an id, the user's own */
  getPinned: (id?: number) => apiCall(id === undefined ? '/accounts/pinned/' : `/accounts/${id}/pinned/`, { method: 'GET' }),
  setPinned: (data: { documents?: string[]; visibility?: string }) =>
    apiCall('/accounts/pinned/', { method: 'PUT', body: JSON.stringify(data) }),
  getById: (id: string) => apiCall(`/accounts/${encodeURIComponent(id)}/`, { method: 'GET' }),
  /** The streak and books of a friend. `today` is the reader's date */
  getReading: (id: number, today: string) => apiCall(`/accounts/${id}/reading/?today=${today}`, { method: 'GET' }),
  follow: (userId: string) => apiCall(`/accounts/${userId}/follow/`, { method: 'POST' }),
  unfollow: (userId: string) => apiCall(`/accounts/${userId}/unfollow/`, { method: 'POST' }),
};

// Document endpoints
export const libraryAPI = {
  getAll: () => apiCall('/library/', { method: 'GET' }),
  setStatus: (documentId: string, status: string) =>
    apiCall(`/library/${documentId}/`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

export const shelfAPI = {
  getAll: () => apiCall('/shelves/', { method: 'GET' }),
  create: (data: { name: string; icon: string }) => apiCall('/shelves/', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: { name: string; icon: string }) =>
    apiCall(`/shelves/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/shelves/${id}/`, { method: 'DELETE' }),
  addBook: (id: string, document: string) =>
    apiCall(`/shelves/${id}/add_book/`, { method: 'POST', body: JSON.stringify({ document }) }),
  removeBook: (id: string, document: string) =>
    apiCall(`/shelves/${id}/remove_book/`, { method: 'POST', body: JSON.stringify({ document }) }),
};

export const bookmarkAPI = {
  getAll: () => apiCall('/bookmarks/', { method: 'GET' }),
  create: (data: object) => apiCall('/bookmarks/', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/bookmarks/${id}/`, { method: 'DELETE' }),
};

export const documentAPI = {
  getAll: () => apiCall('/documents/', { method: 'GET' }),
  getById: (id: string) => apiCall(`/documents/${id}/`, { method: 'GET' }),
  upload: (formData: FormData) => sendForm('/documents/', formData),
  update: (id: string, data: { name: string; author: string }) =>
    apiCall(`/documents/${id}/`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiCall(`/documents/${id}/`, { method: 'DELETE' }),
  share: (id: string, email: string) => apiCall(`/documents/${id}/share/`, { 
    method: 'POST', 
    body: JSON.stringify({ email }) 
  }),
  makePublic: (id: string) => apiCall(`/documents/${id}/make_public/`, { method: 'POST' }),
};
