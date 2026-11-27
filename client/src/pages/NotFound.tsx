import { Link } from 'react-router-dom';
import { PageContainer } from '../components/Layout';

export default function NotFound() {
  return (
    <PageContainer className="py-24 text-center">
      <h1 className="text-xl font-bold">Sorry, this page isn't available.</h1>
      <p className="mt-2 text-muted">The link may be broken, or the page may have been removed.</p>
      <Link to="/" className="mt-6 inline-block font-semibold text-accent">
        Go back to Researchgram
      </Link>
    </PageContainer>
  );
}
