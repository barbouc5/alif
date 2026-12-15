export type ArabicInputCommand =
  | { type: 'insert'; text: string }
  | { type: 'delete' | 'previous' | 'next' };

export function editArabicInput(value: string, selectionStart: number, selectionEnd: number,
  command: ArabicInputCommand, limit: number) {
  const previous = selectionStart - (Array.from(value.slice(0, selectionStart)).pop()?.length ?? 0);
  const next = selectionEnd + (Array.from(value.slice(selectionEnd))[0]?.length ?? 0);
  if (command.type === 'previous') {
    return { value, caret: selectionStart === selectionEnd ? previous : selectionStart };
  }
  if (command.type === 'next') {
    return { value, caret: selectionStart === selectionEnd ? next : selectionEnd };
  }
  const start = command.type === 'delete' && selectionStart === selectionEnd ? previous : selectionStart;
  const text = command.type === 'insert' ? command.text : '';
  const result = value.slice(0, start) + text + value.slice(selectionEnd);
  return result.length > limit ? { value, caret: selectionEnd } : { value: result, caret: start + text.length };
}
