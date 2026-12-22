import { useCallback, useEffect, useState } from "react";

import { activityApi } from "../api/Activityapi";

/**
 * Recent activity feed. The server writes the entries (every controller logs
 * its own events), so the client only ever reads them - there is nothing to
 * "log" from the UI. Call `refetch()` to refresh.
 */
export function useActivity({ limit = 8 } = {}) {
  const [activities, setActivities] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      setActivities(await activityApi.list({ limit }));
    } catch (error) {
      console.error("Failed to load recent activity:", error);
    } finally {
      setIsLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { activities, isLoading, refetch };
}
