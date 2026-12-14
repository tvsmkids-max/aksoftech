import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
const http = axios.create({ baseURL: `${API_BASE_URL}/public`, timeout: 30000 });

const publicApi = {
  requestDemo: (data) => http.post("/demo-requests", data),
};

export default publicApi;
