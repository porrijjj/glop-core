/** What somebody should know before anything else on the page. */
import type { ReactNode } from 'react';
import { useLost, useRefused } from '#page/data/connection.ts';
import { useNotices } from '#page/data/projects.ts';
import { Icon } from '#page/pieces/icon.tsx';
import { useFailures } from '#page/viewer/failures.ts';

interface Props {
  /** What is wrong in the project. */
  notices: readonly string[];
  /** Set while glop says nothing of changes, with the reason if there is one. */
  stopped: { why?: string } | null;
}

export function Warnings({ notices, stopped }: Props) {
  const lost = useLost();
  const refused = useRefused();
  const onComputer = useNotices();
  const failures = useFailures();
  const why = stopped ? stopped.why : refused?.message;
  return (
    <>
      {lost && (
        <Old>glop isn’t running. Data may be out of date and will refresh automatically when glop reconnects.</Old>
      )}
      {!lost && (stopped ?? refused) && <Old>Data may be out of date. {why}</Old>}
      <Notices notices={[...onComputer, ...notices, ...failures]} />
    </>
  );
}

const Old = ({ children }: { children: ReactNode }) => (
  <output className="mx-side mt-3 block flex-none text-amber">
    <Icon name="warning" className="mr-1" />
    {children}
  </output>
);

export function Notices({ notices }: { notices: readonly string[] }) {
  if (notices.length === 0) return null;
  return (
    <details className="mx-side mt-3 max-h-2/5 flex-none overflow-auto text-amber">
      <summary className="cursor-pointer font-2">
        <Icon name="warning" className="mr-1" />
        {notices.length === 1 ? '1 warning' : `${notices.length} warnings`}
      </summary>
      <ul className="mt-2 ml-5 list-disc text-ink">
        {notices.map((notice) => (
          <li key={notice}>{notice}</li>
        ))}
      </ul>
    </details>
  );
}
