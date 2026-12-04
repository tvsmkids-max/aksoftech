import { useQuery } from "@tanstack/react-query";
import schoolApi from "../api/schoolApi";
import useAuth from "./useAuth";

export const SCHOOL_PROFILE_KEY = ["school-profile"];

// The signed-in school's own details and uploaded logo. Nothing about any
// school is built into the app.
export default function useSchoolProfile() {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: SCHOOL_PROFILE_KEY,
    queryFn: async () => (await schoolApi.profile()).data?.data,
    enabled: !!isAuthenticated,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const lines = data?.nameLines?.filter(Boolean) || [];
  return {
    school: data || null,
    schoolName: lines.join(" ").trim(),
    logo: data?.logo || undefined,
  };
}
