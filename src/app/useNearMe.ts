import { useCallback, useEffect, useRef, useState } from 'react';
import { useCompass } from '../lib/compass';
import { useGeolocation } from '../lib/nearby';
import { requestNotifications, useProximityAlerts } from '../lib/proximity';
import type { Snap } from '../lib/sheet';
import { circleBbox, type FlyTo } from './boxes';

/** Near me: the user's position and heading, the search radius, and alerts when a field or platform comes close. */
export function useNearMe({ dataVersion, limitSheet, setFlyTo, onFirstFix }: {
  dataVersion: number;
  limitSheet: (snap: Snap) => void;
  setFlyTo: (to: FlyTo) => void;
  /** the position came after the user asked for it */
  onFirstFix: () => void;
}) {
  const geo = useGeolocation();
  const { start: startGeo } = geo;
  const compass = useCompass();
  const [alertKm, setAlertKmState] = useState(() => {
    try { return Number(localStorage.getItem('ogm.alertKm')) || 0; } catch { return 0; }
  });
  const setAlertKm = useCallback((km: number) => {
    setAlertKmState(km);
    try { localStorage.setItem('ogm.alertKm', String(km)); } catch { /* ignore */ }
    if (km > 0) void requestNotifications();
  }, []);
  const [nearPromptDismissed, setNearPromptDismissed] = useState(() => {
    try { return localStorage.getItem('ogm.nearPrompt') === 'off'; } catch { return false; }
  });
  const dismissNearPrompt = useCallback(() => {
    setNearPromptDismissed(true);
    try { localStorage.setItem('ogm.nearPrompt', 'off'); } catch { /* ignore */ }
  }, []);
  const proximity = useProximityAlerts(geo.status === 'off' ? null : geo.location, alertKm, dataVersion);
  /** fly to the first fix after the user asked for their location */
  const centerOnFix = useRef(false);
  const [nearbyRadius, setNearbyRadiusState] = useState(() => {
    try { return Number(localStorage.getItem('ogm.nearbyRadius')) || 50; } catch { return 50; }
  });
  /** Centre on the user with the whole search circle in view. */
  const centerOnMe = useCallback((km = nearbyRadius) => {
    const loc = geo.location;
    if (!loc) return;
    limitSheet('half');
    setFlyTo({ bbox: circleBbox(loc.lon, loc.lat, km), key: Date.now() });
  }, [geo.location, nearbyRadius, limitSheet, setFlyTo]);
  /** Changing the radius also zooms the map so the whole circle is in view. */
  const setNearbyRadius = useCallback((km: number) => {
    setNearbyRadiusState(km);
    try { localStorage.setItem('ogm.nearbyRadius', String(km)); } catch { /* ignore */ }
    centerOnMe(km);
  }, [centerOnMe]);
  const startLocating = useCallback(() => {
    centerOnFix.current = true;
    startGeo();
  }, [startGeo]);
  useEffect(() => {
    if (!geo.location || !centerOnFix.current) return;
    centerOnFix.current = false;
    onFirstFix();
    centerOnMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.location]);
  return { geo, compass, alertKm, setAlertKm, nearPromptDismissed, dismissNearPrompt, proximity, nearbyRadius, setNearbyRadius, centerOnMe, startLocating };
}
