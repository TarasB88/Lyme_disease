type CsvRowHandler = (row: string[]) => void;

function createCsvParser(onRow: CsvRowHandler) {
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let quotePending = false;
  let firstCharacter = true;

  const flushRow = () => {
    fields.push(field);
    onRow(fields);
    fields = [];
    field = "";
  };

  return {
    push(chunk: string) {
      for (let index = 0; index < chunk.length; index += 1) {
        let character = chunk[index]!;

        if (firstCharacter) {
          firstCharacter = false;
          if (character === "\uFEFF") continue;
        }

        if (quoted && quotePending) {
          if (character === '"') {
            field += '"';
            quotePending = false;
            continue;
          }
          quoted = false;
          quotePending = false;
        }

        if (quoted) {
          if (character === '"') quotePending = true;
          else field += character;
          continue;
        }

        if (character === '"' && field.length === 0) {
          quoted = true;
        } else if (character === ",") {
          fields.push(field);
          field = "";
        } else if (character === "\n") {
          flushRow();
        } else if (character !== "\r") {
          field += character;
        }
      }
    },

    finish() {
      // A quote at EOF is the closing quote of the final field.
      if (quotePending) {
        quotePending = false;
        quoted = false;
      }
      if (quoted) throw new Error("CSV source contains an unterminated quoted field");
      if (field.length > 0 || fields.length > 0) flushRow();
    },
  };
}

/** Parse a small CSV payload into rows, preserving quoted commas, quotes and newlines. */
export function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  const parser = createCsvParser((row) => rows.push(row));
  parser.push(input);
  parser.finish();
  return rows;
}

/** Consume a CSV response incrementally without buffering the complete source in memory. */
export async function consumeCsvStream(
  stream: ReadableStream<Uint8Array>,
  onRow: CsvRowHandler,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  const parser = createCsvParser(onRow);

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.finish();
  } finally {
    reader.releaseLock();
  }
}
