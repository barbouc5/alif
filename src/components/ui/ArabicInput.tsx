import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Delete, Space } from 'lucide-react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { editArabicInput, type ArabicInputCommand } from './arabicInputEditing';

const keyGroups = [
  { label: 'Lettres', keys: [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'] },
  { label: 'Variantes', keys: [...'أإآءؤئةىٱ'] },
  { label: 'Signes', keys: [...'ًٌٍَُِّْٰ'], diacritics: true },
  { label: 'Ponctuation', keys: [...'،؛؟.!«»…:ـ'] },
] as const;

const signNames: Readonly<Record<string, string>> = {
  'َ': 'Fatha', 'ُ': 'Damma', 'ِ': 'Kasra', 'ْ': 'Soukoun', 'ّ': 'Chadda',
  'ً': 'Tanwin fatha', 'ٌ': 'Tanwin damma', 'ٍ': 'Tanwin kasra', 'ٰ': 'Alif suscrit',
};

const keyStyle = 'min-h-[44px] min-w-0 rounded-xl border border-slate-300 bg-white px-1 font-bold text-slate-900 hover:bg-sky-50 active:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-700';

export function ArabicInput({ label, value, onChange, maxLength, multiline = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  multiline?: boolean;
}) {
  const { activeLanguage } = useCurriculum();
  const id = useId();
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const selection = useRef({ start: value.length, end: value.length });
  const [group, setGroup] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [systemKeyboard, setSystemKeyboard] = useState(false);
  const selectedGroup = keyGroups[group];

  function restoreSelection() {
    field.current?.setSelectionRange(selection.current.start, selection.current.end);
  }

  useLayoutEffect(() => {
    field.current?.setSelectionRange(selection.current.start, selection.current.end);
  }, [value]);

  useLayoutEffect(() => {
    if (systemKeyboard) field.current?.focus();
  }, [systemKeyboard]);

  function edit(command: ArabicInputCommand) {
    const { start, end } = selection.current;
    const next = editArabicInput(value, start, end, command, maxLength);
    selection.current = { start: next.caret, end: next.caret };
    setCursor(command.type === 'previous' || command.type === 'next'
      ? Array.from(value.slice(0, next.caret)).length : null);
    if (value === next.value) restoreSelection();
    else onChange(next.value);
  }

  function captureSelection(target: HTMLInputElement | HTMLTextAreaElement) {
    selection.current = { start: target.selectionStart ?? value.length, end: target.selectionEnd ?? value.length };
  }

  const fieldProps = {
    id, value, maxLength, lang: activeLanguage.bcp47, dir: activeLanguage.writingDirection,
    readOnly: !systemKeyboard,
    inputMode: systemKeyboard ? 'text' as const : 'none' as const,
    autoComplete: 'off', autoCapitalize: 'off', spellCheck: false,
    className: `block w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xl leading-loose focus-visible:outline-2 focus-visible:outline-sky-700 ${activeLanguage.typography.fontClass}`,
    onClick: (event: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => captureSelection(event.currentTarget),
    onSelect: (event: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => captureSelection(event.currentTarget),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      captureSelection(event.currentTarget);
      onChange(event.currentTarget.value);
    },
  };
  return (
    <div className="arabic-input space-y-2">
      <div className="answer-field"><label htmlFor={id} className="font-semibold">{label}</label>
      {multiline ? <textarea {...fieldProps} rows={3} ref={(node) => { field.current = node; }} />
        : <input {...fieldProps} type="text" ref={(node) => { field.current = node; }} />}
      </div>
      {systemKeyboard ? (
        <button type="button" className={`${keyStyle} px-3 text-sm`} onClick={() => setSystemKeyboard(false)}>Revenir au clavier Alif</button>
      ) : (
        <div role="group" aria-label="Clavier arabe Alif" className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 sm:p-2">
          <div className="grid grid-cols-4 gap-1" role="group" aria-label="Touches à afficher">
            {keyGroups.map(({ label }, index) => (
              <button key={label} type="button" className={`${keyStyle} text-xs aria-pressed:border-sky-500 aria-pressed:bg-sky-100 sm:text-sm`}
                aria-pressed={group === index} onClick={() => setGroup(index)}>{label}</button>
            ))}
          </div>
          <div dir={activeLanguage.writingDirection} lang={activeLanguage.bcp47} className={`grid grid-cols-6 gap-1 min-[400px]:grid-cols-7 sm:grid-cols-8 ${activeLanguage.typography.fontClass}`}>
            {selectedGroup.keys.map((character) => (
              <button key={character} type="button" className={`${keyStyle} text-xl sm:text-2xl`}
                aria-label={signNames[character] ?? character} data-arabic-key={character}
                onClick={() => edit({ type: 'insert', text: character })}>
                {'diacritics' in selectedGroup ? `◌${character}` : character}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <button type="button" className={`${keyStyle} w-11`} aria-label="Caractère précédent"
              onClick={() => edit({ type: 'previous' })}><ArrowRight className="mx-auto h-4 w-4" aria-hidden="true" /></button>
            <button type="button" className={`${keyStyle} w-11`} aria-label="Caractère suivant"
              onClick={() => edit({ type: 'next' })}><ArrowLeft className="mx-auto h-4 w-4" aria-hidden="true" /></button>
            <button type="button" className={`${keyStyle} min-w-[44px] flex-1`} aria-label="Espace"
              onClick={() => edit({ type: 'insert', text: ' ' })}><Space className="mx-auto h-5 w-8" aria-hidden="true" /></button>
            {multiline && <button type="button" className={`${keyStyle} min-w-[44px] px-2 text-sm`} onClick={() => edit({ type: 'insert', text: '\n' })}>Nouvelle ligne</button>}
            <button type="button" className={`${keyStyle} w-11`} aria-label="Effacer avant le curseur"
              onClick={() => edit({ type: 'delete' })}><Delete className="mx-auto h-5 w-5" aria-hidden="true" /></button>
          </div>
          {cursor !== null && <p role="status" className="text-xs text-slate-700">Position du curseur · {cursor} / {Array.from(value).length}</p>}
          <button type="button" className={`${keyStyle} px-3 text-sm`} onClick={() => setSystemKeyboard(true)}>Clavier système</button>
        </div>
      )}
    </div>
  );
}
