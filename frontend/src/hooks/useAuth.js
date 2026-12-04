import { useContext } from "react";
import { AuthContext } from "../contexts/contexts";

const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return {
    ...ctx,
    // isAdmin + isClassUser already come from AuthContext
  };
};

export default useAuth;
