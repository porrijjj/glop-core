import { useState } from 'react';
import { type Answer, Comment, CommentWords, Markdown, NewComment } from '#page/for-pieces.ts';
import type { Topic } from '#extensions/look-dev/page/topic.tsx';
import { nameOf, Own } from './comment-words.tsx';

interface Said {
  id: string;
  how: Answer;
  text: string;
}
const DID = { reply: undefined, resolve: 'resolved this', reopen: 'reopened this' };

function Try() {
  const [text, setText] = useState<string>();
  const [said, setSaid] = useState<Said[]>([{ id: 'mine', how: 'reply', text: 'Looks right from the pier now.' }]);
  const last = said.findLast(({ how }) => how !== 'reply');
  const send = (how: Answer, words: string) => {
    setSaid([...said, { id: `${said.length}`, how, text: words }]);
    setText(undefined);
  };
  return (
    <Comment
      who={nameOf('Theo')}
      text={<Markdown text="The hook still reads **thin** from the pier. Compare `lantern-front.png`." />}
      line={{
        facts: [{ id: 'file', value: 'lantern-front.png' }],
        at: '2026-03-11T21:00:00Z',
        edited: true,
        note: 'Sent by Workbench 4',
        info: [{ id: 'agent-harness', name: 'Agent harness', value: 'Workbench 4' }],
      }}
      answer={{ resolved: last?.how === 'resolve', text, onChange: setText, onSend: send }}
    >
      <CommentWords
        kind="reply"
        who={nameOf('Prop maker')}
        text="Made it 4 mm thicker."
        line={{
          at: '2026-03-11T21:30:00Z',
          info: [{ id: 'agent-harness', name: 'Agent harness', value: 'Workbench 4' }],
        }}
      />
      {said.map((one) => (
        <Own key={one.id} first={one.text} did={DID[one.how]} />
      ))}
    </Comment>
  );
}

/** Somebody was answering it when it was deleted. */
function Lost() {
  const [text, setText] = useState<string | undefined>('Shall I make it thicker?');
  const answer = { resolved: false, text, onChange: setText, onSend: () => {} };
  return <Comment line={{ at: '2026-03-11T22:00:00Z' }} deleted answer={answer} />;
}

function TryNew() {
  const [text, setText] = useState('');
  return <NewComment label="Write a comment" text={text} onChange={setText} onSend={() => setText('')} />;
}

export default [
  {
    name: 'Comments',
    about:
      'Leads with the author, with replies nested below. Shared between Activity and the file viewer, with replying and resolving in both. A reply you started stays to copy when its comment is deleted.',
    shown: (
      <div className="talk">
        <Try />
        <Lost />
        <TryNew />
      </div>
    ),
  },
] satisfies Topic[];
