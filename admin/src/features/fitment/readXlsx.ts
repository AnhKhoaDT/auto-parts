// An .xlsx file is a zip of XML; the browser unzips and parses it, so no spreadsheet library is needed.

async function unzip(buffer: ArrayBuffer): Promise<(name: string) => Promise<Document | null>> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name) => {
    const entry = entries.get(name);
    if (!entry) return null;
    const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
    let data = new Blob([new Uint8Array(buffer, start, entry.size)]).stream();
    if (entry.method === 8) data = data.pipeThrough(new DecompressionStream("deflate-raw"));
    return new DOMParser().parseFromString(await new Response(data).text(), "application/xml");
  };
}

const textOf = (node: Element) => Array.from(node.getElementsByTagName("t"), (t) => t.textContent ?? "").join("");

// Column letters such as "AB" become a zero-based index.
const columnOf = (ref: string) => Array.from(ref.replace(/\d+$/, "")).reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

// readXlsx returns the first worksheet as rows of text.
export async function readXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const read = await unzip(buffer);
  const sheet = await read("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("no worksheet");
  const strings = Array.from((await read("xl/sharedStrings.xml"))?.getElementsByTagName("si") ?? [], textOf);
  return Array.from(sheet.getElementsByTagName("row"), (row) => {
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName("c"))) {
      const type = cell.getAttribute("t");
      const value = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      const column = columnOf(cell.getAttribute("r") ?? "");
      cells[column < 0 ? cells.length : column] = (type === "s" ? (strings[Number(value)] ?? "") : type === "inlineStr" ? textOf(cell) : value).trim();
    }
    return Array.from(cells, (c) => c ?? "");
  }).filter((cells) => cells.some(Boolean));
}
