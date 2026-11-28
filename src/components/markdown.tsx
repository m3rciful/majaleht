import type { ComponentProps, JSX } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Markdown written by the board (announcements). Safe by default: raw HTML is
// not rendered, unsafe link protocols are dropped (react-markdown's
// urlTransform). Images are dropped too: they would load from other sites
// and tell them who reads the page.

type Tag = keyof JSX.IntrinsicElements;

/** react-markdown passes its syntax tree node as a prop: keep it off the DOM. */
function withoutNode<P extends object>(props: P): Omit<P, "node"> {
  const rest = { ...props } as P & { node?: unknown };
  delete rest.node;
  return rest;
}

/** Element `As` with classes, rendered for the Markdown element it replaces. */
function styled<As extends Tag>(As: As, className: string) {
  const Styled = (props: ComponentProps<As> & { node?: unknown }) => {
    const Element = As as React.ElementType;
    return <Element className={className} {...withoutNode(props)} />;
  };
  Styled.displayName = `Markdown.${As}`;
  return Styled;
}

const h3 = styled("h3", "mt-4 text-lg font-semibold first:mt-0");
const h4 = styled("h4", "mt-3 font-semibold first:mt-0");

function MarkdownLink(props: ComponentProps<"a"> & { node?: unknown }) {
  const external = props.href !== undefined && /^https?:\/\//.test(props.href);
  return (
    <a
      className="font-medium underline"
      {...(external && { target: "_blank", rel: "noopener noreferrer" })}
      {...withoutNode(props)}
    />
  );
}

function MarkdownTable(props: ComponentProps<"table"> & { node?: unknown }) {
  return (
    // Focusable: a wide table scrolls by keyboard too
    <div tabIndex={0} className="overflow-x-auto">
      <table className="border-collapse text-sm" {...withoutNode(props)} />
    </div>
  );
}

// Page and card titles are h1/h2: headings in the text start at h3
const components: Components = {
  h1: h3,
  h2: h3,
  h3: h4,
  h4,
  h5: h4,
  h6: h4,
  a: MarkdownLink,
  ul: styled("ul", "list-disc pl-6"),
  ol: styled("ol", "list-decimal pl-6"),
  blockquote: styled("blockquote", "border-l-4 border-border pl-3 text-muted"),
  code: styled("code", "rounded bg-surface-secondary px-1 text-sm"),
  table: MarkdownTable,
  th: styled("th", "border border-border px-2 py-1 text-left"),
  td: styled("td", "border border-border px-2 py-1"),
  hr: styled("hr", "border-border"),
};

export function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-3 break-words ${className ?? ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
        disallowedElements={["img"]}
        unwrapDisallowed
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
