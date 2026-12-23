import { compass as compassPoint, formatKm, type NearbyItem } from '../lib/nearby';
import type { ProximityAlert } from '../lib/proximity';

/** "Approaching …": a field or platform has come within the alert distance. */
export default function ProximityToast({ alert, alertKm, onShow, onDismiss }: {
  alert: ProximityAlert;
  alertKm: number;
  onShow: (item: NearbyItem) => void;
  onDismiss: () => void;
}) {
  return (
    <div className={`proximity-toast${alert.initial ? ' initial' : ''}`} role="status" key={alert.key}>
      <div className="proximity-text">
        {alert.initial ? (
          <>
            <b>Alerts on</b> · {alert.more + 1} field{alert.more ? 's' : ''}/platform{alert.more ? 's' : ''} already within {alertKm} km – you'll be told about new ones.
          </>
        ) : (
          <>
            {alert.item.inside ? 'You are above ' : 'Approaching '}
            <b>{alert.item.name}</b>
            {!alert.item.inside && ` · ${formatKm(alert.item.km)} ${alert.item.bearing != null ? compassPoint(alert.item.bearing) : ''}`}
            <div className="muted small">
              {alert.item.detail}
              {alert.more ? ` · +${alert.more} more` : ''}
            </div>
          </>
        )}
      </div>
      {!alert.initial && (
        <button className="btn small primary" onClick={() => onShow(alert.item)}>Show</button>
      )}
      <button className="proximity-close" onClick={onDismiss} aria-label="Dismiss">✕</button>
    </div>
  );
}
