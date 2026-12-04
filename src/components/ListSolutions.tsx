import { useMemo, useState } from "react";
import type { ReactElement } from "react";
import type { SolutionInfo } from "../types/ipc";

type SortField = "displayName" | "uniqueName" | "publisherName" | "version";
type SortDirection = "asc" | "desc";
type SelectionFilter = "all" | "selected" | "not-selected";

interface ListSolutionsProps {
  solutions: SolutionInfo[];
  selected: Set<string>;
  disabled: boolean;
  onToggle: (solutionName: string) => void;
  onSelectAll: (solutionNames: string[]) => void;
  onClear: () => void;
}

interface SolutionViewOptions {
  search: string;
  publisher: string;
  selection: SelectionFilter;
  sortField: SortField;
  sortDirection: SortDirection;
}

const sortCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base"
});

export function filterAndSortSolutions(
  solutions: SolutionInfo[],
  selected: Set<string>,
  options: SolutionViewOptions
): SolutionInfo[] {
  const query = options.search.trim().toLocaleLowerCase();
  const direction = options.sortDirection === "asc" ? 1 : -1;

  return solutions
    .filter((solution) => {
      const matchesSearch = !query || [
        solution.displayName,
        solution.uniqueName,
        solution.version,
        solution.publisherName,
        solution.publisherUniqueName
      ].some((value) => value.toLocaleLowerCase().includes(query));
      const matchesPublisher = options.publisher === "all" || solution.publisherId === options.publisher;
      const isSelected = selected.has(solution.uniqueName);
      const matchesSelection =
        options.selection === "all" ||
        (options.selection === "selected" && isSelected) ||
        (options.selection === "not-selected" && !isSelected);

      return matchesSearch && matchesPublisher && matchesSelection;
    })
    .sort((left, right) => {
      const primary = sortCollator.compare(left[options.sortField], right[options.sortField]);
      if (primary !== 0) {
        return primary * direction;
      }

      return sortCollator.compare(left.uniqueName, right.uniqueName);
    });
}

export function ListSolutions({
  solutions,
  selected,
  disabled,
  onToggle,
  onSelectAll,
  onClear
}: ListSolutionsProps): ReactElement {
  const [search, setSearch] = useState("");
  const [publisher, setPublisher] = useState("all");
  const [selection, setSelection] = useState<SelectionFilter>("all");
  const [sortField, setSortField] = useState<SortField>("displayName");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const publishers = useMemo(
    () => Array.from(new Map(solutions.map((solution) => [
      solution.publisherId,
      solution.publisherName
    ])).entries()).sort((a, b) => a[1].localeCompare(b[1])),
    [solutions]
  );
  const visibleSolutions = useMemo(
    () => filterAndSortSolutions(solutions, selected, {
      search,
      publisher,
      selection,
      sortField,
      sortDirection
    }),
    [solutions, selected, search, publisher, selection, sortField, sortDirection]
  );
  const hasChangedView =
    Boolean(search) ||
    publisher !== "all" ||
    selection !== "all" ||
    sortField !== "displayName" ||
    sortDirection !== "asc";
  const ariaSort = (field: SortField): "ascending" | "descending" | undefined =>
    sortField === field ? (sortDirection === "asc" ? "ascending" : "descending") : undefined;

  return (
    <section className="card" aria-label="Solution selection">
      <div className="section-row">
        <h2><span className="step-number">3</span> Select solutions</h2>
        <div className="inline-actions">
          <button type="button" className="ghost-button" onClick={() => onSelectAll(visibleSolutions.map((solution) => solution.uniqueName))} disabled={disabled || !visibleSolutions.length}>
            Select visible
          </button>
          <button type="button" className="ghost-button" onClick={onClear} disabled={disabled || !selected.size}>
            Clear
          </button>
        </div>
      </div>
      <div className="solution-filters">
        <div>
          <label htmlFor="solution-search">Search solutions</label>
          <input id="solution-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, unique name, publisher or version" disabled={disabled} />
        </div>
        <div>
          <label htmlFor="publisher-filter">Publisher</label>
          <select id="publisher-filter" value={publisher} onChange={(event) => setPublisher(event.target.value)} disabled={disabled}>
            <option value="all">All publishers</option>
            {publishers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="selection-filter">Selection</label>
          <select id="selection-filter" value={selection} onChange={(event) => setSelection(event.target.value as SelectionFilter)} disabled={disabled}>
            <option value="all">All solutions</option>
            <option value="selected">Selected only</option>
            <option value="not-selected">Not selected</option>
          </select>
        </div>
        <div>
          <label htmlFor="solution-sort">Sort by</label>
          <select id="solution-sort" value={sortField} onChange={(event) => setSortField(event.target.value as SortField)} disabled={disabled}>
            <option value="displayName">Display name</option>
            <option value="uniqueName">Unique name</option>
            <option value="publisherName">Publisher</option>
            <option value="version">Version</option>
          </select>
        </div>
        <div className="sort-direction">
          <span className="field-label">Direction</span>
          <button
            type="button"
            className="ghost-button"
            onClick={() => setSortDirection((current) => current === "asc" ? "desc" : "asc")}
            disabled={disabled}
            aria-label={`${sortDirection === "asc" ? "Ascending" : "Descending"} sort. Change to ${sortDirection === "asc" ? "descending" : "ascending"}`}
          >
            {sortDirection === "asc" ? "Ascending" : "Descending"}
          </button>
        </div>
      </div>
      <div className="section-row">
        <p className="subtle hint" role="status">{visibleSolutions.length} of {solutions.length} shown | {selected.size} selected</p>
        {hasChangedView ? (
          <button
            type="button"
            className="ghost-button"
            disabled={disabled}
            onClick={() => {
              setSearch("");
              setPublisher("all");
              setSelection("all");
              setSortField("displayName");
              setSortDirection("asc");
            }}
          >
            Reset view
          </button>
        ) : null}
      </div>
      {!solutions.length ? <p className="empty-state">Connect to an environment to load its solutions.</p> : null}
      {solutions.length && !visibleSolutions.length ? <p className="empty-state">No solutions match your view. Try another search or reset the view.</p> : null}
      {solutions.length ? (
        <div className="table-wrap" role="region" aria-label="Solution list" tabIndex={0}>
          <table className="data-grid">
            <thead>
              <tr>
                <th scope="col">Select</th>
                <th scope="col" aria-sort={ariaSort("displayName")}>Display Name</th>
                <th scope="col" aria-sort={ariaSort("uniqueName")}>Unique Name</th>
                <th scope="col" aria-sort={ariaSort("publisherName")}>Publisher</th>
                <th scope="col" aria-sort={ariaSort("version")}>Version</th>
              </tr>
            </thead>
            <tbody>
              {visibleSolutions.map((solution) => {
                const isChecked = selected.has(solution.uniqueName);
                return (
                  <tr key={solution.id} className={isChecked ? "selected-row" : undefined}>
                    <td>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggle(solution.uniqueName)}
                        aria-label={`Select ${solution.displayName}`}
                        disabled={disabled}
                      />
                    </td>
                    <td>{solution.displayName}</td>
                    <td className="mono-cell">{solution.uniqueName}</td>
                    <td title={solution.publisherUniqueName}>{solution.publisherName}</td>
                    <td>{solution.version}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
