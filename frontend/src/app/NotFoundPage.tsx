import { Link } from 'react-router-dom';
import '../styles/not-found.css';

function NotFoundPage() {
  return (
    <main className="not-found-page">
      <div className="not-found-page__content">
        <span className="not-found-page__eyebrow">Page not found</span>
        <h1>We couldn’t find that page.</h1>
        <p>The address may be incorrect, or the page may have moved.</p>
        <div className="not-found-page__actions">
          <Link className="button button--primary" to="/login">
            Go to sign in
          </Link>
          <Link className="button button--secondary" to="/student/dashboard">
            Preview student interface
          </Link>
        </div>
      </div>
    </main>
  );
}

export default NotFoundPage;
