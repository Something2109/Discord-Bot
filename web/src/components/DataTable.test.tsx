import { button, clear, click, draw, field, fill, text } from "../testing";
import assert from "node:assert/strict";
import { DataTable } from "./DataTable";
import { columnsOf } from "./table";

type Row = { name: string; count: number };

const column = columnsOf<Row>();
const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `row ${i + 1}`, count: count - i }));

describe("DataTable", () => {
  afterEach(clear);

  // The columns are made again on each drawing, as the sections do
  const table = (data: Row[]) => (
    <DataTable
      label="things"
      data={data}
      columns={[
        column.accessor("name", { header: "Name", enableSorting: true }),
        column.accessor("count", { header: "Count", enableSorting: true }),
        column.display({
          id: "note",
          header: "Note",
          cell: ({ row: { original } }) => <input aria-label={`Note of ${original.name}`} />,
        }),
      ]}
      rowId={(row) => row.name}
      empty="No thing."
      searchText={(row) => row.name}
      pageSize={3}
    />
  );
  const shown = () => [...document.querySelectorAll("tbody tr")].map((row) => row.querySelector("td")!.textContent);

  it("says when there is nothing, or nothing found", async () => {
    await draw(table([]));
    assert.equal(text(), "No thing.");
    await draw(table(rows(2)));
    await fill(field("Search the things"), "zzz");
    assert.match(text(), /Nothing matches the search/);
  });

  it("keeps what is typed in a cell, and the page, when the state loads again", async () => {
    await draw(table(rows(5)));
    await click(button("Next"));
    await fill(field("Note of row 4"), "half typed");
    await draw(table(rows(5)));
    assert.deepEqual(shown(), ["row 4", "row 5"]);
    assert.equal(field("Note of row 4").value, "half typed");
  });

  it("goes back to the last page when its page is gone", async () => {
    await draw(table(rows(7)));
    await click(button("Next"));
    await click(button("Next"));
    assert.deepEqual(shown(), ["row 7"]);
    await draw(table(rows(4)));
    assert.deepEqual(shown(), ["row 4"]);
    assert.match(text(), /Page 2 of 2/);
  });

  it("searches every page from the first, and sorts by a header", async () => {
    await draw(table(rows(12)));
    await click(button("Next"));
    await fill(field("Search the things"), "ROW 1");
    assert.deepEqual(shown(), ["row 1", "row 10", "row 11"]);
    await fill(field("Search the things"), "");
    const header = [...document.querySelectorAll("th button")][0] as HTMLElement;
    await click(header);
    // By number, not row 1, row 10, row 11
    assert.deepEqual(shown(), ["row 1", "row 2", "row 3"]);
    assert.equal(header.closest("th")!.getAttribute("aria-sort"), "ascending");
  });
});
