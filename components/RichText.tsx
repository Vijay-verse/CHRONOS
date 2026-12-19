import { Fragment } from "react";
import {
  parseBlocks,
  type InlineToken,
  safeHref,
} from "@/lib/rich-text";

function renderInline(tokens: InlineToken[], keyPrefix: string) {
  return tokens.map((tok, i) => {
    const k = `${keyPrefix}-${i}`;
    switch (tok.type) {
      case "text":
        return <Fragment key={k}>{tok.value}</Fragment>;
      case "bold":
        return <strong key={k}>{renderInline(tok.children, k)}</strong>;
      case "italic":
        return <em key={k}>{renderInline(tok.children, k)}</em>;
      case "underline":
        return <u key={k}>{renderInline(tok.children, k)}</u>;
      case "strike":
        return <s key={k}>{renderInline(tok.children, k)}</s>;
      case "highlight":
        return (
          <mark key={k} className="rte-mark">
            {renderInline(tok.children, k)}
          </mark>
        );
      case "code":
        return (
          <code key={k} className="rte-inline-code">
            {tok.value}
          </code>
        );
      case "link": {
        const href = safeHref(tok.href);
        if (!href) return <Fragment key={k}>{tok.label}</Fragment>;
        return (
          <a
            key={k}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="rte-link"
            onClick={(e) => e.stopPropagation()}
          >
            {tok.label}
          </a>
        );
      }
    }
  });
}

export default function RichText({
  content,
  onToggleCheck,
  className = "",
}: {
  content: string;
  onToggleCheck?: (lineIndex: number) => void;
  className?: string;
}) {
  const blocks = parseBlocks(content);
  if (!blocks.length) return null;

  return (
    <div className={"rte-rendered " + className}>
      {blocks.map((block, bi) => {
        const k = `b-${bi}`;
        switch (block.type) {
          case "heading": {
            const Tag =
              block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
            return (
              <Tag key={k} className={`rte-h rte-h${block.level}`}>
                {renderInline(block.children, k)}
              </Tag>
            );
          }
          case "quote":
            return (
              <blockquote key={k} className="rte-quote">
                {renderInline(block.children, k)}
              </blockquote>
            );
          case "divider":
            return <hr key={k} className="rte-hr" />;
          case "codeblock":
            return (
              <pre key={k} className="rte-codeblock">
                <code>{block.value}</code>
              </pre>
            );
          case "bullet":
            return (
              <ul key={k} className="rte-list">
                {block.items.map((item, ii) => (
                  <li key={`${k}-${ii}`}>
                    {renderInline(item, `${k}-${ii}`)}
                  </li>
                ))}
              </ul>
            );
          case "numbered":
            return (
              <ol key={k} className="rte-list rte-ol">
                {block.items.map((item, ii) => (
                  <li key={`${k}-${ii}`}>
                    {renderInline(item, `${k}-${ii}`)}
                  </li>
                ))}
              </ol>
            );
          case "checklist":
            return (
              <ul key={k} className="rte-checklist">
                {block.items.map((item, ii) => (
                  <li
                    key={`${k}-${ii}`}
                    className={item.checked ? "checked" : ""}
                  >
                    {onToggleCheck ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.checked}
                        className="rte-checkbox"
                        onClick={() => onToggleCheck(item.lineIndex)}
                        aria-label={
                          item.checked ? "Uncheck item" : "Check item"
                        }
                      >
                        {item.checked ? "✓" : ""}
                      </button>
                    ) : (
                      <span
                        className="rte-checkbox readonly"
                        aria-hidden
                      >
                        {item.checked ? "✓" : ""}
                      </span>
                    )}
                    <span>{renderInline(item.children, `${k}-${ii}`)}</span>
                  </li>
                ))}
              </ul>
            );
          case "paragraph":
            return (
              <p key={k} className="rte-p">
                {block.lines.map((line, li) => (
                  <Fragment key={`${k}-${li}`}>
                    {li > 0 && <br />}
                    {renderInline(line, `${k}-${li}`)}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
