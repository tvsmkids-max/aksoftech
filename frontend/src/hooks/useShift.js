import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import shiftApi from "../api/shiftApi";
import { studentKeys } from "./useStudents";

/**
 * Preview shift (no actual change)
 */
export const useShiftPreview = () => {
  const { enqueueSnackbar } = useSnackbar();

  return useMutation({
    mutationFn: (data) => shiftApi.preview(data),
    onError: (err) => {
      enqueueSnackbar(
        err.response?.data?.message || "Failed to preview shift",
        { variant: "error" },
      );
    },
  });
};

/**
 * Execute shift (actually moves students)
 */
export const useShiftExecute = () => {
  const queryClient = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();

  return useMutation({
    mutationFn: (data) => shiftApi.execute(data),
    onSuccess: (res) => {
      // Invalidate student queries so list refreshes
      queryClient.invalidateQueries({ queryKey: studentKeys.all });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });

      const ex = res.data?.data?.examData;
      const base = res.data?.message || "Students shifted successfully";
      if (ex?.failed) {
        enqueueSnackbar(`${base}. Exam data could not be moved automatically: use "Repair exam data" on this page.`, { variant: "warning", autoHideDuration: 9000 });
      } else if (ex?.sameClass && (ex.rollNumbersMoved || ex.marksMoved)) {
        enqueueSnackbar(`${base}. Exam data moved: ${ex.rollNumbersMoved} roll number(s), ${ex.marksMoved} marks entr${ex.marksMoved === 1 ? "y" : "ies"}${ex.examsSkipped ? ` (${ex.examsSkipped} exam(s) not set up for the new section were left in the old one)` : ""}.`, { variant: "success", autoHideDuration: 8000 });
      } else {
        enqueueSnackbar(base, { variant: "success" });
      }
    },
    onError: (err) => {
      enqueueSnackbar(
        err.response?.data?.message ||
          (err.response
            ? "Shift failed"
            : "The server took too long to answer. The shift may still have gone through - refresh the page to check."),
        { variant: "error" },
      );
    },
  });
};
