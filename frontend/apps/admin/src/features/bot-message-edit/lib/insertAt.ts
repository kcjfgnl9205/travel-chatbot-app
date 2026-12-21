/** 커서(또는 선택 영역) 자리에 글을 넣고, 넣은 글 바로 뒤 커서 위치를 돌려준다. */
export function insertAt(
  text: string,
  insert: string,
  selection: { start: number; end: number },
): { text: string; caret: number } {
  return {
    text: text.slice(0, selection.start) + insert + text.slice(selection.end),
    caret: selection.start + insert.length,
  }
}
