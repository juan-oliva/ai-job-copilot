import { useServer } from './use-server';

const REPO_URL = 'https://github.com/juan-oliva/ai-job-copilot';

export function App() {
  const { state, health, retry } = useServer();
  const unknown = state === 'failed' ? 'unknown' : 'checking…';

  return (
    <>
      <main>
        <h1>AI Job Copilot</h1>
        <p className="lead">Find remote developer jobs that fit your CV, and see why they fit.</p>

        <div role="status">
          {state === 'waking' && (
            <p className="notice">
              <strong>Waking up the server.</strong> It sleeps when nobody is using it, so this can
              take about a minute.
            </p>
          )}
        </div>
        {state === 'failed' && (
          <div className="notice" role="alert">
            <p>
              <strong>The server isn’t responding.</strong> Please try again in a moment.
            </p>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}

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
          This is a work in progress: the features above are being built one at a time.{' '}
          <a href={REPO_URL}>Follow it on GitHub</a>.
        </p>
      </main>

      <footer>
        <ul>
          <li>API: {health?.status ?? (state === 'failed' ? 'unreachable' : 'checking…')}</li>
          <li>Database: {health?.db ?? unknown}</li>
          <li>Redis: {health?.redis ?? unknown}</li>
        </ul>
      </footer>
    </>
  );
}
