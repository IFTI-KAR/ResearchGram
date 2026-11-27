import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Safe, styled GFM Markdown renderer for Ask Paper streaming responses. */
export function ChatMarkdown({ content }: { content: string }) {
  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h3 className="mt-2 text-sm font-bold">{children}</h3>,
          h2: ({ children }) => <h4 className="mt-2 text-sm font-bold">{children}</h4>,
          h3: ({ children }) => <h5 className="mt-2 text-[13px] font-bold">{children}</h5>,
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-4">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1 pl-4">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-accent pl-3 text-muted">{children}</blockquote>
          ),
          code: ({ className, children }) =>
            className ? (
              <pre className="overflow-x-auto rounded-lg bg-hover p-2.5 font-mono text-xs">
                <code>{children}</code>
              </pre>
            ) : (
              <code className="rounded bg-hover px-1 py-0.5 font-mono text-[12px]">{children}</code>
            ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-line bg-hover/80 text-muted">{children}</thead>
          ),
          tbody: ({ children }) => <tbody className="divide-y divide-line">{children}</tbody>,
          th: ({ children }) => <th className="px-2.5 py-1.5 font-semibold">{children}</th>,
          td: ({ children }) => <td className="px-2.5 py-1.5 align-top">{children}</td>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-accent underline"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
