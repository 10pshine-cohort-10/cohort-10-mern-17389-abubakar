import React, { useEffect, useState } from 'react';
import {
  Activity as ActivityIcon,
  FilePlus2,
  FileText,
  KeyRound,
  LoaderCircle,
  LogIn,
  LogOut,
  Pin,
  RefreshCw,
  Tags,
  Trash2,
} from 'lucide-react';
import { activityApi } from './api.js';
import ErrorMessage from './ErrorMessage.jsx';

const activityPresentation = {
  'auth.signup': { label: 'Account', Icon: KeyRound },
  'auth.login': { label: 'Account', Icon: LogIn },
  'auth.logout': { label: 'Account', Icon: LogOut },
  'note.created': { label: 'Notes', Icon: FilePlus2 },
  'note.updated': { label: 'Notes', Icon: FileText },
  'note.deleted': { label: 'Notes', Icon: Trash2 },
  'note.pinned': { label: 'Notes', Icon: Pin },
  'note.unpinned': { label: 'Notes', Icon: Pin },
  'note.tagged': { label: 'Notes', Icon: Tags },
};

const activityDateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function ActivityRow({ activity }) {
  const presentation = activityPresentation[activity.type] || { label: 'Activity', Icon: ActivityIcon };
  const { Icon } = presentation;
  const date = new Date(activity.createdAt);

  return (
    <article className="activity-row">
      <div className="activity-icon"><Icon size={17} /></div>
      <div className="activity-description">
        <p>{activity.description}</p>
        <span>{presentation.label}</span>
      </div>
      <time dateTime={activity.createdAt} title={date.toISOString()}>
        {activityDateFormatter.format(date)}
      </time>
    </article>
  );
}

export default function ActivityPage() {
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [activities, setActivities] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const isFirstPage = page === 1;
    setError('');
    if (isFirstPage) setLoading(true);
    else setLoadingMore(true);

    activityApi.list({ page, limit: 20, category })
      .then((data) => {
        if (!active) return;
        setActivities((current) => (
          isFirstPage ? data.activities : [...current, ...data.activities]
        ));
        setHasMore(data.pagination.hasMore);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => { active = false; };
  }, [category, page, retryCount]);

  function changeCategory(event) {
    setCategory(event.target.value);
    setPage(1);
    setActivities([]);
    setHasMore(false);
  }

  const showEmpty = !loading && !error && activities.length === 0;

  return (
    <section className="activity-page" aria-labelledby="activity-title">
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><ActivityIcon size={13} /> YOUR ACCOUNT HISTORY</div>
          <h1 id="activity-title">Activity</h1>
          <p className="welcome-copy">A private timeline of sign-ins and note changes.</p>
        </div>
        <div className="activity-privacy"><KeyRound size={15} /> Only you can see this</div>
      </div>

      <div className="section-heading activity-heading">
        <div>
          <h2>Recent activity</h2>
          <span className="result-count">{activities.length}</span>
        </div>
        <label className="activity-filter">
          <span>Show</span>
          <select aria-label="Filter activities" value={category} onChange={changeCategory}>
            <option value="all">Everything</option>
            <option value="auth">Account</option>
            <option value="notes">Notes</option>
          </select>
        </label>
      </div>

      <ErrorMessage
        message={error}
        className="error-banner"
        onRetry={() => setRetryCount((count) => count + 1)}
      />

      {loading ? (
        <div className="activity-list" role="status" aria-label="Loading activity">
          {[1, 2, 3].map((item) => <div className="activity-skeleton" key={item} />)}
        </div>
      ) : showEmpty ? (
        <div className="activity-empty">
          <div className="empty-art"><ActivityIcon size={25} /></div>
          <h2>No activity yet</h2>
          <p>Sign-ins and note changes will appear here.</p>
        </div>
      ) : (
        <div className="activity-list" aria-live="polite">
          {activities.map((activity) => <ActivityRow key={activity._id} activity={activity} />)}
        </div>
      )}

      {!loading && hasMore && (
        <div className="activity-load-more">
          <button
            className="button button-quiet"
            type="button"
            disabled={loadingMore}
            onClick={() => setPage((current) => current + 1)}
          >
            {loadingMore ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={14} />}
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </section>
  );
}
