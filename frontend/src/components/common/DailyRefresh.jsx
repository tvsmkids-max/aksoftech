import { useEffect } from "react";
import { watchDailyRefresh } from "../../utils/appUpdate";

// No banner, no button. Runs the quiet once-a-day update check.
const DailyRefresh = () => {
  useEffect(() => watchDailyRefresh(), []);
  return null;
};

export default DailyRefresh;
