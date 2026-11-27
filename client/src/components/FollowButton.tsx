import { toast } from '../store/ui';
import { useLibrary } from '../store/library';
import { topicLabel } from '../lib/fields';

export function FollowButton({ topic, size = 'md' }: { topic: string; size?: 'sm' | 'md' }) {
  const following = useLibrary((s) => s.followed.includes(topic));
  const toggle = useLibrary((s) => s.toggleFollow);
  const pad = size === 'sm' ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm';
  return (
    <button
      aria-pressed={following}
      aria-label={`${following ? 'Unfollow' : 'Follow'} ${topicLabel(topic)}`}
      onClick={() => {
        toggle(topic);
        toast(following ? `Unfollowed ${topicLabel(topic)}` : `Following ${topicLabel(topic)}`);
      }}
      className={`rounded-lg font-semibold transition-colors ${pad} ${
        following ? 'bg-hover text-fg hover:bg-line' : 'bg-accent text-bg hover:opacity-90'
      }`}
    >
      {following ? 'Following' : 'Follow'}
    </button>
  );
}
