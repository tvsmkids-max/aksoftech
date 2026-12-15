import axiosInstance from "./axiosInstance";

const shiftApi = {
  preview: (data) => axiosInstance.post("/shift/preview", data),
  execute: (data) => axiosInstance.post("/shift/execute", data),
  repairExamData: () => axiosInstance.post("/shift/repair-exam-data", {}, { timeout: 120000 }),
};

export default shiftApi;
