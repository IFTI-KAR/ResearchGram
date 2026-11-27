import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { PaperDetail } from './PaperDetail';
import { Dialog } from './Dialog';
import type { PaperLocationState } from '../hooks/useOpenPaper';

/** Renders /paper/:id as a modal over the page the user came from. */
export function PaperModal() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as PaperLocationState | null;
  const close = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else
      navigate(state?.background ? `${state.background.pathname}${state.background.search}` : '/', {
        replace: true,
      });
  };
  return (
    <Dialog
      open
      onClose={close}
      label="Paper details"
      variant="modal"
      className="max-md:h-dvh md:max-h-[92vh]"
    >
      <PaperDetail id={id} initial={state?.paper} modal onClose={close} />
    </Dialog>
  );
}
