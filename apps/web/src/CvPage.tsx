import { MAX_CV_BYTES, MAX_CV_PAGES, type Cv } from '@copilot/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, deleteCv, fetchCv, uploadCv } from './api';
import { formatTime } from './format';
import { useServerContext } from './Layout';
import { LoadError } from './LoadError';
import { useTitle } from './use-title';

const MAX_MB = MAX_CV_BYTES / 1024 / 1024;
const CV_KEY = ['cv'];

export function CvPage() {
  useTitle('Your CV');
  const server = useServerContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const { data: cv, isError } = useQuery({
    queryKey: CV_KEY,
    queryFn: fetchCv,
    enabled: server.state === 'ready',
  });

  async function finish(saved: Cv | null) {
    // A slower request for the old CV must not overwrite the new state.
    await queryClient.cancelQueries({ queryKey: CV_KEY });
    queryClient.setQueryData(CV_KEY, saved);
    queryClient.removeQueries({ queryKey: ['matches'] });
  }
  const upload = useMutation({
    mutationFn: uploadCv,
    onMutate: () => setStatus(''),
    onSuccess: async (saved) => {
      await finish(saved);
      await navigate('/matches');
    },
  });
  const remove = useMutation({
    mutationFn: deleteCv,
    onMutate: () => {
      setStatus('');
      upload.reset();
    },
    onSuccess: async () => {
      await finish(null);
      setStatus('Your CV was deleted.');
    },
  });
  const busy = upload.isPending || remove.isPending;
  const error = upload.error ?? remove.error;

  return (
    <>
      <h1>Your CV</h1>
      <p role="status">{upload.isPending ? 'Reading your CV…' : status}</p>
      {error && (
        <p className="notice" role="alert">
          {error instanceof ApiError
            ? error.message
            : 'The server couldn’t be reached. Please try again.'}
        </p>
      )}

      {cv === undefined && isError && <LoadError what="Your CV" />}
      {cv === undefined && !isError && server.state !== 'failed' && <p>Loading…</p>}
      {cv && <CvSummary cv={cv} busy={busy} onDelete={() => remove.mutate()} />}
      {cv !== undefined && (
        <>
          {cv && <h2>Use a different CV</h2>}
          <PrivacyNotice />
          <UploadForm busy={busy} onUpload={(file) => upload.mutate(file)} />
        </>
      )}
    </>
  );
}

function CvSummary({ cv, busy, onDelete }: { cv: Cv; busy: boolean; onDelete: () => void }) {
  return (
    <section>
      <h2>Skills found</h2>
      {cv.skills.length > 0 ? (
        <ul>
          {cv.skills.map((skill) => (
            <li key={skill}>{skill}</li>
          ))}
        </ul>
      ) : (
        <p>None that we recognise. Check that your CV names the technologies you use.</p>
      )}
      <p>
        Expires <time dateTime={cv.expiresAt}>{formatTime(cv.expiresAt)}</time>
      </p>
      <p>
        <Link to="/matches" className="button">
          See your matches
        </Link>
      </p>
      <button type="button" onClick={onDelete} disabled={busy}>
        Delete my CV
      </button>
    </section>
  );
}

function PrivacyNotice() {
  return (
    <section aria-label="Privacy" className="notice">
      <p>
        <strong>What happens to your CV.</strong> We keep its text, not the file. The text expires
        after 24 hours and is then erased, or at once if you delete it here.
      </p>
      <p>
        When you upload it, the text is sent to <strong>Voyage</strong>, a company that turns it
        into numbers we can compare with offers. Later, <strong>Anthropic</strong> will also process
        it, to explain matches and write letters. That isn’t ready yet, so nothing is sent to
        Anthropic today.
      </p>
    </section>
  );
}

function UploadForm({ busy, onUpload }: { busy: boolean; onUpload: (file: File) => void }) {
  return (
    <form
      className="cv-form"
      onSubmit={(event) => {
        event.preventDefault();
        onUpload(new FormData(event.currentTarget).get('file') as File);
      }}
    >
      <label htmlFor="file">
        PDF or DOCX, up to {MAX_MB} MB and {MAX_CV_PAGES} pages
      </label>
      <input
        id="file"
        name="file"
        type="file"
        accept=".pdf,.docx"
        required
        onChange={({ currentTarget: input }) => {
          const tooLarge = (input.files?.[0]?.size ?? 0) > MAX_CV_BYTES;
          input.setCustomValidity(tooLarge ? `Choose a file of up to ${MAX_MB} MB.` : '');
          input.reportValidity();
        }}
      />
      <button type="submit" disabled={busy}>
        Upload CV
      </button>
    </form>
  );
}
