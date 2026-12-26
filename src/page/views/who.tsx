/** Whoever did something, the same wherever that is named. */
import type { Review, Who } from '#calls/shapes/activity.ts';
import { QuietLine } from '#page/pieces/facts.tsx';
import { RecordName } from '#page/pieces/record-name.tsx';
import { nameOf, type Shown } from './facts.tsx';

/** Somebody on the team, or only a name. */
export const ByWhom = ({ shown, who }: { shown: Shown; who: Who }) => (
  <RecordName {...('user' in who ? nameOf(shown, who.user) : { name: who.name })} />
);

type ReviewerProps = { shown: Shown } & Pick<Review, 'who' | 'userType'>;

const Reviewer = ({ shown, who, userType }: ReviewerProps) => (
  <>
    Reviewed by <ByWhom shown={shown} who={who} /> ({userType})
  </>
);

/** Whoever reviewed something, whether that is a person or an agent, and how it was sent. */
export const ByReviewer = ({ shown, who, userType }: ReviewerProps) => (
  <div className="text-1">
    <QuietLine
      facts={[{ id: 'who', value: <Reviewer shown={shown} who={who} userType={userType} /> }]}
      note={who.note}
    />
  </div>
);

/** What else is known about them, in the order of the properties, and how it was sent. */
export const moreAbout = ({ byId }: Shown, { info, note }: Who) => ({
  ...(note !== undefined && { note }),
  info: byId.setup.properties.flatMap(({ id, name }) => {
    const value = info[id];
    return value === undefined ? [] : [{ id, name, value }];
  }),
});
