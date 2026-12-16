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
      // A shift changes class lists, attendance, exams, results and dashboards, so every
      // screen's cached data is refreshed (not just a few lists).
      queryClient.invalidateQueries();

      const ex = res.data?.data?.examData;
      const base = res.data?.message || "Students shifted successfully";
      if (ex?.marksReset) {
        enqueueSnackbar(
          `${base}. They moved two or more classes, so their old marks were deleted${ex.examsReopened ? " and marks entry was reopened" : ""}. Please fill their marks again in the new class.`,
          { variant: "warning", autoHideDuration: 12000 },
        );
      } else if (ex?.failed) {
        enqueueSnackbar(`${base}. Their exam data will be moved automatically the next time the class's exams are opened.`, { variant: "warning", autoHideDuration: 9000 });
      } else if (ex?.moved && (ex.attendanceMoved || ex.rollNumbersMoved || ex.marksMoved)) {
        enqueueSnackbar(`${base}. Attendance and exam data moved with them.`, { variant: "success", autoHideDuration: 6000 });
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
