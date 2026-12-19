import axiosInstance from "./axiosInstance";

// Notices from the platform owner for the signed-in user's school.
const announcementApi = { list: () => axiosInstance.get("/announcements") };

export default announcementApi;
