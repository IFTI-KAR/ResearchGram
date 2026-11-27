import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { paperPath } from '../lib/format';
import type { Paper } from '../types/paper';

export interface PaperLocationState {
  background?: ReturnType<typeof useLocation>;
  paper?: Paper;
}

/** Link `state` that makes /paper/:id open as a modal over the current page. */
export function useModalState() {
  const location = useLocation();
  return useCallback(
    (paper: Paper): PaperLocationState => ({
      background: (location.state as PaperLocationState | null)?.background ?? location,
      paper,
    }),
    [location],
  );
}

export function useOpenPaper() {
  const navigate = useNavigate();
  const modalState = useModalState();
  return useCallback(
    (paper: Paper, replace = false) =>
      navigate(paperPath(paper.id), { state: modalState(paper), replace }),
    [navigate, modalState],
  );
}
