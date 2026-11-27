import { useCallback } from 'react';
import { sharePaper } from '../lib/share';
import { useLibrary } from '../store/library';
import { toast, useUi } from '../store/ui';
import type { Paper } from '../types/paper';

export function usePaperActions(paper: Paper) {
  const liked = useLibrary((s) => !!s.likes[paper.id]);
  const saved = useLibrary((s) => !!s.saved[paper.id]);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const toggleSave = useLibrary((s) => s.toggleSave);
  const openPicker = useUi((s) => s.openPicker);

  const like = useCallback(() => toggleLike(paper), [toggleLike, paper]);
  const likeOnly = useCallback(() => {
    if (!useLibrary.getState().likes[paper.id]) toggleLike(paper);
  }, [toggleLike, paper]);
  const save = useCallback(() => {
    const nowSaved = toggleSave(paper);
    toast(
      nowSaved ? 'Saved' : 'Removed from saved',
      nowSaved ? { label: 'Add to collection', run: () => openPicker(paper) } : undefined,
    );
  }, [toggleSave, openPicker, paper]);
  const share = useCallback(() => void sharePaper(paper), [paper]);

  return { liked, saved, like, likeOnly, save, share };
}
