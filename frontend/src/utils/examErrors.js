// The server refuses a class teacher's marks entry / result sheet while the Admin
// has the class result closed. It answers 403 with this wording.
export const isResultClosedError = (err) =>
  err?.response?.status === 403 && /closed by the Admin/i.test(err.response?.data?.message || "");
