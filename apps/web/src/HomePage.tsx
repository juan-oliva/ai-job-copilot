import { Link } from 'react-router';
import { useTitle } from './use-title';

const REPO_URL = 'https://github.com/juan-oliva/ai-job-copilot';

export function HomePage() {
  useTitle();
  return (
    <>
      <h1>AI Job Copilot</h1>
      <p className="lead">Find remote developer jobs that fit your CV, and see why they fit.</p>
      <p>
        <Link to="/cv" className="button">
          Upload your CV
        </Link>{' '}
        <Link to="/offers">Browse offers</Link>
      </p>

      <h2>How it will work</h2>
      <ol>
        <li>
          <strong>Upload your CV.</strong> No account needed, and it is deleted after 24 hours.
        </li>
        <li>
          <strong>Get your 10 best matches.</strong> Real remote jobs, ranked against your CV.
        </li>
        <li>
          <strong>See why each one fits.</strong> Strengths and gaps, backed by exact quotes.
        </li>
        <li>
          <strong>Write a cover letter.</strong> Generated for the job, then edited by you.
        </li>
      </ol>

      <p>
        This is a work in progress: you can browse offers and upload a CV now, and the other steps
        are being built one at a time. <a href={REPO_URL}>Follow it on GitHub</a>.
      </p>
    </>
  );
}
