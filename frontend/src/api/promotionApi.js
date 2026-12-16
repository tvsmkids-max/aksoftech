import axiosInstance from "./axiosInstance";

const promotionApi = {
  prepareSession: (data) => axiosInstance.post("/promotion/prepare-session", data),
  preview: (data) => axiosInstance.post("/promotion/preview", data),
  execute: (data) => axiosInstance.post("/promotion/execute", data),
};

export default promotionApi;
