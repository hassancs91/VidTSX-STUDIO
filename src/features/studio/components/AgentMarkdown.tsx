// The Studio assistant's reply text, rendered as Markdown (1.5 sitting: the
// chat printed `**bold**` and `- ` lists as raw characters). The same
// react-markdown + remark-gfm the AI chat and the document viewer use, sized
// for the 11 px side panel and the Prism tokens (UI_SPEC.md).

import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { externalLinkTarget } from '../services/agent-chat-markdown';

const COMPONENTS: Components = {
  p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <Heading>{children}</Heading>,
  h2: ({ children }) => <Heading>{children}</Heading>,
  h3: ({ children }) => <Heading>{children}</Heading>,
  h4: ({ children }) => <Heading>{children}</Heading>,
  strong: ({ children }) => <strong className="font-semibold text-text-primary">{children}</strong>,
  em: ({ children }) => <em className="italic text-text-primary">{children}</em>,
  ul: ({ children }) => (
    <ul className="my-1.5 first:mt-0 last:mb-0 pl-4 list-disc space-y-0.5 marker:text-text-dim">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1.5 first:mt-0 last:mb-0 pl-4 list-decimal space-y-0.5 marker:text-text-dim marker:text-[10px]">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5 [&>ul]:my-0.5 [&>ol]:my-0.5">{children}</li>,
  a: ({ children, href }) => {
    const target = externalLinkTarget(href);
    if (!target) return <span className="text-accent-blue">{children}</span>;
    return (
      <a
        href={target}
        title={target}
        onClick={(event) => {
          event.preventDefault();
          void window.api.appOpenExternal({ url: target });
        }}
        className="text-accent-blue underline decoration-accent-blue/40 underline-offset-2 hover:decoration-accent-blue"
      >
        {children}
      </a>
    );
  },
  code: ({ children }) => (
    <code className="rounded-[4px] bg-app-base px-[3px] py-[1px] font-mono text-[10px] text-text-primary">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre
      className="my-1.5 overflow-x-auto rounded-[8px] bg-app-base px-2 py-1.5 font-mono text-[10px] leading-relaxed text-text-primary [&_code]:bg-transparent [&_code]:p-0"
      style={{ border: '0.5px solid var(--color-border)' }}
    >
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-1.5 pl-2 text-text-muted" style={{ borderLeft: '2px solid var(--color-border-hover)' }}>
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-2.5 border-0" style={{ borderTop: '0.5px solid var(--color-border)' }} />,
  table: ({ children }) => (
    <div className="my-1.5 overflow-x-auto">
      <table className="w-full border-collapse text-[10px]">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th
      className="px-1.5 py-1 text-left font-semibold text-text-primary"
      style={{ borderBottom: '0.5px solid var(--color-border-hover)' }}
    >
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-1.5 py-1 align-top" style={{ borderBottom: '0.5px solid var(--color-border)' }}>
      {children}
    </td>
  ),
  img: ({ alt }) => <span className="text-text-dim">{alt ? `[${alt}]` : '[image]'}</span>,
};

function Heading({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mt-2.5 mb-1 first:mt-0 font-display text-[11.5px] font-semibold tracking-[-0.01em] text-text-primary">
      {children}
    </div>
  );
}

/** One assistant reply. `caret` appends the streaming caret after the last block. */
export function AgentMarkdown({ text, caret }: { text: string; caret?: boolean }) {
  return (
    <div
      className={`agent-markdown break-words ${caret ? '[&>*:last-child]:after:content-["▍"] [&>*:last-child]:after:ml-0.5 [&>*:last-child]:after:animate-pulse [&>*:last-child]:after:text-text-dim' : ''}`}
      data-agent-markdown
    >
      <Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {text}
      </Markdown>
    </div>
  );
}
