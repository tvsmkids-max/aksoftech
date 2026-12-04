import axiosInstance from "./axiosInstance";

const schoolApi = {
  // The signed-in user's own school (name, address, logo, signature).
  profile: () => axiosInstance.get("/school/profile"),
  // Admin: replace the logo and/or principal signature ("" removes one).
  updateImages: (body) => axiosInstance.put("/school/profile/images", body),
};

export default schoolApi;
