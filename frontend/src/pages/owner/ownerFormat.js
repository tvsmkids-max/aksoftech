export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const dateText = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// Validity chip look: state -> [label, MUI colour]
export const validityChip = (v) => {
  if (!v || v.state === "none") return ["No validity set", "default"];
  if (v.state === "expired") return [`Expired ${Math.abs(v.daysLeft)}d ago`.replace("Expired 0d ago", "Expired today"), "error"];
  if (v.state === "expiring") return [v.daysLeft <= 0 ? "Expires today" : `Expires in ${v.daysLeft}d`, "warning"];
  return [`Valid · ${v.daysLeft}d left`, "success"];
};

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

export const filenameFrom = (res, fallback) => /filename="?([^";]+)"?/.exec(res.headers?.["content-disposition"] || "")?.[1] || fallback;
