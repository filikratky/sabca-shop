import ReactMarkdown from 'react-markdown';

// react-markdown neinterpretuje HTML, takže obsah z administrace nemůže vložit skript.
export function Markdown({ text }: { text: string }) {
  return <div className="prose"><ReactMarkdown>{text}</ReactMarkdown></div>;
}
