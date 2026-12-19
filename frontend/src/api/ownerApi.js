import axios from "axios";
import { OWNER_SIGN_IN_PATH } from "../utils/ownerOrg";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
export const OWNER_TOKEN_KEY = "sams_owner_token";

export const ownerToken = {
  get: () => {
    try {
      return localStorage.getItem(OWNER_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  },
  set: (t) => {
    try {
      localStorage.setItem(OWNER_TOKEN_KEY, t);
    } catch {
      /* ignore */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(OWNER_TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

// Separate from the school axios instance: its own token, no school refresh logic.
const http = axios.create({ baseURL: `${API_BASE_URL}/owner`, timeout: 30000 });
http.interceptors.request.use((c) => {
  const t = ownerToken.get();
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
http.interceptors.response.use(
  (r) => r,
  (err) => {
    // The sign-in itself happens on /login, where a 401 just means a wrong password.
    const onLogin = window.location.pathname === "/login";
    if (err.response?.status === 401 && !onLogin) {
      ownerToken.clear();
      window.location.href = OWNER_SIGN_IN_PATH;
    }
    return Promise.reject(err);
  },
);

const ownerApi = {
  login: (data) => http.post("/login", data),
  loginOptions: (code) => http.get("/login-options", { params: { code } }),
  listOwners: () => http.get("/accounts"),
  createOwner: (data) => http.post("/accounts", data),
  updateOwner: (id, data) => http.put(`/accounts/${id}`, data),
  resetOwnerPassword: (id, newPassword) => http.post(`/accounts/${id}/reset-password`, { newPassword }),
  deleteOwner: (id, confirmUsername) => http.delete(`/accounts/${id}`, { data: { confirmUsername } }),
  me: () => http.get("/me"),
  changePassword: (data) => http.post("/change-password", data),
  getPlatform: () => http.get("/platform"),
  savePlatform: (data) => http.put("/platform", data),
  listSchools: (q) => http.get("/schools", { params: q ? { q } : {} }),
  getSchool: (id) => http.get(`/schools/${id}`),
  createSchool: (data) => http.post("/schools", data),
  updateSchool: (id, data) => http.put(`/schools/${id}`, data),
  setSchoolFeatures: (id, data) => http.patch(`/schools/${id}/features`, data),
  listSchoolUsers: (id) => http.get(`/schools/${id}/users`),
  createSchoolAdmin: (id, data) => http.post(`/schools/${id}/users`, data),
  setSchoolUserActive: (id, uid, isActive) => http.patch(`/schools/${id}/users/${uid}/status`, { isActive }),
  resetSchoolUserPassword: (id, uid, password) => http.post(`/schools/${id}/users/${uid}/reset-password`, { password }),
  deleteSchoolUser: (id, uid, confirmName) => http.delete(`/schools/${id}/users/${uid}`, { data: { confirmName } }),
  listDemoRequests: (params) => http.get("/demo-requests", { params }),
  setDemoRequestStatus: (id, status) => http.patch(`/demo-requests/${id}`, { status }),
  setSchoolStatus: (id, status) => http.patch(`/schools/${id}/status`, { status }),
  stats: () => http.get("/stats"),
  activity: (params) => http.get("/activity", { params }),
  getSubscription: (id) => http.get(`/schools/${id}/subscription`),
  saveSubscription: (id, data) => http.put(`/schools/${id}/subscription`, data),
  listPayments: (id) => http.get(`/schools/${id}/payments`),
  addPayment: (id, data) => http.post(`/schools/${id}/payments`, data),
  voidPayment: (id, pid, reason) => http.post(`/schools/${id}/payments/${pid}/void`, { reason }),
  schoolBackupStats: (id) => http.get(`/schools/${id}/backup-stats`),
  downloadSchoolBackup: (id) => http.get(`/schools/${id}/backup`, { responseType: "blob", timeout: 0 }),
  validateSchoolBackup: (id, backup) => http.post(`/schools/${id}/backup-validate`, { backup }, { timeout: 0 }),
  restoreSchool: (id, data) => http.post(`/schools/${id}/restore`, data, { timeout: 0 }),
  downloadSystemBackup: () => http.get("/system/backup", { responseType: "blob", timeout: 0 }),
  restorePlatform: (data) => http.post("/system/restore-platform", data, { timeout: 0 }),
  listAnnouncements: () => http.get("/announcements"),
  saveAnnouncement: (data, id) => (id ? http.put(`/announcements/${id}`, data) : http.post("/announcements", data)),
  deleteAnnouncement: (id) => http.delete(`/announcements/${id}`),
};

export default ownerApi;
