import { useServerContext } from './Layout';

/** Trying again starts with the server check, because the server may have gone back to sleep. */
export function LoadError() {
  const { retry } = useServerContext();
  return (
    <div className="notice" role="alert">
      <p>
        <strong>The offers couldn’t be loaded.</strong> Please try again.
      </p>
      <button type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}
