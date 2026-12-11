import axiosInstance from "./axiosInstance";

const noticeApi = {
  active: () => axiosInstance.get("/notices/active"),
  list: () => axiosInstance.get("/notices"),
  create: (data) => axiosInstance.post("/notices", data),
  update: (id, data) => axiosInstance.put(`/notices/${id}`, data),
  remove: (id) => axiosInstance.delete(`/notices/${id}`),
};

export default noticeApi;
