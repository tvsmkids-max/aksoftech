import axiosInstance from "./axiosInstance";

const schoolApi = {
  // The signed-in user's own school (name, address, logo, signature).
  profile: () => axiosInstance.get("/school/profile"),
};

export default schoolApi;
