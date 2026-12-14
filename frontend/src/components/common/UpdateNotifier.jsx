import { useEffect, useState } from "react";
import { Alert, Button, Snackbar } from "@mui/material";
import { hardRefresh, isBusyPage, watchForNewVersion } from "../../utils/appUpdate";

// New release found:
//  - on normal pages the app updates itself right away;
//  - while marking attendance / entering marks it shows an "Update now" popup instead,
//    and updates by itself as soon as the app is hidden.
const UpdateNotifier = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let hideListener;
    const stop = watchForNewVersion(() => {
      if (!isBusyPage()) {
        hardRefresh();
        return;
      }
      setOpen(true);
      hideListener = () => document.visibilityState === "hidden" && hardRefresh();
      document.addEventListener("visibilitychange", hideListener);
    });
    return () => {
      stop();
      if (hideListener) document.removeEventListener("visibilitychange", hideListener);
    };
  }, []);

  return (
    <Snackbar
      open={open}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      sx={{ bottom: { xs: "96px !important", md: "24px !important" } }}
    >
      <Alert
        severity="info"
        variant="filled"
        sx={{ alignItems: "center", borderRadius: "16px", width: "100%" }}
        action={
          <Button color="inherit" size="small" sx={{ fontWeight: 700 }} onClick={hardRefresh}>
            Update now
          </Button>
        }
      >
        A new version is available.
      </Alert>
    </Snackbar>
  );
};

export default UpdateNotifier;
