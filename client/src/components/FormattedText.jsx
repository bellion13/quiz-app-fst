import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import 'highlight.js/styles/atom-one-dark.css';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('jsx', javascript);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);

const LANG_ALIASES = {
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  css: 'css',
  html: 'html',
  xml: 'xml',
};

function renderInlineText(text, keyPrefix) {
  const inlineParts = text.split(/(`[^`\n]+`)/g);
  return inlineParts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={`${keyPrefix}-inline-${idx}`} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${keyPrefix}-txt-${idx}`}>{part}</span>;
  });
}

function FormattedText({ text }) {
  if (!text) return null;

  // Tách các khối code ```lang ... ```
  const blocks = text.split(/(```[\w-]*\n[\s\S]*?```)/g);

  return (
    <span className="formatted-text">
      {blocks.map((block, index) => {
        const match = block.match(/^```([\w-]*)\n([\s\S]*?)```$/);
        if (match) {
          const rawLang = (match[1] || '').toLowerCase();
          const code = match[2].replace(/\n$/, '');
          const lang = LANG_ALIASES[rawLang];

          const highlighted = lang
            ? hljs.highlight(code, { language: lang }).value
            : hljs.highlightAuto(code, ['javascript', 'html', 'css']).value;

          return (
            <pre key={`code-${index}`} className="code-block">
              <code
                className="hljs"
                dangerouslySetInnerHTML={{ __html: highlighted }}
              />
            </pre>
          );
        }

        return (
          <span key={`block-${index}`} className="formatted-plain">
            {renderInlineText(block, `b-${index}`)}
          </span>
        );
      })}
    </span>
  );
}

export default FormattedText;
